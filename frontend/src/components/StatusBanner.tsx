import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface StatusBannerProps {
  capabilities: CapabilitiesStatus | null
}

export function StatusBanner({ capabilities }: StatusBannerProps) {
  if (!capabilities) return null
  if (capabilities.sarvam_api_configured) {
    return (
      <div className="mb-6 flex items-start gap-3 rounded-xl border border-olive/45 bg-olive-soft/90 px-4 py-3 font-sans text-sm text-olive-dark shadow-soft">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-olive" />
        <div>
          <span className="font-semibold">Sarvam backend key detected.</span>{' '}
          Saaras transcription, Sarvam 105B story intelligence, and voice synthesis endpoints are ready for live testing.
        </div>
      </div>
    )
  }

  return (
    <div className="mb-6 flex items-start gap-3 rounded-xl border border-gold/50 bg-paper px-4 py-3.5 font-sans text-sm text-ink shadow-soft">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-copper" />
      <div>
        <span className="font-semibold text-espresso">Awaiting SARVAM_API_KEY in server .env:</span>{' '}
        Recording, audio upload, manual transcript/story editing, Family Vault organization, and Call Companion notes work now. Live Saaras transcription, Sarvam 105B generation, and Content Studio / Bulbul speech synthesis will return an explicit setup notice until your Indus API key is placed in{' '}
        <code className="rounded border border-warmborder bg-antique/65 px-1.5 py-0.5 text-xs">.env</code>.
      </div>
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-burgundy/40 bg-burgundy-soft px-4 py-3 font-sans text-sm text-burgundy-dark shadow-soft"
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
