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
  isAiSpeaking?: () => boolean
  deviceId?: string
  vadThreshold?: number
  bargeInThreshold?: number
  bargeInFrames?: number
  bargeInGraceMs?: number
  silenceMs?: number
}

export async function listAudioDevices(): Promise<{
  inputs: MediaDeviceInfo[]
  outputs: MediaDeviceInfo[]
}> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    return { inputs: [], outputs: [] }
  }
  const devices = await navigator.mediaDevices.enumerateDevices()
  return {
    inputs: devices.filter((d) => d.kind === 'audioinput'),
    outputs: devices.filter((d) => d.kind === 'audiooutput'),
  }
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
      ...(opts.deviceId ? { deviceId: { exact: opts.deviceId } } : {}),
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
  let aiWasSpeaking = false
  let aiSpeakingSince = 0
  let bargeInCount = 0
  const threshold = opts.vadThreshold ?? 0.028
  const bargeInThreshold = opts.bargeInThreshold ?? 0.085
  const bargeInFrames = opts.bargeInFrames ?? 5
  const bargeInGraceMs = opts.bargeInGraceMs ?? 500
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
    opts.onLevel(muted ? 0 : Math.min(1, peak * 2.5))
    if (muted) {
      speaking = false
      bargeInCount = 0
      return
    }

    const now = performance.now()
    const aiSpeaking = Boolean(opts.isAiSpeaking?.())
    if (aiSpeaking) {
      if (!aiWasSpeaking) {
        aiWasSpeaking = true
        aiSpeakingSince = now
        bargeInCount = 0
        speaking = false
      }
      if (now - aiSpeakingSince >= bargeInGraceMs && rms >= bargeInThreshold) {
        bargeInCount++
        if (bargeInCount >= bargeInFrames) {
          bargeInCount = 0
          opts.onSpeechStart?.()
        }
      } else {
        bargeInCount = 0
      }
    } else {
      aiWasSpeaking = false
      bargeInCount = 0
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

export interface RealtimePlayerOptions {
  onPlaybackLevel?: (level: number) => void
  onPlaybackStateChange?: (playing: boolean) => void
  onAudioBlockedChange?: (blocked: boolean, reason?: string) => void
  onError?: (message: string) => void
}

export async function playWavThroughAudioContext(wavBuffer: ArrayBuffer): Promise<void> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) {
    throw new Error('This browser does not support Web Audio playback.')
  }
  const ctx = new AudioCtx()
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
    if (ctx.state !== 'running') {
      throw new Error('Browser autoplay protection paused audio output. Click again to enable sound.')
    }
    const decoded = await ctx.decodeAudioData(wavBuffer.slice(0))
    const startCtxTime = ctx.currentTime
    await new Promise<void>((resolve) => {
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        resolve()
      }
      const timer = window.setTimeout(done, Math.ceil(decoded.duration * 1000) + 1200)
      const gain = ctx.createGain()
      gain.gain.value = 1
      const src = ctx.createBufferSource()
      src.buffer = decoded
      src.connect(gain)
      gain.connect(ctx.destination)
      src.onended = done
      src.start(0)
    })
    if (ctx.currentTime <= startCtxTime && decoded.duration > 0.05) {
      throw new Error('Browser AudioContext clock did not advance — check browser tab mute or OS speaker device.')
    }
  } finally {
    if (ctx.state !== 'closed') {
      await ctx.close().catch(() => {})
    }
  }
}

export class RealtimePcmPlayer {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private nextStartTime = 0
  private activeNodes: Set<AudioBufferSourceNode> = new Set()
  private pendingQueue: Array<{ pcmB64: string; sampleRate: number; epoch: number }> = []
  private pendingResolvers: Set<() => void> = new Set()
  private carryByte: number | null = null
  private muted = false
  private epoch = 0
  private isPlayingState = false
  private audioBlocked = false
  private rafId: number | null = null
  private analyserBuf: Float32Array<ArrayBuffer> | null = null
  private decodingChain: Promise<void> = Promise.resolve()
  private opts: RealtimePlayerOptions

  constructor(opts: RealtimePlayerOptions = {}) {
    this.opts = opts
  }

  private setAudioBlocked(blocked: boolean, reason?: string): void {
    if (this.audioBlocked === blocked && !reason) return
    this.audioBlocked = blocked
    this.opts.onAudioBlockedChange?.(blocked, reason)
  }

