import { useEffect, useRef } from 'react'

export type AudioVisualState = 'idle' | 'listening' | 'processing' | 'speaking' | 'interrupted' | 'error'

interface AudioLevelVisualizerProps {
  mode: AudioVisualState
  level: number // genuine 0..1 audio amplitude
  label?: string
  theme?: 'light' | 'dark'
}

export function AudioLevelVisualizer({
  mode,
  level,
  label,
  theme = 'light',
}: AudioLevelVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const smoothRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = 440
    const height = 72
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const isActive = mode === 'listening' || mode === 'speaking'
    const clamped = Math.max(0, Math.min(1, level))
    smoothRef.current = isActive ? smoothRef.current * 0.4 + clamped * 0.6 : 0

    const amp = smoothRef.current
    const cy = height / 2
    const isDark = theme === 'dark'

    ctx.beginPath()
    ctx.moveTo(16, cy)
    ctx.lineTo(width - 16, cy)
    ctx.strokeStyle = isDark ? 'rgba(246, 245, 240, 0.18)' : '#E4E5DC'
    ctx.lineWidth = 1
    ctx.stroke()

    const barColor =
      mode === 'speaking'
        ? '#D78F77'
        : mode === 'listening'
          ? isDark
            ? '#B7C3A9'
            : '#304A39'
          : mode === 'error'
            ? '#D78F77'
            : isDark
              ? 'rgba(183, 195, 169, 0.6)'
              : '#B7C3A9'

    const count = 40
    const barW = 3
    const gap = 6
    const totalW = count * barW + (count - 1) * gap
    const startX = (width - totalW) / 2

    for (let i = 0; i < count; i++) {
      const dist = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2)
      const weight = 1 - dist * 0.72
      const barH = isActive
        ? Math.max(3, 3 + amp * 48 * weight * (0.7 + 0.3 * Math.cos((i - count / 2) * 0.65)))
        : 2.5

      ctx.fillStyle = barColor
      ctx.globalAlpha = isActive ? 0.55 + amp * 0.45 : isDark ? 0.4 : 0.5
      ctx.beginPath()
      ctx.roundRect(startX + i * (barW + gap), cy - barH / 2, barW, barH, 1.5)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }, [mode, level, theme])

  return (
    <div className="flex flex-col items-center gap-2">
      <canvas
        ref={canvasRef}
        style={{ width: 440, height: 72 }}
        className="max-w-full"
        role="img"
        aria-label={label || `Audio level indicator (${mode})`}
      />
      {label && (
        <p className={`text-sm font-medium ${theme === 'dark' ? 'text-[#EEF0E8]' : 'text-[#28332B]'}`}>
          {label}
        </p>
      )}
    </div>
  )
}
