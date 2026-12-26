interface BrandMarkProps {
  size?: number
  className?: string
}

export function BrandMark({ size = 36, className = '' }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="smritiyaWaveGrad" x1="6" y1="8" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8B7CFF" />
          <stop offset="100%" stopColor="#46D9C6" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="37" height="37" rx="10" fill="#121A29" stroke="#243047" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="13.5" stroke="url(#smritiyaWaveGrad)" strokeWidth="1.15" strokeOpacity="0.45" />
      <line x1="11.5" y1="17" x2="11.5" y2="23" stroke="#46D9C6" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="15.75" y1="13" x2="15.75" y2="27" stroke="#A5F3E5" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="20" y1="10.5" x2="20" y2="29.5" stroke="#8B7CFF" strokeWidth="2.3" strokeLinecap="round" />
      <line x1="24.25" y1="14" x2="24.25" y2="26" stroke="#A5F3E5" strokeWidth="2.1" strokeLinecap="round" />
      <line x1="28.5" y1="17.5" x2="28.5" y2="22.5" stroke="#46D9C6" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  )
}
