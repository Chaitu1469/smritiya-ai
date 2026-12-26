interface PhotoFrameProps {
  src: string
  alt: string
  caption: string
  plateLabel?: string
  aspectClassName?: string
  variant?: 'light' | 'dark'
  className?: string
}

export function PhotoFrame({
  src,
  alt,
  caption,
  plateLabel,
  aspectClassName = 'aspect-[4/3]',
  variant = 'light',
  className = '',
}: PhotoFrameProps) {
  const isDark = variant === 'dark'

  return (
    <figure
      className={`group overflow-hidden rounded-sm border p-2.5 transition duration-500 ease-out motion-reduce:transform-none ${
        isDark
          ? 'border-brass/40 bg-walnut text-warmwhite shadow-exhibition hover:border-brass/70'
          : 'border-warmborder bg-paper text-ink shadow-photo hover:border-brass-dark'
      } ${className}`}
    >
      <div className="relative overflow-hidden rounded-[2px] bg-midnight">
        <img
          src={src}
          alt={alt}
          className={`archival-photo-img ${aspectClassName} group-hover:scale-[1.025] motion-reduce:group-hover:scale-100`}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(33,26,23,0.06) 0%, transparent 38%, rgba(33,26,23,0.34) 100%)',
          }}
        />
      </div>
      <figcaption className="mt-2.5 flex items-baseline justify-between gap-2 px-1">
        <span className={`font-hand text-base leading-snug ${isDark ? 'text-brass-soft' : 'text-walnut'}`}>
          {caption}
        </span>
        {plateLabel && (
          <span
            className={`shrink-0 font-sans text-[10px] font-medium uppercase tracking-[0.18em] ${
              isDark ? 'text-brass-soft' : 'text-ink-muted'
            }`}
          >
            {plateLabel}
          </span>
        )}
      </figcaption>
    </figure>
  )
}
