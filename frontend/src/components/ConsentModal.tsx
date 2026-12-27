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
      className="paper-sheet page-enter max-h-[90vh] w-full max-w-lg overflow-y-auto p-0 text-left shadow-archive"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#D9D5CA] bg-[#EAE6DC]/65 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#35483A]/25 bg-[#35483A]/10 text-[#35483A]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id={titleId} className="font-editorial text-xl text-[#292D28]">
              Voice cloning permission &amp; rights
            </h1>
            <p className="text-xs text-[#77786E]">
              Required before creating or preserving a voice model.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-md text-[#77786E] transition hover:bg-[#DDDCD4] hover:text-[#292D28]"
          aria-label="Close consent dialog"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-6 text-sm text-[#292D28]">
        <div>
          <label htmlFor={speakerInputId} className="field-label">
            Speaker giving permission
          </label>
          <input
            id={speakerInputId}
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Grandfather (Rao Garu)"
            className="input-field"
          />
        </div>

        <label className="flex items-start gap-3 rounded-md border border-[#D9D5CA] bg-[#F3F0E9]/60 p-3.5 transition hover:border-[#A38B62]">
          <input
            type="checkbox"
            checked={hasPermission}
            onChange={(e) => setHasPermission(e.target.checked)}
            className="mt-1 h-4 w-4 rounded"
          />
          <span className="leading-relaxed text-[#77786E]">
            I confirm that <strong className="text-[#292D28]">{name.trim() || 'the speaker'}</strong> provided explicit consent or lawful family authorization for private voice preservation, and I hold rights to use this recording.
          </span>
        </label>

        <label className="flex items-start gap-3 rounded-md border border-[#D9D5CA] bg-[#F3F0E9]/60 p-3.5 transition hover:border-[#A38B62]">
          <input
            type="checkbox"
            checked={understandsAiLabel}
            onChange={(e) => setUnderstandsAiLabel(e.target.checked)}
            className="mt-1 h-4 w-4 rounded"
          />
          <span className="leading-relaxed text-[#77786E]">
            I understand synthesized speech is always clearly marked as <strong className="text-[#292D28]">AI-generated speech</strong>, stored separately from original recordings, and revocable at any time.
          </span>
        </label>

        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm({ speakerName: name.trim(), rightsConfirmed: true })}
            className="btn-primary"
          >
            Confirm Voice Consent
          </button>
        </div>
      </div>
    </dialog>
  )
}
