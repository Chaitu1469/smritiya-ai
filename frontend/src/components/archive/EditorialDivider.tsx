interface EditorialDividerProps {
  label?: string
  className?: string
}

export function EditorialDivider({ label, className = '' }: EditorialDividerProps) {
  if (!label) {
    return <hr className={`border-0 border-t border-[#E4E5DC] ${className}`} />
  }

  return (
    <div className={`hairline-rule ${className}`}>
      <span className="shrink-0 text-xs font-medium text-[#747B70]">{label}</span>
    </div>
  )
}
