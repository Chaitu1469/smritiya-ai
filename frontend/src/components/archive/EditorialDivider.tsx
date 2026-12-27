interface EditorialDividerProps {
  label?: string
  className?: string
}

export function EditorialDivider({ label, className = '' }: EditorialDividerProps) {
  if (!label) {
    return <hr className={`border-0 border-t border-[#D9D5CA] ${className}`} />
  }

  return (
    <div className={`hairline-rule ${className}`}>
      <span className="shrink-0 text-xs font-medium text-[#77786E]">{label}</span>
    </div>
  )
}
