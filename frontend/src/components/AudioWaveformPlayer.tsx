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

const NEUTRAL_BARS = Array(28).fill(0.22)
const PEAK_CACHE = new Map<string, number[]>()
let sharedDecodeQueue: Promise<void> = Promise.resolve()

async function decodePeaksQueued(src: string, signal: AbortSignal): Promise<number[] | null> {
  const cached = PEAK_CACHE.get(src)
  if (cached) return cached

  return new Promise<number[] | null>((resolve) => {
    sharedDecodeQueue = sharedDecodeQueue
      .then(async () => {
        if (signal.aborted) {
          resolve(null)
          return
        }
        const hit = PEAK_CACHE.get(src)
        if (hit) {
          resolve(hit)
          return
        }
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AudioCtx) {
          resolve(null)
          return
        }
        const res = await fetch(src, { signal })
        if (!res.ok) {
          resolve(null)
          return
        }
        const lenHeader = Number(res.headers.get('content-length') || 0)
        if (lenHeader > 10 * 1024 * 1024) {
          resolve(null)
          return
        }
        const buf = await res.arrayBuffer()
        if (signal.aborted) {
          resolve(null)
          return
        }
        const ctx = new AudioCtx()
        try {
          const decoded = await ctx.decodeAudioData(buf)
          const data = decoded.getChannelData(0)
          const barCount = 28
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
            peaks.push(Math.max(0.14, Math.min(1, maxVal * 1.35)))
          }
          if (PEAK_CACHE.size >= 80) {
            const firstKey = PEAK_CACHE.keys().next().value
            if (firstKey) PEAK_CACHE.delete(firstKey)
          }
          PEAK_CACHE.set(src, peaks)
          resolve(peaks)
        } finally {
          void ctx.close().catch(() => {})
        }
      })
      .catch(() => {
        resolve(null)
      })
  })
}

export function AudioWaveformPlayer({
  src,
  title,
  isAiGenerated = false,
  providerLabel,
  downloadFilename,
}: AudioWaveformPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [bars, setBars] = useState<number[]>(() => PEAK_CACHE.get(src) ?? NEUTRAL_BARS)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoadError('')
    setIsPlaying(false)
    setCurrentTime(0)
    const cached = PEAK_CACHE.get(src)
    if (cached) {
      setBars(cached)
      return () => controller.abort()
    }
    setBars(NEUTRAL_BARS)

    const startDecode = () => {
      void decodePeaksQueued(src, controller.signal).then((peaks) => {
        if (!controller.signal.aborted && peaks) {
          setBars(peaks)
        }
      })
    }

    const el = containerRef.current
    if (el && typeof IntersectionObserver !== 'undefined') {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            obs.disconnect()
            startDecode()
          }
        },
        { rootMargin: '180px' },
      )
      obs.observe(el)
      return () => {
        controller.abort()
        obs.disconnect()
      }
    }

    startDecode()
    return () => {
      controller.abort()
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
        el.muted = false
        el.volume = 1
        if (el.readyState === 0) {
          el.load()
        }
        await el.play()
        setIsPlaying(true)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setLoadError('Browser paused playback. Click Play again to start audio output.')
        } else {
          setLoadError(
            err instanceof Error
              ? `Unable to play this audio stream: ${err.message}`
              : 'Unable to play this audio stream in the current browser.',
          )
        }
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
    <div ref={containerRef} className="rounded-lg border border-[#E4E5DC] bg-[#FFFFFF] p-4 shadow-subtle">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isAiGenerated ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#D78F77]/40 bg-[#D78F77]/10 px-2 py-0.5 text-xs font-medium text-[#8E4C35]">
              <Sparkles className="h-3 w-3 text-[#D78F77]" aria-hidden="true" />
              AI-generated speech
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#304A39]/30 bg-[#304A39]/10 px-2 py-0.5 text-xs font-medium text-[#304A39]">
              <Volume2 className="h-3 w-3 text-[#304A39]" aria-hidden="true" />
              Original recording
            </span>
          )}
          <span className="min-w-0 break-words text-sm font-semibold text-[#28332B]">
            {title}
          </span>
          {providerLabel && (
            <span className="rounded border border-[#E4E5DC] bg-[#EEF0E8]/60 px-2 py-0.5 text-[11px] text-[#747B70]">
              {providerLabel}
            </span>
          )}
        </div>

        {downloadFilename && (
          <a
            href={src}
            download={downloadFilename}
            className="btn-quiet min-h-[36px] px-3 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-[#747B70]" aria-hidden="true" />
            Download
          </a>
        )}
      </div>

      <div className="flex items-center gap-3 rounded-md border border-[#E4E5DC] bg-[#F6F5F0]/65 px-3 py-2">
        <button
          type="button"
          onClick={() => void togglePlay()}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#FFFFFF] transition active:scale-95 ${
            isAiGenerated
              ? 'bg-[#8E533B] hover:bg-[#7A442E]'
              : 'bg-[#304A39] hover:bg-[#304A39]'
          }`}
          aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <div
          className="flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-[3px]"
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
                      ? 'bg-[#D78F77]'
                      : 'bg-[#304A39]'
                    : 'bg-[#E4E5DC]'
                }`}
                style={{ height: `${Math.round(amp * 100)}%` }}
              />
            )
          })}
        </div>

        <span className="shrink-0 text-right font-sans text-xs tabular-nums text-[#747B70] sm:w-24">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </span>
      </div>

      {loadError && (
        <p className="mt-2 text-xs font-medium text-[#8E4C35]">{loadError}</p>
      )}

      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={(e) => {
          setIsPlaying(false)
          setCurrentTime(e.currentTarget.duration || 0)
        }}
        onError={(e) => {
          setIsPlaying(false)
          const code = e.currentTarget.error?.code
          const detail =
            code === 2
              ? 'Network interrupted while fetching audio.'
              : code === 3
                ? 'Browser failed to decode the audio format.'
                : code === 4
                  ? 'Audio stream format or URL unavailable.'
                  : 'Audio file could not be loaded.'
          setLoadError(detail)
        }}
      />
    </div>
  )
}
