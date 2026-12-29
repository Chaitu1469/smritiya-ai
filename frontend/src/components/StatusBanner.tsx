import { AlertCircle, Info } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface StatusBannerProps {
  capabilities: CapabilitiesStatus | null
}

export function StatusBanner({ capabilities }: StatusBannerProps) {
  if (!capabilities || capabilities.sarvam_api_configured) return null

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-[#D78F77]/45 bg-[#F3DCD0]/55 px-5 py-3.5 text-sm leading-relaxed text-[#28332B]"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9B543C]" aria-hidden="true" />
      <p>
        <span className="font-semibold">Voice features are not connected yet.</span>{' '}
        <span className="text-[#5C4940]">
          You can still create family profiles, upload photos, and save written memories.
        </span>
      </p>
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D78F77]/70 bg-[#F3DCD0]/75 px-5 py-3.5 text-sm text-[#7A3B27]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B543C]" aria-hidden="true" />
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
