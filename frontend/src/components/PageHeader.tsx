import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
  tone?: 'light' | 'forest' | 'sage'
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = '',
  tone = 'light',
}: PageHeaderProps) {
  const isDark = tone === 'forest'
  return (
    <div
      className={`flex flex-col gap-5 pb-6 sm:flex-row sm:items-end sm:justify-between ${
        isDark ? 'border-b border-[#F6F5F0]/20 text-[#FFFFFF]' : 'border-b border-[#E4E5DC] text-[#28332B]'
      } ${className}`}
    >
      <div className="max-w-2xl space-y-2.5">
        {eyebrow && (
          <p
            className={
              isDark
                ? 'inline-flex items-center rounded-full border border-[#F6F5F0]/25 bg-[#FFFFFF]/10 px-3.5 py-1 font-sans text-xs font-semibold tracking-wide text-[#F3DCD0]'
                : 'eyebrow-pill'
            }
          >
            {eyebrow}
          </p>
        )}
        <h1
          className={`font-editorial text-4xl font-normal leading-[1.08] tracking-tight sm:text-5xl ${
            isDark ? 'text-[#FFFFFF]' : 'text-[#28332B]'
          }`}
        >
          {title}
        </h1>
        {description && (
          <p
            className={`font-sans text-base leading-relaxed ${
              isDark ? 'text-[#EEF0E8]/85' : 'text-[#747B70]'
            }`}
          >
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:flex-nowrap">{actions}</div>}
    </div>
  )
}
