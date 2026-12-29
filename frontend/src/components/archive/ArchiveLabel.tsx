import type { ReactNode } from 'react'

type LabelTone =
  | 'stone'
  | 'olive'
  | 'forest'
  | 'terracotta'
  | 'brass'
  | 'muted'
  | 'accent'
  | 'voice'
  | 'emerald'
  | 'danger'

const TONE_CLASSES: Record<LabelTone, string> = {
  stone: 'border-[#E3E5DC] bg-[#ECEFE8] text-[#29342D]',
  muted: 'border-[#E3E5DC] bg-[#F5F4EF] text-[#72796F]',
  olive: 'border-[#A7B69D]/60 bg-[#ECEFE8] text-[#3E5945]',
  forest: 'border-[#3E5945]/25 bg-[#3E5945]/12 text-[#3E5945]',
  terracotta: 'border-[#C98C68]/50 bg-[#F2DDD2]/80 text-[#8D5436]',
  brass: 'border-[#C98C68]/45 bg-[#F2DDD2]/65 text-[#8D5436]',
  accent: 'border-[#C98C68]/45 bg-[#F2DDD2]/65 text-[#8D5436]',
  voice: 'border-[#3E5945]/25 bg-[#3E5945]/12 text-[#3E5945]',
  emerald: 'border-[#A7B69D]/60 bg-[#ECEFE8] text-[#3E5945]',
  danger: 'border-[#C98C68]/60 bg-[#F2DDD2] text-[#7A3F25]',
}

interface ArchiveLabelProps {
  children: ReactNode
  tone?: LabelTone
  className?: string
}

export function ArchiveLabel({ children, tone = 'stone', className = '' }: ArchiveLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
