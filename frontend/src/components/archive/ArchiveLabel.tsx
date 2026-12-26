import type { ReactNode } from 'react'

type BadgeTone =
  | 'accent'
  | 'voice'
  | 'emerald'
  | 'danger'
  | 'muted'
  | 'brass'
  | 'olive'
  | 'terracotta'
  | 'burgundy'
  | 'midnight'
  | 'paper'

const TONE_MAP: Record<BadgeTone, string> = {
  accent: 'border-[#8B7CFF]/40 bg-[#8B7CFF]/15 text-[#C4BCFF]',
  voice: 'border-[#46D9C6]/40 bg-[#46D9C6]/15 text-[#A5F3E5]',
  emerald: 'border-[#4DD4A5]/40 bg-[#4DD4A5]/15 text-[#8CE9C7]',
  danger: 'border-[#FF6B75]/45 bg-[#FF6B75]/15 text-[#FF9BA2]',
  muted: 'border-[#243047] bg-[#0D1220] text-[#9AA7BA]',
  // Backward-compatible semantic aliases
  brass: 'border-[#8B7CFF]/40 bg-[#8B7CFF]/15 text-[#C4BCFF]',
  olive: 'border-[#4DD4A5]/40 bg-[#4DD4A5]/15 text-[#8CE9C7]',
  terracotta: 'border-[#46D9C6]/40 bg-[#46D9C6]/15 text-[#A5F3E5]',
  burgundy: 'border-[#FF6B75]/45 bg-[#FF6B75]/15 text-[#FF9BA2]',
  midnight: 'border-[#243047] bg-[#182235] text-[#F4F6FC]',
  paper: 'border-[#243047] bg-[#0D1220] text-[#9AA7BA]',
}

interface ArchiveLabelProps {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}

export function ArchiveLabel({ children, tone = 'muted', className = '' }: ArchiveLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono-data text-[11px] font-medium uppercase tracking-[0.12em] ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  )
}
