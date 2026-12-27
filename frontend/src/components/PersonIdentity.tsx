interface PersonIdentityProps {
  name: string
  photoUrl?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  tone?: 'stone' | 'olive'
  className?: string
}

const SIZE_MAP: Record<NonNullable<PersonIdentityProps['size']>, { box: string; text: string }> = {
  sm: { box: 'h-10 w-10 rounded-md', text: 'text-sm' },
  md: { box: 'h-12 w-12 rounded-md', text: 'text-base' },
  lg: { box: 'h-16 w-16 rounded-lg', text: 'text-xl' },
  xl: { box: 'h-24 w-24 rounded-lg', text: 'text-3xl' },
}

export function PersonIdentity({
  name,
  photoUrl,
  size = 'md',
  tone = 'stone',
  className = '',
}: PersonIdentityProps) {
  const dims = SIZE_MAP[size]

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${dims.box} shrink-0 border border-[#D9D5CA] bg-[#EAE6DC] object-cover ${className}`}
      />
    )
  }

  const initials = (name || 'F')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  const colorStyle =
    tone === 'olive'
      ? 'border-[#35483A]/30 bg-[#35483A] text-[#FAF9F5]'
      : 'border-[#D9D5CA] bg-[#EAE6DC] text-[#414B3B]'

  return (
    <div
      className={`${dims.box} ${colorStyle} ${dims.text} flex shrink-0 items-center justify-center border font-editorial select-none ${className}`}
      aria-hidden="true"
    >
      {initials || 'F'}
    </div>
  )
}
