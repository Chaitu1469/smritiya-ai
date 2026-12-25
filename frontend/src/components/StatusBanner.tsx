import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface StatusBannerProps {
  capabilities: CapabilitiesStatus | null
}

export function StatusBanner({ capabilities }: StatusBannerProps) {
  if (!capabilities) return null
  if (capabilities.sarvam_api_configured) {
    return (
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-forest/25 bg-forest-soft/70 px-4 py-3 text-sm text-forest-dark">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
        <div>
          <span className="font-semibold">Sarvam backend key detected.</span>{' '}
          Saaras transcription, Sarvam 105B story intelligence, and voice synthesis endpoints are ready for live testing.
        </div>
      </div>
    )
  }

  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amberwarm/30 bg-cream px-4 py-3.5 text-sm text-espresso">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amberwarm" />
      <div>
        <span className="font-semibold">Awaiting SARVAM_API_KEY in server .env:</span>{' '}
        Recording, audio upload, manual transcript/story editing, Family Vault organization, and Call Companion notes work now. Live Saaras transcription, Sarvam 105B generation, and Content Studio / Bulbul speech synthesis will return an explicit setup notice until your Indus API key is placed in <code className="rounded bg-white px-1.5 py-0.5 text-xs">.env</code>.
      </div>
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-sm text-terracotta-dark"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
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
