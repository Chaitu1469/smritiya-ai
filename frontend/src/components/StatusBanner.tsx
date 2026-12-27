import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface StatusBannerProps {
  capabilities: CapabilitiesStatus | null
}

export function StatusBanner({ capabilities }: StatusBannerProps) {
  if (!capabilities) return null

  if (capabilities.sarvam_api_configured) {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-[#A4AD96]/60 bg-[#FAF9F5] px-4 py-3 text-xs leading-relaxed text-[#292D28]">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35483A]" aria-hidden="true" />
        <div>
          <span className="font-semibold">Sarvam backend service connected.</span>{' '}
          <span className="text-[#77786E]">
            Saaras transcription, Sarvam 105B conversations, and authorized voice synthesis are available.
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-[#D9D5CA] bg-[#FAF9F5] px-4 py-3 text-xs leading-relaxed text-[#77786E]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A38B62]" aria-hidden="true" />
      <div>
        <span className="font-semibold text-[#292D28]">Awaiting Sarvam API key in backend/.env.</span>{' '}
        Local audio recording, file uploads, timeline entries, and archive organization work offline; transcription and voice generation activate once a key is added to{' '}
        <code className="rounded border border-[#D9D5CA] bg-[#EAE6DC] px-1.5 py-0.5 text-[11px] text-[#292D28]">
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#A66D53]/50 bg-[#A66D53]/10 px-4 py-3 text-sm text-[#6E3D28]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A66D53]" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-quiet">
          Try again
        </button>
      )}
    </div>
  )
}
