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
      className="flex items-start gap-3 rounded-xl border border-[#E3E5DC] bg-[#F2DDD2]/45 px-4 py-3 text-sm leading-relaxed text-[#29342D]"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8D5436]" aria-hidden="true" />
      <p>
        <span className="font-semibold">Voice features are not connected yet.</span>{' '}
        <span className="text-[#72796F]">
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C98C68]/60 bg-[#F2DDD2]/55 px-4 py-3 text-sm text-[#7A3F25]"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A85F3C]" aria-hidden="true" />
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
