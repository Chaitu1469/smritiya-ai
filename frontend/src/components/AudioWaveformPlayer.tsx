import { useEffect, useRef, useState } from 'react'
import { Download, Pause, Play, Sparkles, Volume2 } from 'lucide-react'
import { formatDuration } from '../lib/audioRecorder'

interface AudioWaveformPlayerProps {
  src: string
  title: string
  isAiGenerated?: boolean
  providerLabel?: string
  downloadFilename?: string
}

const DEFAULT_BARS = [
  0.28, 0.45, 0.62, 0.4, 0.78, 0.55, 0.9, 0.48, 0.66, 0.35, 0.74, 0.58,
  0.82, 0.42, 0.68, 0.5, 0.86, 0.6, 0.44, 0.72, 0.52, 0.64, 0.38, 0.48,
]

export function AudioWaveformPlayer({
  src,
  title,
  isAiGenerated = false,
  providerLabel,
  downloadFilename,
}: AudioWaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [bars, setBars] = useState<number[]>(DEFAULT_BARS)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoadError('')
    setIsPlaying(false)
    setCurrentTime(0)

    async function computePeaks() {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtx) return
        const res = await fetch(src)
        if (!res.ok) return
        const buf = await res.arrayBuffer()
        const ctx = new AudioCtx()
        const decoded = await ctx.decodeAudioData(buf)
        const data = decoded.getChannelData(0)
        const barCount = 32
        const blockSize = Math.max(1, Math.floor(data.length / barCount))
        const peaks: number[] = []
        for (let i = 0; i < barCount; i++) {
          let maxVal = 0
          const start = i * blockSize
          for (let j = 0; j < blockSize && start + j < data.length; j += Math.max(1, Math.floor(blockSize / 40))) {
            const amp = Math.abs(data[start + j])
            if (amp > maxVal) maxVal = amp
          }
          peaks.push(Math.max(0.15, Math.min(1, maxVal * 1.3)))
        }
        if (!cancelled) setBars(peaks)
        void ctx.close()
      } catch {
        // Fallback to clean static waveform bars if browser cannot decode stream header
      }
    }

    void computePeaks()
    return () => {
      cancelled = true
    }
  }, [src])

  const togglePlay = async () => {
    const el = audioRef.current
    if (!el) return
    setLoadError('')
    if (isPlaying) {
      el.pause()
      setIsPlaying(false)
    } else {
      try {
        await el.play()
        setIsPlaying(true)
      } catch {
        setLoadError('Unable to play this audio stream in the current browser.')
      }
    }
  }

  const handleSeek = (fraction: number) => {
    const el = audioRef.current
    if (!el || !duration) return
    el.currentTime = fraction * duration
    setCurrentTime(el.currentTime)
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0

  return (
    <div
      className={`rounded-xl border p-4 shadow-soft ${
        isAiGenerated
          ? 'border-burgundy/40 bg-burgundy-soft/80'
          : 'border-olive/40 bg-olive-soft/85'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {isAiGenerated ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-burgundy px-2.5 py-0.5 font-sans text-xs font-medium text-paper">
              <Sparkles className="h-3 w-3" />
              AI-Generated Audio
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-olive px-2.5 py-0.5 font-sans text-xs font-medium text-paper">
              <Volume2 className="h-3 w-3" />
              Original Family Recording
            </span>
          )}
          <span className="font-serif text-base font-semibold text-ink">{title}</span>
          {providerLabel && (
            <span className="rounded border border-warmborder bg-paper px-2 py-0.5 font-sans text-[11px] font-medium text-sepia">
              {providerLabel}
            </span>
          )}
        </div>

        {downloadFilename && (
          <a
            href={src}
            download={downloadFilename}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-warmborder bg-paper px-3 py-1 font-sans text-xs font-medium text-ink transition hover:border-gold hover:bg-antique/60"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
        )}
      </div>

      <div className="flex items-center gap-3 rounded-lg border border-warmborder/80 bg-paper px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => void togglePlay()}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-paper shadow-soft transition active:scale-95 ${
            isAiGenerated ? 'bg-burgundy hover:bg-burgundy-dark' : 'bg-olive hover:bg-olive-dark'
          }`}
          aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
        >
          {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
        </button>

        <div
          className="flex h-11 flex-1 cursor-pointer items-center gap-1"
          role="slider"
          aria-label="Audio playback progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
            handleSeek(frac)
          }}
        >
          {bars.map((amp, idx) => {
            const barPos = (idx + 0.5) / bars.length
            const passed = barPos <= progress
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  passed
                    ? isAiGenerated
                      ? 'bg-burgundy'
                      : 'bg-olive'
                    : 'bg-warmborder'
                }`}
                style={{ height: `${Math.round(amp * 100)}%` }}
              />
            )
          })}
        </div>

        <span className="w-20 shrink-0 text-right font-sans text-xs font-medium tabular-nums text-sepia">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </span>
      </div>

      {loadError && <p className="mt-2 font-sans text-xs font-medium text-burgundy">{loadError}</p>}

      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={() => setIsPlaying(false)}
        onError={() => setLoadError('Audio file could not be loaded.')}
      />
    </div>
  )
}
