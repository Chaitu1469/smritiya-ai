interface BrandMarkProps {
  className?: string
  size?: number
}

/**
 * Heirloom archival emblem: interlocking locket oval and subtle vocal resonance arc
 * representing voices passed cleanly across generations.
 */
export function BrandMark({ className = '', size = 40 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="40" height="40" rx="6" fill="#34261F" stroke="#B99A62" strokeWidth="1.25" />
      <rect x="5" y="5" width="34" height="34" rx="4" stroke="#B99A62" strokeOpacity="0.32" strokeWidth="0.75" />
      {/* Interlocking generational arcs */}
      <circle cx="18" cy="22" r="8.25" stroke="#B99A62" strokeWidth="1.25" strokeOpacity="0.9" />
      <circle cx="26" cy="22" r="8.25" stroke="#F9F4EA" strokeWidth="1.25" strokeOpacity="0.78" />
      {/* Vertical archival voice cadence lines at center intersection */}
      <path
        d="M22 15.5V28.5M19 18.5V25.5M25 18.5V25.5"
        stroke="#B99A62"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
