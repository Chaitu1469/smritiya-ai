import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = true,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const headingId = useId()
  const descId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      try {
        dialog.showModal()
      } catch {
        dialog.setAttribute('open', 'true')
      }
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby={headingId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onCancel()
      }}
      className="m-auto w-full max-w-md rounded-xl border border-[#D9D5CA] bg-[#FAF9F5] p-6 text-[#292D28] shadow-editorial"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={headingId} className="font-editorial text-2xl font-normal text-[#292D28]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          aria-label="Close confirmation dialog"
          className="rounded-lg p-1.5 text-[#77786E] hover:bg-[#EAE6DC] hover:text-[#292D28]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p id={descId} className="mt-3 font-sans text-sm leading-relaxed text-[#77786E]">
        {description}
      </p>

      <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#D9D5CA] pt-4">
        <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={
            destructive
              ? 'inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#8E3F35] px-4 py-2 font-sans text-sm font-medium text-[#FAF9F5] transition hover:bg-[#733129] disabled:opacity-45'
              : 'btn-primary'
          }
        >
          {busy ? 'Please wait...' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
