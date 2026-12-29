import { useEffect, useState } from 'react'
import { CheckCircle2, FileText, Loader2, Trash2, Upload } from 'lucide-react'
import {
  approveArchiveDocument,
  deleteArchiveDocument,
  fetchArchiveDocuments,
  fetchCompanions,
  uploadExtractDocument,
} from '../lib/api'
import { getLanguageDir, getLanguageLabel } from '../lib/languages'
import type { ArchiveDocument, Companion } from '../types'
import { LanguagePicker } from '../components/LanguagePicker'
import { PageHeader } from '../components/PageHeader'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EmptyState } from '../components/EmptyState'

export function DocumentsPage() {
  const [docs, setDocs] = useState<ArchiveDocument[]>([])
  const [companions, setCompanions] = useState<Companion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [lang, setLang] = useState('en-IN')
  const [companionId, setCompanionId] = useState('')
  const [consent, setConsent] = useState(false)
  const [uploading, setUploading] = useState(false)

  const [edits, setEdits] = useState<Record<string, string>>({})
  const [approveTarget, setApproveTarget] = useState<Record<string, string>>({})
  const [approvingId, setApprovingId] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [dList, cList] = await Promise.all([
        fetchArchiveDocuments(),
        fetchCompanions(false),
      ])
      setDocs(dList)
      setCompanions(cList)
      const editInit: Record<string, string> = {}
      const targetInit: Record<string, string> = {}
      dList.forEach((d) => {
        editInit[d.id] = d.extracted_text
        targetInit[d.id] = d.companion_id || cList[0]?.id || ''
      })
      setEdits(editInit)
      setApproveTarget(targetInit)
      if (!companionId && cList[0]) setCompanionId(cList[0].id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load archive documents.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) {
      setError('Select a PDF, PNG, JPEG, or ZIP of family letters first.')
      return
    }
    if (!consent) {
      setError('Confirm you have permission to store and extract text from this document.')
      return
    }
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('title', title.trim())
      fd.append('language_code', lang)
      fd.append('companion_id', companionId)
      fd.append('consent_confirmed', 'true')
      fd.append('run_ocr', 'true')
      const created = await uploadExtractDocument(fd)
      setDocs((prev) => [created, ...prev])
      setEdits((prev) => ({ ...prev, [created.id]: created.extracted_text }))
      setApproveTarget((prev) => ({
        ...prev,
        [created.id]: created.companion_id || companions[0]?.id || '',
      }))
      setFile(null)
      setTitle('')
      setConsent(false)
      setNotice(
        created.extraction_status === 'completed'
          ? 'Sarvam Vision extracted text below. Review carefully before adding it to verified memory.'
          : created.extraction_error || 'Document saved locally.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleApprove = async (doc: ArchiveDocument) => {
    const targetComp = approveTarget[doc.id] || doc.companion_id || companions[0]?.id
    if (!targetComp) {
      setError('Create a family companion profile first before approving OCR text into memory.')
      return
    }
    const text = (edits[doc.id] ?? doc.extracted_text).trim()
    if (!text) {
      setError('Reviewed text cannot be empty.')
      return
    }
    setApprovingId(doc.id)
    setError('')
    setNotice('')
    try {
      const updated = await approveArchiveDocument(doc.id, {
        companion_id: targetComp,
        title: doc.title,
        reviewed_text: text,
      })
      setDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
      setNotice('Reviewed document text added to the selected companion profile.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.')
    } finally {
      setApprovingId('')
    }
  }

  const handleDelete = async (docId: string) => {
    try {
      await deleteArchiveDocument(docId)
      setDocs((prev) => prev.filter((d) => d.id !== docId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete document.')
    }
  }

  return (
    <div className="pb-20">
      <section className="band-sage border-b border-[#E4E5DC] pb-10 pt-10 sm:pt-12">
        <div className="archive-wide">
          <PageHeader
            eyebrow="Family archive"
            title="Family documents & letters"
            description="Save scanned handwritten letters, recipes, and keepsakes in 23 Indian languages. Review any extracted text carefully before adding it to a family profile."
          />
        </div>
      </section>

      <div className="archive-wide mt-8 space-y-10">

        <ErrorAlert message={error} onRetry={() => void load()} />

        {notice && (
          <div role="status" className="paper-sheet border-[#B7C3A9] p-4 font-sans text-sm text-[#304A39]">
            {notice}
          </div>
        )}

        <form onSubmit={(e) => void handleUpload(e)} className="paper-sheet space-y-4 p-6">
          <h2 className="font-editorial text-2xl text-[#28332B]">Upload a family document</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="doc-title" className="field-label">Document title</label>
              <input
                id="doc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Grandfather's 1978 letter"
                className="input-field"
              />
            </div>

            <LanguagePicker
              id="doc-lang"
              label="Document language (23 languages)"
              value={lang}
              onChange={setLang}
              scope="all23"
              showLimitation={false}
            />

            <div>
              <label htmlFor="doc-companion" className="field-label">Associate with (optional)</label>
              <select
                id="doc-companion"
                value={companionId}
                onChange={(e) => setCompanionId(e.target.value)}
                className="input-field"
              >
                <option value="">General family archive</option>
                {companions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="doc-file" className="field-label">File (PDF, PNG, JPEG, ZIP)</label>
              <input
                id="doc-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.zip"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="input-field py-2 text-xs"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 font-sans text-xs text-[#28332B]">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I confirm authorization to archive this family document and run Sarvam Vision OCR.
              Uncertain OCR output will be reviewed by me before entering verified memory.
            </span>
          </label>

          <button type="submit" disabled={uploading} className="btn-primary">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-4 w-4" aria-hidden="true" />
            )}
            {uploading ? 'Extracting with Sarvam Vision...' : 'Upload & extract text'}
          </button>
        </form>

        {loading ? (
          <div className="skeleton-stone h-40" role="status" aria-label="Loading documents" />
        ) : docs.length === 0 ? (
          <EmptyState
            title="No archived letters or records yet."
            description="Upload a scanned family letter or photograph containing text to preserve both the original file and reviewed transcription."
          />
        ) : (
          <div className="space-y-5">
            {docs.map((doc) => {
              const docDir = getLanguageDir(doc.language_code)
              return (
                <article key={doc.id} className="paper-sheet space-y-4 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E5DC] pb-3">
                    <div className="space-y-1">
                      <h3 className="flex items-center gap-2 font-editorial text-2xl text-[#28332B]">
                        <FileText className="h-4 w-4 text-[#304A39]" aria-hidden="true" />
                        {doc.title}
                      </h3>
                      <p className="font-sans text-xs text-[#747B70]">
                        {doc.original_filename} · {getLanguageLabel(doc.language_code)} · Model: {doc.model_used}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ArchiveLabel tone={doc.review_status === 'approved' ? 'forest' : 'olive'}>
                        {doc.review_status === 'approved' ? 'Reviewed & saved' : 'Awaiting human review'}
                      </ArchiveLabel>
                      <a href={doc.file_url} className="btn-quiet" target="_blank" rel="noreferrer">
                        Original file
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDelete(doc.id)}
                        aria-label={`Delete ${doc.title}`}
                        className="btn-danger-outline"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {doc.extraction_error && (
                    <p className="font-sans text-xs text-[#8E3F35]">
                      OCR note: {doc.extraction_error}
                    </p>
                  )}

                  <div className="space-y-2">
                    <label htmlFor={`ocr-${doc.id}`} className="field-label">
                      Extracted text (review &amp; edit before adding to verified memory)
                    </label>
                    <textarea
                      id={`ocr-${doc.id}`}
                      dir={docDir}
                      rows={5}
                      value={edits[doc.id] ?? doc.extracted_text}
                      onChange={(e) => setEdits((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                      placeholder="Type or edit the verified transcription from the original document..."
                      className="input-field min-h-[120px] leading-relaxed"
                    />
                  </div>

                  {doc.review_status !== 'approved' && companions.length > 0 && (
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="min-w-[220px]">
                        <label htmlFor={`approve-comp-${doc.id}`} className="field-label">
                          Save into companion memory
                        </label>
                        <select
                          id={`approve-comp-${doc.id}`}
                          value={approveTarget[doc.id] || ''}
                          onChange={(e) =>
                            setApproveTarget((prev) => ({ ...prev, [doc.id]: e.target.value }))
                          }
                          className="input-field text-xs"
                        >
                          {companions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={approvingId === doc.id}
                        onClick={() => void handleApprove(doc)}
                        className="btn-primary"
                      >
                        {approvingId === doc.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        )}
                        Approve &amp; save to memory
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
