import { useEffect, useRef } from 'react'

export type VisualizerMode = 'idle' | 'listening' | 'processing' | 'speaking' | 'interrupted' | 'error'

interface VoiceVisualizerProps {
  mode: VisualizerMode
  level: number // 0..1 genuine RMS audio level
  label?: string
}

export function VoiceVisualizer({ mode, level, label }: VoiceVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const smoothLevelRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = 340
    const height = 220
    canvas.width = width * dpr
    canvas.height = height * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const clamped = Math.max(0, Math.min(1, level))
    const isReactive = mode === 'listening' || mode === 'speaking'
    smoothLevelRef.current = isReactive
      ? smoothLevelRef.current * 0.45 + clamped * 0.55
      : 0

    const amp = smoothLevelRef.current
    const cx = width / 2
    const cy = height / 2

    ctx.clearRect(0, 0, width, height)

    const accent =
      mode === 'speaking'
        ? '#8B7CFF'
        : mode === 'listening'
          ? '#46D9C6'
          : mode === 'processing'
            ? '#A5F3E5'
            : mode === 'error'
              ? '#FF6B75'
              : '#64748B'

    const secondary =
      mode === 'speaking'
        ? 'rgba(139, 124, 255, 0.22)'
        : mode === 'listening'
          ? 'rgba(70, 217, 198, 0.24)'
          : mode === 'processing'
            ? 'rgba(165, 243, 229, 0.16)'
            : mode === 'error'
              ? 'rgba(255, 107, 117, 0.18)'
              : 'rgba(36, 48, 71, 0.55)'

    // Calm outer measurement ring
    const baseRadius = 56
    const dynamicRadius = baseRadius + amp * 26

    ctx.beginPath()
    ctx.arc(cx, cy, dynamicRadius + 14, 0, Math.PI * 2)
    ctx.strokeStyle = secondary
    ctx.lineWidth = 1.25
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(cx, cy, dynamicRadius, 0, Math.PI * 2)
    ctx.fillStyle = '#0D1220'
    ctx.fill()
    ctx.strokeStyle = accent
    ctx.lineWidth = isReactive ? 2.2 : 1.5
    ctx.stroke()

    // 32 horizontal acoustic bars inside / across the center reactive ONLY to genuine audio RMS
    const barCount = 32
    const barWidth = 3.2
    const gap = 3.8
    const totalWidth = barCount * barWidth + (barCount - 1) * gap
    const startX = cx - totalWidth / 2

    for (let i = 0; i < barCount; i++) {
      const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2)
      const envelope = 1 - distFromCenter * 0.72
      // Calm static low height when idle / processing / error
      const barH = isReactive
        ? 4 + Math.max(0.03, amp) * 68 * envelope * (0.65 + 0.35 * Math.cos((i - barCount / 2) * 0.75))
        : mode === 'processing'
          ? 7 * envelope
          : 3

      const x = startX + i * (barWidth + gap)
      const y = cy - barH / 2
      ctx.fillStyle = accent
      ctx.globalAlpha = isReactive ? 0.55 + amp * 0.45 : mode === 'idle' ? 0.35 : 0.7
      ctx.beginPath()
      ctx.roundRect(x, y, barWidth, barH, 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }, [mode, level])

  return (
    <div className="flex flex-col items-center justify-center">
      <canvas
        ref={canvasRef}
        style={{ width: 340, height: 220 }}
        className="max-w-full"
        aria-label={label || `Voice activity visualizer (${mode})`}
        role="img"
      />
      <div className="mt-2 flex items-center gap-3 font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#9AA7BA]">
        <span>State: {mode}</span>
        {(mode === 'listening' || mode === 'speaking') && (
          <span>RMS {(Math.min(1, Math.max(0, level)) * 100).toFixed(0)}%</span>
        )}
      </div>
    </div>
  )
}
