import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <div
      className={`flex flex-col gap-5 border-b border-[#E3E5DC] pb-7 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="max-w-2xl space-y-2">
        {eyebrow && (
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-[#72796F]">
            {eyebrow}
          </p>
        )}
        <h1 className="font-editorial text-3xl font-normal tracking-tight text-[#29342D] sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="font-sans text-[15px] leading-relaxed text-[#72796F]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}
