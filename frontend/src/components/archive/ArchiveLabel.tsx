import type { ReactNode } from 'react'

type LabelTone =
  | 'stone'
  | 'olive'
  | 'forest'
  | 'terracotta'
  | 'brass'
  | 'muted'
  // Semantic aliases so callers remain crisp
  | 'accent'
  | 'voice'
  | 'emerald'
  | 'danger'

const TONE_CLASSES: Record<LabelTone, string> = {
  stone: 'border-[#D9D5CA] bg-[#EAE6DC]/75 text-[#292D28]',
  muted: 'border-[#D9D5CA] bg-[#FAF9F5] text-[#77786E]',
  olive: 'border-[#414B3B]/25 bg-[#414B3B]/10 text-[#414B3B]',
  forest: 'border-[#35483A]/25 bg-[#35483A]/10 text-[#35483A]',
  terracotta: 'border-[#A66D53]/35 bg-[#A66D53]/10 text-[#7D4730]',
  brass: 'border-[#A38B62]/35 bg-[#A38B62]/15 text-[#5D4C2F]',
  accent: 'border-[#A38B62]/35 bg-[#A38B62]/15 text-[#5D4C2F]',
  voice: 'border-[#35483A]/25 bg-[#35483A]/10 text-[#35483A]',
  emerald: 'border-[#414B3B]/25 bg-[#414B3B]/10 text-[#35483A]',
  danger: 'border-[#A66D53]/45 bg-[#A66D53]/15 text-[#7D4730]',
}

interface ArchiveLabelProps {
  children: ReactNode
  tone?: LabelTone
  className?: string
}

export function ArchiveLabel({ children, tone = 'stone', className = '' }: ArchiveLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
