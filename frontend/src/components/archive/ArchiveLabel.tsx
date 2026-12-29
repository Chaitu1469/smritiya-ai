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
  | 'peach'

const TONE_CLASSES: Record<LabelTone, string> = {
  stone: 'border-[#E4E5DC] bg-[#EEF0E8] text-[#28332B]',
  muted: 'border-[#E4E5DC] bg-[#F6F5F0] text-[#747B70]',
  olive: 'border-[#B7C3A9]/80 bg-[#EEF0E8] text-[#304A39]',
  forest: 'border-[#304A39]/20 bg-[#304A39]/12 text-[#304A39]',
  terracotta: 'border-[#D78F77]/55 bg-[#F3DCD0]/85 text-[#8E4C35]',
  peach: 'border-[#D78F77]/45 bg-[#F3DCD0] text-[#8E4C35]',
  brass: 'border-[#D78F77]/50 bg-[#F3DCD0]/70 text-[#8E4C35]',
  accent: 'border-[#D78F77]/50 bg-[#F3DCD0]/70 text-[#8E4C35]',
  voice: 'border-[#304A39]/20 bg-[#304A39]/12 text-[#304A39]',
  emerald: 'border-[#B7C3A9]/80 bg-[#EEF0E8] text-[#304A39]',
  danger: 'border-[#D78F77]/70 bg-[#F3DCD0] text-[#7A3B27]',
}

interface ArchiveLabelProps {
  children: ReactNode
  tone?: LabelTone
  className?: string
}

export function ArchiveLabel({ children, tone = 'stone', className = '' }: ArchiveLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
