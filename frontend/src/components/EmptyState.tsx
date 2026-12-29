import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  description: string
  action?: ReactNode
  secondaryAction?: ReactNode
  className?: string
}

export function EmptyState({
  title,
  description,
  action,
  secondaryAction,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`paper-sheet px-6 py-12 text-center sm:px-10 sm:py-16 ${className}`}
    >
      <div className="mx-auto max-w-md space-y-3">
        <h2 className="font-editorial text-2xl font-normal text-[#29342D] sm:text-3xl">
          {title}
        </h2>
        <p className="font-sans text-sm leading-relaxed text-[#72796F]">{description}</p>
        {(action || secondaryAction) && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
            {action}
            {secondaryAction}
          </div>
        )}
      </div>
    </div>
  )
}
