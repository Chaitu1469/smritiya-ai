import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface StatusBannerProps {
  capabilities: CapabilitiesStatus | null
  dark?: boolean
}

export function StatusBanner({ capabilities, dark = false }: StatusBannerProps) {
  if (!capabilities) return null

  if (capabilities.sarvam_api_configured) {
    return (
      <div
        className={`flex items-start gap-3 rounded-sm border px-4 py-2.5 font-sans text-xs leading-relaxed ${
          dark
            ? 'border-olive/55 bg-deepforest/85 text-warmwhite'
            : 'border-olive/45 bg-olive-soft text-deepforest'
        }`}
      >
        <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? 'text-olive-soft' : 'text-olive-dark'}`} />
        <div>
          <span className="font-semibold">Sarvam backend key detected.</span>{' '}
          Saaras transcription, Sarvam 105B story intelligence, and voice synthesis endpoints are ready for live testing.
        </div>
      </div>
    )
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-sm border px-4 py-2.5 font-sans text-xs leading-relaxed ${
        dark
          ? 'border-brass/40 bg-walnut/90 text-ivory'
          : 'border-warmborder bg-paper text-ink-muted'
      }`}
    >
      <Info className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? 'text-brass' : 'text-terracotta'}`} />
      <div>
        <span className={`font-semibold ${dark ? 'text-warmwhite' : 'text-walnut'}`}>
          Awaiting SARVAM_API_KEY in server .env:
        </span>{' '}
        Recording, audio upload, manual transcript/story editing, Family Vault organization, and Call Companion notes work now. Live Saaras transcription, Sarvam 105B generation, and Content Studio / Bulbul speech synthesis will return an explicit setup notice until your Indus API key is placed in{' '}
        <code
          className={`rounded-sm border px-1.5 py-0.5 text-[11px] ${
            dark ? 'border-brass/35 bg-midnight text-brass-soft' : 'border-warmborder bg-ivory text-walnut'
          }`}
        >
          .env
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-burgundy/45 bg-burgundy-soft px-4 py-3 font-sans text-sm text-burgundy-dark shadow-soft"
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
