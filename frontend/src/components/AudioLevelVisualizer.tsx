import { useEffect, useRef } from 'react'

export type AudioVisualState = 'idle' | 'listening' | 'processing' | 'speaking' | 'interrupted' | 'error'

interface AudioLevelVisualizerProps {
  mode: AudioVisualState
  level: number // genuine 0..1 audio amplitude
  label?: string
}

export function AudioLevelVisualizer({ mode, level, label }: AudioLevelVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const smoothRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = 420
    const height = 76
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const isActive = mode === 'listening' || mode === 'speaking'
    const clamped = Math.max(0, Math.min(1, level))
    smoothRef.current = isActive ? smoothRef.current * 0.4 + clamped * 0.6 : 0

    const amp = smoothRef.current
    const cy = height / 2

    // Quiet baseline guide
    ctx.beginPath()
    ctx.moveTo(16, cy)
    ctx.lineTo(width - 16, cy)
    ctx.strokeStyle = '#D9D5CA'
    ctx.lineWidth = 1
    ctx.stroke()

    const barColor =
      mode === 'speaking'
        ? '#A66D53'
        : mode === 'listening'
          ? '#35483A'
          : mode === 'error'
            ? '#8E533B'
            : '#A4AD96'

    const count = 36
    const barW = 3
    const gap = 6
    const totalW = count * barW + (count - 1) * gap
    const startX = (width - totalW) / 2

    for (let i = 0; i < count; i++) {
      const dist = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2)
      const weight = 1 - dist * 0.72
      const barH = isActive
        ? Math.max(3, 3 + amp * 46 * weight * (0.7 + 0.3 * Math.cos((i - count / 2) * 0.65)))
        : 2

      ctx.fillStyle = barColor
      ctx.globalAlpha = isActive ? 0.5 + amp * 0.5 : 0.45
      ctx.beginPath()
      ctx.roundRect(startX + i * (barW + gap), cy - barH / 2, barW, barH, 1.5)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }, [mode, level])

  return (
    <div className="flex flex-col items-center">
      <canvas
        ref={canvasRef}
        style={{ width: 420, height: 76 }}
        className="max-w-full"
        role="img"
        aria-label={label || `Audio level indicator (${mode})`}
      />
    </div>
  )
}
