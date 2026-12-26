interface VoiceAvatarProps {
  id: string
  name: string
  photoUrl?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

function hashSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

const SIZE_MAP: Record<NonNullable<VoiceAvatarProps['size']>, string> = {
  sm: 'h-10 w-10 rounded-lg',
  md: 'h-14 w-14 rounded-xl',
  lg: 'h-20 w-20 rounded-xl',
  xl: 'h-28 w-28 rounded-2xl',
}

export function VoiceAvatar({ id, name, photoUrl, size = 'md', className = '' }: VoiceAvatarProps) {
  const boxClass = SIZE_MAP[size]

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${boxClass} shrink-0 border border-[#243047] bg-[#0D1220] object-cover ${className}`}
      />
    )
  }

  const seed = hashSeed(`${id}:${name}`)
  const bars = [0, 1, 2, 3, 4].map((idx) => {
    const val = ((seed >> (idx * 3)) % 7) + 4
    return Math.min(18, val * 1.45)
  })
  const primary = seed % 2 === 0 ? '#8B7CFF' : '#46D9C6'
  const secondary = seed % 2 === 0 ? '#46D9C6' : '#A5F3E5'
  const initials = (name || 'V')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')

  return (
    <div
      className={`${boxClass} relative flex shrink-0 items-center justify-center overflow-hidden border border-[#243047] bg-[#0D1220] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <defs>
          <radialGradient id={`av-${seed}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor={primary} stopOpacity="0.28" />
            <stop offset="100%" stopColor="#080B12" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#av-${seed})`} />
        <circle cx="32" cy="32" r="24" fill="none" stroke={primary} strokeOpacity="0.25" strokeWidth="1" />
        <circle cx="32" cy="32" r="17" fill="none" stroke={secondary} strokeOpacity="0.22" strokeWidth="1" strokeDasharray="3 3" />
        {bars.map((h, i) => {
          const x = 18 + i * 7
          return (
            <line
              key={i}
              x1={x}
              y1={32 - h}
              x2={x}
              y2={32 + h}
              stroke={i % 2 === 0 ? primary : secondary}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeOpacity="0.9"
            />
          )
        })}
      </svg>
      <span className="sr-only">{initials}</span>
    </div>
  )
}
