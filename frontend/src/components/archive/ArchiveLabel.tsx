import type { ReactNode } from 'react'

export type ArchiveLabelTone = 'brass' | 'olive' | 'burgundy' | 'terracotta' | 'dark' | 'paper'

interface ArchiveLabelProps {
  children: ReactNode
  tone?: ArchiveLabelTone
  className?: string
}

const TONE_CLASSES: Record<ArchiveLabelTone, string> = {
  brass: 'border-brass/45 bg-brass-soft text-walnut',
  olive: 'border-olive/45 bg-olive-soft text-deepforest',
  burgundy: 'border-burgundy/40 bg-burgundy-soft text-burgundy-dark',
  terracotta: 'border-terracotta/40 bg-terracotta-soft text-terracotta-dark',
  dark: 'border-brass/40 bg-walnut/90 text-brass-soft',
  paper: 'border-warmborder bg-paper text-ink-muted',
}

export function ArchiveLabel({ children, tone = 'paper', className = '' }: ArchiveLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-0.5 font-sans text-[11px] font-medium uppercase tracking-[0.12em] ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
