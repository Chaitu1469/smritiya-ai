interface EditorialDividerProps {
  label: string
  dark?: boolean
  className?: string
}

export function EditorialDivider({ label, dark = false, className = '' }: EditorialDividerProps) {
  return (
    <div
      className={`flex items-center gap-4 ${className}`}
      role="separator"
      aria-label={label}
    >
      <div
        className={`h-px flex-1 ${
          dark
            ? 'bg-gradient-to-r from-transparent via-brass/50 to-brass/75'
            : 'bg-gradient-to-r from-transparent via-inputborder/60 to-brass-dark/70'
        }`}
      />
      <span
        className={`font-sans text-[11px] font-semibold uppercase tracking-[0.22em] ${
          dark ? 'text-brass-soft' : 'text-brass-dark'
        }`}
      >
        {label}
      </span>
      <div
        className={`h-px flex-1 ${
          dark
            ? 'bg-gradient-to-l from-transparent via-brass/50 to-brass/75'
            : 'bg-gradient-to-l from-transparent via-inputborder/60 to-brass-dark/70'
        }`}
      />
    </div>
  )
}
