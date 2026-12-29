interface PersonIdentityProps {
  name: string
  photoUrl?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  tone?: 'stone' | 'olive' | 'peach' | 'sage'
  variant?: 'rounded' | 'circle' | 'arch'
  className?: string
}

const SIZE_MAP: Record<NonNullable<PersonIdentityProps['size']>, { box: string; text: string }> = {
  sm: { box: 'h-10 w-10', text: 'text-sm' },
  md: { box: 'h-14 w-14', text: 'text-lg' },
  lg: { box: 'h-20 w-20', text: 'text-2xl' },
  xl: { box: 'h-28 w-28', text: 'text-4xl' },
}

const VARIANT_MAP: Record<NonNullable<PersonIdentityProps['variant']>, string> = {
  rounded: 'rounded-2xl',
  circle: 'rounded-full',
  arch: 'portrait-arch',
}

export function PersonIdentity({
  name,
  photoUrl,
  size = 'md',
  tone = 'stone',
  variant = 'circle',
  className = '',
}: PersonIdentityProps) {
  const dims = SIZE_MAP[size]
  const shape = VARIANT_MAP[variant]

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${dims.box} ${shape} shrink-0 border-2 border-[#FFFFFF] bg-[#EEF0E8] object-cover object-top shadow-subtle ${className}`}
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
      ? 'border-[#F6F5F0]/25 bg-[#304A39] text-[#F6F5F0]'
      : tone === 'peach'
        ? 'border-[#D78F77]/35 bg-[#F3DCD0] text-[#8E4C35]'
        : tone === 'sage'
          ? 'border-[#B7C3A9]/70 bg-[#EEF0E8] text-[#304A39]'
          : 'border-[#E4E5DC] bg-gradient-to-br from-[#EEF0E8] to-[#F3DCD0]/70 text-[#304A39]'

  return (
    <div
      className={`${dims.box} ${shape} ${colorStyle} ${dims.text} flex shrink-0 items-center justify-center border font-editorial select-none shadow-subtle ${className}`}
      aria-hidden="true"
    >
      {initials || 'F'}
    </div>
  )
}