  private setPlayingState(next: boolean): void {
    if (this.isPlayingState === next) return
    this.isPlayingState = next
    this.opts.onPlaybackStateChange?.(next)
    if (!next) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId)
        this.rafId = null
      }
      this.opts.onPlaybackLevel?.(0)
    } else {
      this.startLevelMonitor()
    }
  }

  private startLevelMonitor(): void {
    if (this.rafId !== null || typeof window === 'undefined' || !this.analyser) return
    const tick = () => {
      if (!this.isPlayingState || !this.analyser) {
        this.rafId = null
        return
      }
      if (!this.analyserBuf || this.analyserBuf.length !== this.analyser.fftSize) {
        this.analyserBuf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4))
      }
      this.analyser.getFloatTimeDomainData(this.analyserBuf)
      let sumSq = 0
      for (let i = 0; i < this.analyserBuf.length; i += 2) {
        const v = this.analyserBuf[i]
        sumSq += v * v
      }
      const rms = Math.sqrt(sumSq / Math.max(1, Math.floor(this.analyserBuf.length / 2)))
      this.opts.onPlaybackLevel?.(this.muted ? 0 : Math.min(1, rms * 3.8))
      this.rafId = requestAnimationFrame(tick)
    }
    this.rafId = requestAnimationFrame(tick)
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) {
        throw new Error('Web Audio API is unavailable in this browser.')
      }
      this.ctx = new AudioCtx()
      this.gain = this.ctx.createGain()
      this.gain.gain.value = this.muted ? 0 : 1
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 256
      this.gain.connect(this.analyser)
      this.analyser.connect(this.ctx.destination)
      this.nextStartTime = this.ctx.currentTime
      this.ctx.onstatechange = () => {
        if (this.ctx?.state === 'running') {
          this.setAudioBlocked(false)
          this.flushPendingQueue()
        }
      }
    }
    return this.ctx
  }

  private flushPendingQueue(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.pendingQueue.length === 0) return
    const items = this.pendingQueue.splice(0, this.pendingQueue.length)
    for (const item of items) {
      if (item.epoch === this.epoch) {
        this.scheduleDecodedOrRaw(item.pcmB64, item.sampleRate, item.epoch)
      }
    }
  }

  public async unlock(): Promise<boolean> {
    try {
      const ctx = this.ensureContext()
      if (ctx.state === 'suspended') {
        await ctx.resume()
      }
      const running = ctx.state === 'running'
      this.setAudioBlocked(!running, running ? undefined : 'Click Enable audio to start browser speaker output.')
      if (running) {
        this.flushPendingQueue()
      }
      return running
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start browser audio playback.'
      this.setAudioBlocked(true, msg)
      this.opts.onError?.(msg)
      return false
    }
  }

  public getState(): AudioContextState | 'uninitialized' {
    return this.ctx ? this.ctx.state : 'uninitialized'
  }

  public getEpoch(): number {
    return this.epoch
  }

  public isPlaying(): boolean {
    return this.isPlayingState
  }

  private scheduleAudioBuffer(buffer: AudioBuffer, nodeEpoch: number): void {
    if (!this.ctx || nodeEpoch !== this.epoch) return
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    if (this.gain) src.connect(this.gain)
    else src.connect(this.ctx.destination)

    const baseTime =
      this.activeNodes.size === 0 ? this.ctx.currentTime : Math.max(this.ctx.currentTime, this.nextStartTime)
    const startAt = baseTime + 0.015
    this.nextStartTime = startAt + buffer.duration
    this.activeNodes.add(src)
    this.setPlayingState(true)
    src.onended = () => {
      this.activeNodes.delete(src)
      if (this.activeNodes.size === 0 && nodeEpoch === this.epoch) {
        this.setPlayingState(false)
      }
    }
    src.start(startAt)
  }

  private scheduleDecodedOrRaw(pcmB64: string, sampleRate: number, nodeEpoch: number): number {
    const ctx = this.ensureContext()
    let bin: string
    try {
      bin = atob(pcmB64)
    } catch {
      this.opts.onError?.('Received malformed base64 audio payload from backend.')
      return 0
    }
    if (bin.length === 0) return 0

    // Support full WAV/RIFF containers automatically if emitted
    if (
      bin.length > 44 &&
      bin.charCodeAt(0) === 0x52 &&
      bin.charCodeAt(1) === 0x49 &&
      bin.charCodeAt(2) === 0x46 &&
      bin.charCodeAt(3) === 0x46
    ) {
      const containerBytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) {
        containerBytes[i] = bin.charCodeAt(i)
      }
      this.decodingChain = this.decodingChain.then(async () => {
        if (nodeEpoch !== this.epoch || !this.ctx || this.ctx.state === 'closed') return
        try {
          const decoded = await this.ctx.decodeAudioData(containerBytes.buffer)
          this.scheduleAudioBuffer(decoded, nodeEpoch)
        } catch (err) {
          this.opts.onError?.(
            err instanceof Error ? `Failed to decode audio container: ${err.message}` : 'Failed to decode WAV audio.',
          )
        }
      })
      return 0.25
    }

    const totalLen = bin.length + (this.carryByte !== null ? 1 : 0)
    const usableLen = totalLen - (totalLen % 2)
    if (usableLen === 0) {
      this.carryByte = bin.charCodeAt(0)
      return 0
    }

    const bytes = new Uint8Array(usableLen)
    let outIdx = 0
    if (this.carryByte !== null) {
      bytes[0] = this.carryByte
      outIdx = 1
      this.carryByte = null
    }
    const copyCount = usableLen - outIdx
    for (let i = 0; i < copyCount; i++) {
      bytes[outIdx + i] = bin.charCodeAt(i)
    }
    if (copyCount < bin.length) {
      this.carryByte = bin.charCodeAt(bin.length - 1)
    }

    const sampleCount = usableLen / 2
    const view = new DataView(bytes.buffer, bytes.byteOffset, usableLen)
    const buffer = ctx.createBuffer(1, sampleCount, sampleRate)
    const channel = buffer.getChannelData(0)
    let peak = 0
    for (let i = 0; i < sampleCount; i++) {
      const val = view.getInt16(i * 2, true) / 32768
      channel[i] = val
      const abs = Math.abs(val)
      if (abs > peak) peak = abs
    }

    this.scheduleAudioBuffer(buffer, nodeEpoch)
    return Math.min(1, peak * 2.2)
  }

  public enqueuePcmBase64(pcmB64: string, sampleRate = 22050, expectedEpoch?: number): number {
    if (expectedEpoch !== undefined && expectedEpoch !== this.epoch) {
      return 0
    }
    try {
      const ctx = this.ensureContext()
      if (ctx.state === 'suspended') {
        if (this.pendingQueue.length < 240) {
          this.pendingQueue.push({ pcmB64, sampleRate, epoch: this.epoch })
        }
        this.setAudioBlocked(
          true,
          'Browser paused audio output (autoplay protection). Click "Enable audio" below to hear speech.',
        )
        void this.unlock()
        return 0
      }
      return this.scheduleDecodedOrRaw(pcmB64, sampleRate, this.epoch)
    } catch (err) {
      this.opts.onError?.(err instanceof Error ? err.message : 'Unable to schedule audio playback.')
      return 0
    }
  }

  public async playWavArrayBuffer(wavBuffer: ArrayBuffer): Promise<void> {
    const unlocked = await this.unlock()
    if (!unlocked || !this.ctx) {
      throw new Error('Browser prevented audio output. Click "Enable audio" and retry.')
    }
    const nodeEpoch = this.epoch
    const decoded = await this.ctx.decodeAudioData(wavBuffer.slice(0))
    if (nodeEpoch !== this.epoch || !this.ctx || this.ctx.state === 'closed') return

    const startCtxTime = this.ctx.currentTime
    await new Promise<void>((resolve) => {
      if (!this.ctx) {
        resolve()
        return
      }
      let settled = false
      let timer = 0
      const finish = () => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        this.pendingResolvers.delete(finish)
        this.activeNodes.delete(src)
        if (this.activeNodes.size === 0 && nodeEpoch === this.epoch) {
          this.setPlayingState(false)
        }
        resolve()
      }
      this.pendingResolvers.add(finish)
      timer = window.setTimeout(finish, Math.ceil(decoded.duration * 1000) + 1200)

      const src = this.ctx.createBufferSource()
      src.buffer = decoded
      if (this.gain) src.connect(this.gain)
      else src.connect(this.ctx.destination)
      const baseTime =
        this.activeNodes.size === 0 ? this.ctx.currentTime : Math.max(this.ctx.currentTime, this.nextStartTime)
      const startAt = baseTime + 0.015
      this.nextStartTime = startAt + decoded.duration
      this.activeNodes.add(src)
      this.setPlayingState(true)
      src.onended = finish
      src.start(startAt)
    })

    if (this.ctx && this.ctx.state === 'running' && this.ctx.currentTime <= startCtxTime && decoded.duration > 0.05) {
      throw new Error('AudioContext clock did not advance — check browser tab mute or OS sound output device.')
    }
  }

  public async setOutputDeviceId(sinkId: string): Promise<boolean> {
    const ctx = this.ensureContext() as AudioContext & { setSinkId?: (id: string) => Promise<void> }
    if (typeof ctx.setSinkId === 'function') {
      await ctx.setSinkId(sinkId)
      return true
    }
    return false
  }

  public interrupt(): void {
    this.epoch += 1
    this.pendingQueue = []
    this.carryByte = null
    for (const done of Array.from(this.pendingResolvers)) {
      done()
    }
    this.pendingResolvers.clear()
    for (const node of this.activeNodes) {
      try {
        node.onended = null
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
    this.setPlayingState(false)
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
    this.analyser = null
    this.analyserBuf = null
  }
}
