import type { ReactNode } from 'react'
import { BotanicalSprig } from './archive/BotanicalAccents'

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
      className={`relative overflow-hidden rounded-[2rem] border border-[#E4E5DC] bg-gradient-to-br from-[#FFFFFF] via-[#FAF9F5] to-[#F3DCD0]/38 px-6 py-12 text-center shadow-card sm:px-10 sm:py-16 ${className}`}
    >
      <div className="relative z-10 mx-auto max-w-md space-y-3">
        <BotanicalSprig className="mx-auto h-8 w-24 text-[#687B5A]" />
        <h2 className="font-editorial text-3xl font-normal text-[#28332B] sm:text-[2.1rem]">
          {title}
        </h2>
        <p className="font-sans text-sm leading-relaxed text-[#747B70] sm:text-base">{description}</p>
        {(action || secondaryAction) && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            {action}
            {secondaryAction}
          </div>
        )}
      </div>
    </div>
  )
}
