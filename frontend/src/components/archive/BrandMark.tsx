interface BrandMarkProps {
  size?: number
  inverted?: boolean
  className?: string
}

export function BrandMark({ size = 34, inverted = false, className = '' }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="11"
        fill={inverted ? '#F6F5F0' : '#304A39'}
      />
      <path
        d="M8.5 18.5C11 18.5 11.8 12.5 14.5 12.5C17.2 12.5 16.8 24 19.5 24C22.2 24 21.8 14.5 24.5 14.5C26 14.5 26.5 18.5 27.5 18.5"
        stroke={inverted ? '#304A39' : '#F6F5F0'}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26.5" cy="10.5" r="2.2" fill="#D78F77" />
    </svg>
  )
}
