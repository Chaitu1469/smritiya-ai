import { useState } from 'react'
import { ShieldCheck, X } from 'lucide-react'

interface ConsentModalProps {
  open: boolean
  speakerName: string
  onClose: () => void
  onConfirm: (details: { speakerName: string; rightsConfirmed: boolean }) => void
}

export function ConsentModal({ open, speakerName, onClose, onConfirm }: ConsentModalProps) {
  const [name, setName] = useState(speakerName)
  const [hasPermission, setHasPermission] = useState(false)
  const [understandsAiLabel, setUnderstandsAiLabel] = useState(false)

  if (!open) return null

  const canConfirm = name.trim().length > 0 && hasPermission && understandsAiLabel

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-modal-title"
    >
      <div className="memoir-sheet page-enter w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-gold/35 bg-walnut px-6 py-4 text-paper">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/50 bg-espresso text-gold">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="consent-modal-title" className="font-serif text-xl font-semibold text-paper">
                Voice Cloning Consent &amp; Rights
              </h2>
              <p className="font-sans text-xs text-antique/85">
                Required before creating or synthesizing any voice clone.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-antique hover:bg-espresso hover:text-paper"
            aria-label="Close consent dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6 font-sans text-sm text-ink">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-sepia">
              Speaker Giving Permission
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Thatha (Rao Garu)"
              className="input-field"
            />
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-warmborder bg-antique/45 p-3.5">
            <input
              type="checkbox"
              checked={hasPermission}
              onChange={(e) => setHasPermission(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-warmborder text-olive focus:ring-olive"
            />
            <span>
              I confirm that <strong>{name.trim() || 'the speaker'}</strong> gave explicit consent to record, process, and clone their voice solely for private family storytelling, and I hold rights to use this audio.
            </span>
          </label>

          <label className="flex items-start gap-3 rounded-lg border border-warmborder bg-antique/45 p-3.5">
            <input
              type="checkbox"
              checked={understandsAiLabel}
              onChange={(e) => setUnderstandsAiLabel(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-warmborder text-olive focus:ring-olive"
            />
            <span>
              I understand generated speech will always be clearly labeled as <strong>AI-Generated Audio</strong>, kept separate from original recordings, and can be revoked anytime.
            </span>
          </label>

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-outline">
              Cancel
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => onConfirm({ speakerName: name.trim(), rightsConfirmed: true })}
              className="btn-secondary"
            >
              Confirm Voice Consent
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
