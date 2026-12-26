import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface StatusBannerProps {
  capabilities: CapabilitiesStatus | null
  dark?: boolean
}

export function StatusBanner({ capabilities }: StatusBannerProps) {
  if (!capabilities) return null

  if (capabilities.sarvam_api_configured) {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-[#4DD4A5]/35 bg-[#121A29] px-4 py-3 font-sans text-xs leading-relaxed text-[#9AA7BA]">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4DD4A5]" aria-hidden="true" />
        <div>
          <span className="font-semibold text-[#F4F6FC]">Sarvam API key configured server-side.</span>{' '}
          Saaras STT, Sarvam 105B intelligence, Instant Voice Cloning, and Bulbul narration routes are ready for live execution.
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-3 rounded-lg border border-[#243047] bg-[#121A29] px-4 py-3 font-sans text-xs leading-relaxed text-[#9AA7BA]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#46D9C6]" aria-hidden="true" />
      <div>
        <span className="font-semibold text-[#F4F6FC]">
          Awaiting SARVAM_API_KEY in backend/.env:
        </span>{' '}
        Microphone capture, uploads, vault organization, timeline events, and manual transcript edits work locally. Live Sarvam speech recognition, 105B generation, and voice cloning remain disabled until a server key is placed in{' '}
        <code className="rounded border border-[#243047] bg-[#0D1220] px-1.5 py-0.5 font-mono-data text-[11px] text-[#A5F3E5]">
          backend/.env
        </code>
        .
      </div>
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FF6B75]/45 bg-[#FF6B75]/10 px-4 py-3 font-sans text-sm text-[#FF9BA2]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B75]" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-outline px-3 py-1.5 text-xs">
          Retry
        </button>
      )}
    </div>
  )
}
