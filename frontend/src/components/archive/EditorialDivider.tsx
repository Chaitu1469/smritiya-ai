interface EditorialDividerProps {
  label?: string
  dark?: boolean
  className?: string
}

export function EditorialDivider({ label, dark: _dark = false, className = '' }: EditorialDividerProps) {
  if (!label) {
    return (
      <div
        className={`h-px w-full bg-gradient-to-r from-transparent via-[#243047] to-transparent ${className}`}
        aria-hidden="true"
      />
    )
  }

  return (
    <div className={`signal-divider ${className}`}>
      <span className="shrink-0 font-mono-data text-[11px] font-medium uppercase tracking-[0.2em] text-[#9AA7BA]">
        {label}
      </span>
    </div>
  )
}
