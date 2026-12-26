/**
 * Real-time Web Audio utilities using AudioWorklet (with ScriptProcessor fallback)
 * to capture 16 kHz linear16 PCM microphone input with energy-based VAD / silence detection,
 * plus 22.05 kHz linear16 PCM playback scheduling with instant barge-in cancellation.
 */

export interface ActivePcmMicStreamer {
  setMuted: (muted: boolean) => void
  stop: () => Promise<void>
  engine: 'audioworklet' | 'scriptprocessor'
}

export interface PcmMicOptions {
  onPcmBase64: (b64: string) => void
  onLevel: (level: number) => void
  onSpeechStart?: () => void
  onSpeechEnd?: () => void
  vadThreshold?: number
  silenceMs?: number
}

function downsampleTo16kPcm(input: Float32Array, sourceRate: number): Int16Array {
  if (sourceRate === 16000) {
    const out = new Int16Array(input.length)
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]))
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    return out
  }
  const ratio = sourceRate / 16000
  const newLen = Math.max(1, Math.floor(input.length / ratio))
  const result = new Int16Array(newLen)
  let offsetResult = 0
  let offsetBuffer = 0
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio)
    let accum = 0
    let count = 0
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i]
      count++
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0
    result[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    offsetResult++
    offsetBuffer = nextOffsetBuffer
  }
  return result
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

export async function startPcmMicStreamer(
  onPcmBase64OrOptions: ((b64: string) => void) | PcmMicOptions,
  onLevelLegacy?: (level: number) => void,
): Promise<ActivePcmMicStreamer> {
  const opts: PcmMicOptions =
    typeof onPcmBase64OrOptions === 'function'
      ? { onPcmBase64: onPcmBase64OrOptions, onLevel: onLevelLegacy || (() => {}) }
      : onPcmBase64OrOptions

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('This browser does not support microphone capture.')
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  })

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx()
  if (ctx.state === 'suspended') {
    await ctx.resume()
  }

  const source = ctx.createMediaStreamSource(stream)
  let muted = false
  let speaking = false
  let lastVoiceAt = 0
  const threshold = opts.vadThreshold ?? 0.032
  const silenceHoldMs = opts.silenceMs ?? 950

  const handleSamples = (input: Float32Array) => {
    let sumSq = 0
    let peak = 0
    for (let i = 0; i < input.length; i += 4) {
      const v = input[i]
      sumSq += v * v
      const a = Math.abs(v)
      if (a > peak) peak = a
    }
    const rms = Math.sqrt(sumSq / Math.max(1, Math.floor(input.length / 4)))
    opts.onLevel(muted ? 0.08 : Math.min(1, peak * 2.5))
    if (muted) return

    const now = performance.now()
    if (rms >= threshold) {
      lastVoiceAt = now
      if (!speaking) {
        speaking = true
        opts.onSpeechStart?.()
      }
    } else if (speaking && now - lastVoiceAt >= silenceHoldMs) {
      speaking = false
      opts.onSpeechEnd?.()
    }

    const pcm16 = downsampleTo16kPcm(input, ctx.sampleRate)
    const raw = new Uint8Array(pcm16.buffer)
    opts.onPcmBase64(bytesToBase64(raw))
  }

  // Prefer modern AudioWorklet; fall back gracefully when unavailable
  if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
    try {
      await ctx.audioWorklet.addModule('/pcm-capture-worklet.js')
      const workletNode = new AudioWorkletNode(ctx, 'pcm-capture-worklet')
      // Keep audio graph alive via silent GainNode to avoid echo
      const sinkGain = ctx.createGain()
      sinkGain.gain.value = 0
      workletNode.port.onmessage = (ev) => {
        if (ev.data instanceof Float32Array) {
          handleSamples(ev.data)
        }
      }
      source.connect(workletNode)
      workletNode.connect(sinkGain)
      sinkGain.connect(ctx.destination)

      return {
        engine: 'audioworklet',
        setMuted: (m: boolean) => {
          muted = m
          if (m) speaking = false
        },
        stop: async () => {
          workletNode.port.onmessage = null
          workletNode.disconnect()
          sinkGain.disconnect()
          source.disconnect()
          stream.getTracks().forEach((t) => t.stop())
          if (ctx.state !== 'closed') await ctx.close()
        },
      }
    } catch {
      // Fall through cleanly to ScriptProcessorNode fallback
    }
  }

  const processor = ctx.createScriptProcessor(2048, 1, 1)
  const sinkGain = ctx.createGain()
  sinkGain.gain.value = 0
  processor.onaudioprocess = (ev) => {
    handleSamples(ev.inputBuffer.getChannelData(0))
  }

  source.connect(processor)
  processor.connect(sinkGain)
  sinkGain.connect(ctx.destination)

  return {
    engine: 'scriptprocessor',
    setMuted: (m: boolean) => {
      muted = m
      if (m) speaking = false
    },
    stop: async () => {
      processor.disconnect()
      sinkGain.disconnect()
      source.disconnect()
      stream.getTracks().forEach((t) => t.stop())
      if (ctx.state !== 'closed') await ctx.close()
    },
  }
}

export class RealtimePcmPlayer {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private nextStartTime = 0
  private activeNodes: Set<AudioBufferSourceNode> = new Set()
  private muted = false

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx()
      this.gain = this.ctx.createGain()
      this.gain.gain.value = this.muted ? 0 : 1
      this.gain.connect(this.ctx.destination)
      this.nextStartTime = this.ctx.currentTime
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  public enqueuePcmBase64(pcmB64: string, sampleRate = 22050): number {
    const ctx = this.ensureContext()
    const bin = atob(pcmB64)
    const len = bin.length
    const bytes = new Uint8Array(len)
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i)
    }
    const sampleCount = Math.floor(bytes.byteLength / 2)
    if (sampleCount === 0) return 0

    const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2)
    const buffer = ctx.createBuffer(1, sampleCount, sampleRate)
    const channel = buffer.getChannelData(0)
    let peak = 0
    for (let i = 0; i < sampleCount; i++) {
      const val = view.getInt16(i * 2, true) / 32768
      channel[i] = val
      const abs = Math.abs(val)
      if (abs > peak) peak = abs
    }

    const src = ctx.createBufferSource()
    src.buffer = buffer
    if (this.gain) src.connect(this.gain)
    else src.connect(ctx.destination)

    const startAt = Math.max(ctx.currentTime + 0.02, this.nextStartTime)
    this.nextStartTime = startAt + buffer.duration
    this.activeNodes.add(src)
    src.onended = () => {
      this.activeNodes.delete(src)
    }
    src.start(startAt)
    return Math.min(1, peak * 2.2)
  }

  public interrupt(): void {
    for (const node of this.activeNodes) {
      try {
        node.stop()
        node.disconnect()
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeNodes.clear()
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime
    }
  }

  public setSpeakerMuted(muted: boolean): void {
    this.muted = muted
    if (this.gain) {
      this.gain.gain.value = muted ? 0 : 1
    }
  }

  public async close(): Promise<void> {
    this.interrupt()
    if (this.ctx && this.ctx.state !== 'closed') {
      await this.ctx.close()
    }
    this.ctx = null
    this.gain = null
  }
}
