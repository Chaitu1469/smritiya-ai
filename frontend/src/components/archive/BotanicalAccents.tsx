interface BotanicalProps {
  className?: string
}

/** Delicate hand-drawn botanical olive sprig accent for editorial sections. */
export function BotanicalSprig({ className = '' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 120 44"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6 34C28 24 62 18 114 14"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path d="M26 26C22 15 30 7 39 9C40 18 33 25 26 26Z" fill="currentColor" opacity="0.22" />
      <path d="M52 21C50 9 60 3 69 7C68 16 61 22 52 21Z" fill="currentColor" opacity="0.26" />
      <path d="M80 17C80 7 90 3 98 8C95 16 88 20 80 17Z" fill="currentColor" opacity="0.2" />
      <path d="M40 24C44 33 54 38 62 34C57 26 48 22 40 24Z" fill="currentColor" opacity="0.18" />
      <path d="M68 19C73 28 84 31 92 26C86 19 76 17 68 19Z" fill="currentColor" opacity="0.2" />
    </svg>
  )
}

/** Organic rounded divider line with tiny leaf mark. */
export function FamilySectionMark({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3" aria-hidden="true">
      <span className={`h-px flex-1 ${light ? 'bg-[#F6F5F0]/20' : 'bg-[#E4E5DC]'}`} />
      <svg
        viewBox="0 0 28 28"
        fill="none"
        className={`h-5 w-5 ${light ? 'text-[#D78F77]' : 'text-[#687B5A]'}`}
      >
        <path
          d="M14 24C14 16 14 10 21 5C14 5 8 10 8 18C8 21 10.5 23.5 14 24Z"
          fill="currentColor"
          opacity="0.35"
        />
        <path
          d="M14 24C14 17 11 11 5 9C5 15 8.5 22 14 24Z"
          fill="currentColor"
          opacity="0.55"
        />
      </svg>
      <span className={`h-px flex-1 ${light ? 'bg-[#F6F5F0]/20' : 'bg-[#E4E5DC]'}`} />
    </div>
  )
}
