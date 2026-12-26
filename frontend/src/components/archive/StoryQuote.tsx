interface StoryQuoteProps {
  quote: string
  attribution?: string
  dark?: boolean
  className?: string
}

export function StoryQuote({ quote, attribution, dark = false, className = '' }: StoryQuoteProps) {
  if (!quote.trim()) return null

  return (
    <blockquote
      className={`border-l-2 pl-5 py-1 ${
        dark ? 'border-brass/75 text-warmwhite' : 'border-terracotta/70 text-ink'
      } ${className}`}
    >
      <p
        className={`font-editorial text-lg font-normal italic leading-relaxed sm:text-xl ${
          dark ? 'text-ivory' : 'text-walnut'
        }`}
      >
        &ldquo;{quote.trim()}&rdquo;
      </p>
      {attribution && (
        <footer
          className={`mt-1.5 font-sans text-xs uppercase tracking-[0.16em] ${
            dark ? 'text-brass-soft/85' : 'text-ink-muted'
          }`}
        >
          — {attribution}
        </footer>
      )}
    </blockquote>
  )
}
