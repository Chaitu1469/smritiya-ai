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
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtx) return
        const res = await fetch(src)
        if (!res.ok) return
        const buf = await res.arrayBuffer()
        const ctx = new AudioCtx()
        const decoded = await ctx.decodeAudioData(buf)
        const data = decoded.getChannelData(0)
        const barCount = 24
        const blockSize = Math.max(1, Math.floor(data.length / barCount))
        const peaks: number[] = []
        for (let i = 0; i < barCount; i++) {
          let maxVal = 0
          const start = i * blockSize
          for (
            let j = 0;
            j < blockSize && start + j < data.length;
            j += Math.max(1, Math.floor(blockSize / 40))
          ) {
            const amp = Math.abs(data[start + j])
            if (amp > maxVal) maxVal = amp
          }
          peaks.push(Math.max(0.16, Math.min(1, maxVal * 1.35)))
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
    el.currentTime = Math.max(0, Math.min(duration, fraction * duration))
    setCurrentTime(el.currentTime)
  }

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = audioRef.current
    if (!el || !duration) return
    const step = Math.max(1, duration * 0.05)
    let nextTime: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nextTime = currentTime + step
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nextTime = currentTime - step
    else if (e.key === 'PageUp') nextTime = currentTime + duration * 0.15
    else if (e.key === 'PageDown') nextTime = currentTime - duration * 0.15
    else if (e.key === 'Home') nextTime = 0
    else if (e.key === 'End') nextTime = duration

    if (nextTime !== null) {
      e.preventDefault()
      handleSeek(nextTime / duration)
    }
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0

  return (
    <div
      className={`rounded-md border p-4 shadow-soft ${
        isAiGenerated
          ? 'border-burgundy/45 bg-burgundy-soft/90'
          : 'border-olive/50 bg-olive-soft'
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isAiGenerated ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-burgundy-dark px-2.5 py-0.5 font-sans text-[11px] font-medium uppercase tracking-[0.12em] text-warmwhite">
              <Sparkles className="h-3 w-3 text-brass-soft" aria-hidden="true" />
              AI-Generated Audio
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-deepforest px-2.5 py-0.5 font-sans text-[11px] font-medium uppercase tracking-[0.12em] text-warmwhite">
              <Volume2 className="h-3 w-3 text-brass-soft" aria-hidden="true" />
              Original Family Recording
            </span>
          )}
          <span className="min-w-0 break-words font-serif text-lg font-semibold text-ink">
            {title}
          </span>
          {providerLabel && (
            <span className="rounded-sm border border-inputborder bg-paper px-2 py-0.5 font-sans text-[11px] font-medium text-ink-muted">
              {providerLabel}
            </span>
          )}
        </div>

        {downloadFilename && (
          <a
            href={src}
            download={downloadFilename}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-inputborder bg-paper px-3.5 py-2 font-sans text-xs font-medium text-ink transition hover:border-brass-dark hover:bg-ivory"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download
          </a>
        )}
      </div>

      <div className="flex items-center gap-2.5 rounded-sm border border-inputborder bg-paper px-3 py-2 sm:gap-3 sm:px-3.5 sm:py-2.5">
        <button
          type="button"
          onClick={() => void togglePlay()}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-warmwhite shadow-soft transition active:scale-95 ${
            isAiGenerated
              ? 'bg-burgundy hover:bg-burgundy-dark'
              : 'bg-deepforest hover:bg-walnut'
          }`}
          aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
        >
          {isPlaying ? (
            <Pause className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <div
          className="flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-[3px]"
          role="slider"
          aria-label="Audio playback progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatDuration(currentTime)} of ${formatDuration(duration)}`}
          tabIndex={0}
          onKeyDown={handleSliderKeyDown}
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
                className={`min-w-[2px] flex-1 rounded-full transition-colors ${
                  passed
                    ? isAiGenerated
                      ? 'bg-burgundy'
                      : 'bg-deepforest'
                    : 'bg-inputborder/60'
                }`}
                style={{ height: `${Math.round(amp * 100)}%` }}
              />
            )
          })}
        </div>

        <span className="shrink-0 text-right font-sans text-[11px] font-medium tabular-nums text-ink-muted sm:w-20 sm:text-xs">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </span>
      </div>

      {loadError && (
        <p className="mt-2 font-sans text-xs font-medium text-burgundy-dark">{loadError}</p>
      )}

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
