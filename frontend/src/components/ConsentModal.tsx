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
      className="surface-elevated page-enter max-h-[90vh] w-full max-w-lg overflow-y-auto border-[#243047] p-0 text-left"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#243047] bg-[#0D1220] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#46D9C6]/40 bg-[#46D9C6]/15 text-[#46D9C6]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 id={titleId} className="font-display text-lg font-semibold text-[#F4F6FC]">
              Voice Cloning Consent &amp; Authorization
            </h1>
            <p className="font-sans text-xs text-[#9AA7BA]">
              Required before creating or synthesizing any voice identity.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#9AA7BA] transition hover:bg-[#182235] hover:text-[#F4F6FC]"
          aria-label="Close consent dialog"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-6 font-sans text-sm text-[#F4F6FC]">
        <div>
          <label
            htmlFor={speakerInputId}
            className="mb-1.5 block font-mono-data text-xs font-medium uppercase tracking-[0.14em] text-[#9AA7BA]"
          >
            Speaker Giving Permission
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

        <label className="flex items-start gap-3 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5 transition hover:border-[#8B7CFF]/60">
          <input
            type="checkbox"
            checked={hasPermission}
            onChange={(e) => setHasPermission(e.target.checked)}
            className="mt-1 h-4 w-4 rounded"
          />
          <span className="leading-relaxed text-[#9AA7BA]">
            I confirm that <strong className="text-[#F4F6FC]">{name.trim() || 'the speaker'}</strong> provided explicit consent or lawful family authorization for private voice cloning, and I hold rights to use this audio.
          </span>
        </label>

        <label className="flex items-start gap-3 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5 transition hover:border-[#8B7CFF]/60">
          <input
            type="checkbox"
            checked={understandsAiLabel}
            onChange={(e) => setUnderstandsAiLabel(e.target.checked)}
            className="mt-1 h-4 w-4 rounded"
          />
          <span className="leading-relaxed text-[#9AA7BA]">
            I understand synthesized speech is always marked as <strong className="text-[#F4F6FC]">AI-Generated Audio</strong>, stored separately from original recordings, and revocable at any time.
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
            className="btn-voice"
          >
            Confirm Voice Consent
          </button>
        </div>
      </div>
    </dialog>
  )
}
