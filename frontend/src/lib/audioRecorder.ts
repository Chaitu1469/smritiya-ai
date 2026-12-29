/**
 * Browser audio capture utility producing 16-bit PCM WAV files cleanly
 * (no server-side ffmpeg required) plus live amplitude levels for waveform visualization.
 */

function mergeFloat32Arrays(chunks: Float32Array[]): Float32Array {
  const totalLength = chunks.reduce((sum, c) => sum + c.length, 0)
  const merged = new Float32Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

function downsampleTo16k(buffer: Float32Array, inputSampleRate: number): Float32Array {
  const targetRate = 16000
  if (inputSampleRate === targetRate) return buffer
  const ratio = inputSampleRate / targetRate
  const outLength = Math.max(1, Math.round(buffer.length / ratio))
  const result = new Float32Array(outLength)
  let offsetResult = 0
  let offsetBuffer = 0
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio)
    let accum = 0
    let count = 0
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i]
      count++
    }
    result[offsetResult] = count > 0 ? accum / count : 0
    offsetResult++
    offsetBuffer = nextOffsetBuffer
  }
  return result
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM header length
  view.setUint16(20, 1, true) // PCM linear
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, samples.length * 2, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    offset += 2
  }

  return new Blob([view], { type: 'audio/wav' })
}

export interface ActiveRecorder {
  stop: () => Promise<{ file: File; durationSeconds: number }>
  cancel: () => void
}

export async function startWavRecorder(
  onLevel: (level: number) => void,
): Promise<ActiveRecorder> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Microphone recording is not supported in this browser.')
  }

  let stream: MediaStream
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      })
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
      throw new Error('Microphone permission was denied. Please allow microphone access in your browser settings or upload an audio file.')
    }
    throw new Error(`Could not access microphone: ${msg}`)
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const audioCtx = new AudioCtx()
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {})
  }
  const source = audioCtx.createMediaStreamSource(stream)
  const processor = audioCtx.createScriptProcessor(4096, 1, 1)
  const silentGain = audioCtx.createGain()
  silentGain.gain.value = 0
  const chunks: Float32Array[] = []
  const startedAt = Date.now()

  processor.onaudioprocess = (event) => {
    const channelData = event.inputBuffer.getChannelData(0)
    chunks.push(new Float32Array(channelData))
    let sumSquares = 0
    for (let i = 0; i < channelData.length; i++) {
      sumSquares += channelData[i] * channelData[i]
    }
    const rms = Math.sqrt(sumSquares / channelData.length)
    onLevel(Math.min(1, rms * 6))
  }

  source.connect(processor)
  processor.connect(silentGain)
  silentGain.connect(audioCtx.destination)

  const cleanup = () => {
    try {
      processor.disconnect()
      silentGain.disconnect()
      source.disconnect()
    } catch {
      // ignore
    }
    stream.getTracks().forEach((t) => t.stop())
    void audioCtx.close()
  }

  return {
    stop: async () => {
      const elapsed = Math.max(0.2, (Date.now() - startedAt) / 1000)
      const sampleRate = audioCtx.sampleRate
      cleanup()
      const merged = mergeFloat32Arrays(chunks)
      const resampled = downsampleTo16k(merged, sampleRate)
      const blob = encodeWav(resampled, 16000)
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const file = new File([blob], `family-memory-${stamp}.wav`, { type: 'audio/wav' })
      return { file, durationSeconds: Number(elapsed.toFixed(1)) }
    },
    cancel: () => {
      cleanup()
    },
  }
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || Number.isNaN(seconds)) return '—'
  const whole = Math.max(0, Math.round(seconds))
  const mins = Math.floor(whole / 60)
  const secs = whole % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
