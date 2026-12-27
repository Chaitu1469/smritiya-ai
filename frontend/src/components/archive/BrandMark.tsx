interface BrandMarkProps {
  size?: number
  className?: string
}

export function BrandMark({ size = 32, className = '' }: BrandMarkProps) {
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
      <rect x="1" y="1" width="34" height="34" rx="8" fill="#FAF9F5" stroke="#D9D5CA" strokeWidth="1.25" />
      <path d="M9.5 18C12 18 12.5 12.5 15 12.5C17.5 12.5 17 23.5 19.5 23.5C22 23.5 21.5 14.5 24 14.5C25.8 14.5 26 18 27.5 18" stroke="#35483A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18" cy="18" r="13.5" stroke="#A38B62" strokeOpacity="0.35" strokeWidth="1" />
    </svg>
  )
}
