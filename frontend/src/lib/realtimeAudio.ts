/**
 * Real-time Web Audio utilities for streaming 16 kHz linear16 PCM microphone input
 * to Saaras Realtime STT WS and playing back 22.05 kHz linear16 PCM chunks
 * streamed from Sarvam Cloned Voice WebSocket with instant barge-in cancellation.
 */

export interface ActivePcmMicStreamer {
  setMuted: (muted: boolean) => void
  stop: () => Promise<void>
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
  onPcmBase64: (b64: string) => void,
  onLevel: (level: number) => void,
): Promise<ActivePcmMicStreamer> {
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
  const processor = ctx.createScriptProcessor(2048, 1, 1)
  let muted = false

  processor.onaudioprocess = (ev) => {
    const input = ev.inputBuffer.getChannelData(0)
    let peak = 0
    for (let i = 0; i < input.length; i += 8) {
      const a = Math.abs(input[i])
      if (a > peak) peak = a
    }
    onLevel(muted ? 0.08 : Math.min(1, peak * 2.5))
    if (muted) return

    const pcm16 = downsampleTo16kPcm(input, ctx.sampleRate)
    const raw = new Uint8Array(pcm16.buffer)
    onPcmBase64(bytesToBase64(raw))
  }

  source.connect(processor)
  processor.connect(ctx.destination)

  return {
    setMuted: (m: boolean) => {
      muted = m
    },
    stop: async () => {
      processor.disconnect()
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
