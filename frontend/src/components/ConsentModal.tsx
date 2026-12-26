import { useEffect, useId, useRef, useState } from 'react'
import { ShieldCheck, X } from 'lucide-react'

interface ConsentModalProps {
  open: boolean
  speakerName: string
  onClose: () => void
  onConfirm: (details: { speakerName: string; rightsConfirmed: boolean }) => void
}

export function ConsentModal({ open, speakerName, onClose, onConfirm }: ConsentModalProps) {
  const speakerInputId = useId()
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const pressedOutsideRef = useRef(false)
  const [name, setName] = useState(speakerName)
  const [hasPermission, setHasPermission] = useState(false)
  const [understandsAiLabel, setUnderstandsAiLabel] = useState(false)

  useEffect(() => {
    if (open) {
      setName(speakerName)
      setHasPermission(false)
      setUnderstandsAiLabel(false)
    }
  }, [open, speakerName])

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open) {
      if (typeof dlg.showModal === 'function') {
        if (!dlg.open) dlg.showModal()
      } else {
        dlg.setAttribute('open', '')
      }
    } else if (dlg.open || dlg.hasAttribute('open')) {
      if (typeof dlg.close === 'function') {
        dlg.close()
      } else {
        dlg.removeAttribute('open')
      }
    }
  }, [open])

  if (!open) return null

  const canConfirm = name.trim().length > 0 && hasPermission && understandsAiLabel

  const isOutsideRect = (e: React.PointerEvent<HTMLDialogElement>, el: HTMLDialogElement) => {
    const r = el.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutsideRect(e, e.currentTarget)
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isOutsideRect(e, e.currentTarget)) {
          onClose()
        }
        pressedOutsideRef.current = false
      }}
      className="memoir-sheet page-enter max-h-[90vh] w-full max-w-lg overflow-y-auto border-brass/55 p-0 text-left"
    >
      <div className="flex items-start justify-between gap-3 border-b border-brass/35 bg-midnight px-6 py-4 text-warmwhite">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-sm border border-brass/55 bg-walnut text-brass">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id={titleId} className="font-serif text-xl font-semibold text-warmwhite">
              Voice Cloning Consent &amp; Rights
            </h1>
            <p className="font-sans text-xs text-ivory/85">
              Required before creating or synthesizing any voice clone.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-sm text-ivory/85 transition hover:bg-walnut hover:text-warmwhite"
          aria-label="Close consent dialog"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-6 font-sans text-sm text-ink">
        <div>
          <label
            htmlFor={speakerInputId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
          >
            Speaker Giving Permission
          </label>
          <input
            id={speakerInputId}
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Thatha (Rao Garu)"
            className="input-field"
          />
        </div>

        <label className="flex items-start gap-3 rounded-sm border border-warmborder bg-ivory/75 p-3.5 transition hover:border-brass-dark">
          <input
            type="checkbox"
            checked={hasPermission}
            onChange={(e) => setHasPermission(e.target.checked)}
            className="mt-1 h-4 w-4 rounded-sm border-inputborder text-deepforest"
          />
          <span className="leading-relaxed">
            I confirm that <strong>{name.trim() || 'the speaker'}</strong> gave explicit consent to record, process, and clone their voice solely for private family storytelling, and I hold rights to use this audio.
          </span>
        </label>

        <label className="flex items-start gap-3 rounded-sm border border-warmborder bg-ivory/75 p-3.5 transition hover:border-brass-dark">
          <input
            type="checkbox"
            checked={understandsAiLabel}
            onChange={(e) => setUnderstandsAiLabel(e.target.checked)}
            className="mt-1 h-4 w-4 rounded-sm border-inputborder text-deepforest"
          />
          <span className="leading-relaxed">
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
            className="btn-forest"
          >
            Confirm Voice Consent
          </button>
        </div>
      </div>
    </dialog>
  )
}
