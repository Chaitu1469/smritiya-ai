interface UploadProgressProps {
  percent: number
  label?: string
}

export function UploadProgress({ percent, label = 'Preserving audio' }: UploadProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <div className="space-y-1.5" role="status" aria-live="polite">
      <div className="flex items-center justify-between font-sans text-xs text-[#77786E]">
        <span>{label}</span>
        <span className="tabular-nums text-[#292D28]">{clamped}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DDDCD4]">
        <div
          className="h-full rounded-full bg-[#35483A] transition-all duration-200"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}
