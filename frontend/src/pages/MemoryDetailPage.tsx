import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Languages,
  Loader2,
  MapPin,
  PhoneCall,
  Save,
  Star,
  Trash2,
  Users,
} from 'lucide-react'
import {
  analyzeMemory,
  deleteMemory,
  fetchCallPrompts,
  fetchMemory,
  transcribeMemory,
  updateMemory,
} from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel, STT_LANGUAGE_OPTIONS } from '../lib/languages'
import type { CallPrompt, Memory } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'

export function MemoryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const initialNotice = (location.state as { notice?: string } | null)?.notice || ''

  const [memory, setMemory] = useState<Memory | null>(null)
  const [prompts, setPrompts] = useState<CallPrompt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(initialNotice)

  const [titleInput, setTitleInput] = useState('')
  const [transcriptInput, setTranscriptInput] = useState('')
  const [summaryInput, setSummaryInput] = useState('')
  const [detailedInput, setDetailedInput] = useState('')
  const [sttLanguage, setSttLanguage] = useState('unknown')
  const [sttMode, setSttMode] = useState('transcribe')
  const [withDiarization, setWithDiarization] = useState(false)

  const [savingEdits, setSavingEdits] = useState(false)
  const [savedFlag, setSavedFlag] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const syncInputs = (m: Memory) => {
    setMemory(m)
    setTitleInput(m.title)
    setTranscriptInput(m.edited_transcript || m.transcript)
    setSummaryInput(m.short_summary)
    setDetailedInput(m.detailed_story)
    setSttLanguage(m.detected_language || m.spoken_language || 'unknown')
  }

  const loadAll = async () => {
    if (!id) return
    setLoading(true)
    try {
      const [m, cp] = await Promise.all([fetchMemory(id), fetchCallPrompts({ memory_id: id })])
      syncInputs(m)
      setPrompts(cp)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load memory.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [id])

  const handleSaveEdits = async () => {
    if (!id) return
    setSavingEdits(true)
    setError('')
    setSavedFlag(false)
    try {
      const updated = await updateMemory(id, {
        title: titleInput.trim() || 'Untitled Family Memory',
        edited_transcript: transcriptInput,
        short_summary: summaryInput,
        detailed_story: detailedInput,
      })
      syncInputs(updated)
      setSavedFlag(true)
      window.setTimeout(() => setSavedFlag(false), 2500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save edits.')
    } finally {
      setSavingEdits(false)
    }
  }

  const handleTranscribe = async () => {
    if (!id) return
    setTranscribing(true)
    setError('')
    try {
      const updated = await transcribeMemory(id, {
        language_code: sttLanguage,
        mode: sttMode,
        with_diarization: withDiarization,
      })
      syncInputs(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saaras transcription failed.')
      const refreshed = await fetchMemory(id).catch(() => null)
      if (refreshed) syncInputs(refreshed)
    } finally {
      setTranscribing(false)
    }
  }

  const handleAnalyze = async () => {
    if (!id) return
    setAnalyzing(true)
    setError('')
    try {
      if (memory && transcriptInput !== (memory.edited_transcript || memory.transcript)) {
        await updateMemory(id, { edited_transcript: transcriptInput })
      }
      const updated = await analyzeMemory(id)
      syncInputs(updated)
      setPrompts(await fetchCallPrompts({ memory_id: id }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sarvam 105B analysis failed.')
      const refreshed = await fetchMemory(id).catch(() => null)
      if (refreshed) syncInputs(refreshed)
    } finally {
      setAnalyzing(false)
    }
  }

  const handleToggleFavorite = async () => {
    if (!memory) return
    setError('')
    try {
      const updated = await updateMemory(memory.id, { is_favorite: !memory.is_favorite })
      syncInputs(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update favorite status.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!memory) return
    setDeleting(true)
    try {
      await deleteMemory(memory.id)
      navigate('/vault')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete memory.')
      setDeleting(false)
      setConfirmDeleteOpen(false)
    }
  }

  if (loading) {
    return (
      <div className="archive-wide py-12">
        <div className="paper-sheet space-y-4 p-8" role="status" aria-label="Loading memory">
          <div className="skeleton-stone h-5 w-40" />
          <div className="skeleton-stone h-10 w-2/3" />
          <div className="skeleton-stone h-28 w-full" />
        </div>
      </div>
    )
  }

  if (!memory) {
    return (
      <div className="archive-wide space-y-4 py-12">
        <h1 className="font-editorial text-3xl text-[#292D28]">Memory not found</h1>
        <ErrorAlert message={error || 'Memory not found.'} />
        <Link to="/vault" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Memories
        </Link>
      </div>
    )
  }

  return (
    <div className="pb-20">
      <section className="border-b border-[#D9D5CA] bg-[#FAF9F5] pb-10 pt-8 sm:pt-10">
        <div className="archive-wide space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/vault"
              className="inline-flex min-h-[38px] items-center gap-1.5 font-sans text-sm text-[#77786E] hover:text-[#292D28]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All memories
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                aria-pressed={memory.is_favorite}
                onClick={() => void handleToggleFavorite()}
                className="btn-secondary text-xs"
              >
                <Star className={`h-3.5 w-3.5 ${memory.is_favorite ? 'fill-current text-[#755F3A]' : ''}`} aria-hidden="true" />
                {memory.is_favorite ? 'Favorited' : 'Favorite'}
              </button>
              <Link to={`/voice-bridge/${memory.id}`} className="btn-primary text-xs">
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                Voice bridge
              </Link>
              <a
                href={`/api/memories/${memory.id}/export?format=markdown`}
                className="btn-secondary text-xs"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export markdown
              </a>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Delete memory"
                className="btn-danger-outline px-3 text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#D9D5CA] pt-5">
            <div className="flex flex-wrap gap-2">
              <ArchiveLabel tone="olive">Preserved Family Story</ArchiveLabel>
              {memory.detected_language && (
                <ArchiveLabel tone="forest">
                  {getLanguageLabel(memory.detected_language)}
                </ArchiveLabel>
              )}
            </div>
            <h1 className="font-editorial text-3xl font-normal text-[#292D28] sm:text-5xl">
              {titleInput.trim() || memory.title}
            </h1>
            <p className="font-sans text-xs text-[#77786E]">
              {[
                memory.family_member_name,
                memory.relationship,
                memory.duration_seconds != null ? formatDuration(memory.duration_seconds) : '',
                new Date(memory.created_at).toLocaleDateString(),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
      </section>

      <div className="archive-wide mt-10 space-y-8">
        <ErrorAlert message={error} />

        <AudioWaveformPlayer
          src={memory.original_audio_url}
          title="Original family recording"
          providerLabel={memory.original_filename}
          downloadFilename={memory.original_filename}
        />

        <div className="grid gap-10 lg:grid-cols-12">
          {/* Transcript & Memoir Editor */}
          <div className="space-y-6 lg:col-span-7">
            <div className="paper-sheet space-y-5 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9D5CA] pb-3">
                <h2 className="font-editorial text-2xl font-normal text-[#292D28]">
                  Story transcript &amp; memoir notes
                </h2>
                <div className="flex items-center gap-2">
                  {savedFlag && (
                    <span className="inline-flex items-center gap-1 font-sans text-xs text-[#35483A]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Saved
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={savingEdits}
                    onClick={() => void handleSaveEdits()}
                    className="btn-secondary text-xs"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingEdits ? 'Saving...' : 'Save edits'}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="mem-edit-title" className="field-label">
                  Title
                </label>
                <input
                  id="mem-edit-title"
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="mem-edit-transcript" className="field-label">
                  Transcript
                </label>
                <textarea
                  id="mem-edit-transcript"
                  rows={8}
                  value={transcriptInput}
                  onChange={(e) => setTranscriptInput(e.target.value)}
                  placeholder="Run Saaras transcription or write the transcript directly..."
                  className="input-field leading-relaxed"
                />
              </div>

              <div>
                <label htmlFor="mem-edit-summary" className="field-label">
                  Short summary (AI-organized)
                </label>
                <textarea
                  id="mem-edit-summary"
                  rows={3}
                  value={summaryInput}
                  onChange={(e) => setSummaryInput(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="mem-edit-detailed" className="field-label">
                  Readable story
                </label>
                <textarea
                  id="mem-edit-detailed"
                  rows={6}
                  value={detailedInput}
                  onChange={(e) => setDetailedInput(e.target.value)}
                  className="input-field leading-relaxed"
                />
              </div>
            </div>

            {memory.chapters.length > 0 && (
              <div className="paper-sheet space-y-4 p-6 sm:p-8">
                <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-2xl font-normal text-[#292D28]">
                  Chapters
                </h2>
                <div className="divide-y divide-[#D9D5CA]">
                  {memory.chapters.map((ch, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0">
                      <h3 className="font-editorial text-lg text-[#292D28]">{ch.title}</h3>
                      <p className="mt-1 font-sans text-sm leading-relaxed text-[#77786E]">{ch.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right rail: Transcription controls, grounded metadata, prompts */}
          <aside className="space-y-6 lg:col-span-5">
            <div className="paper-sheet space-y-4 p-6">
              <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-2xl font-normal text-[#292D28]">
                Process audio &amp; story
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={sttLanguage}
                  onChange={(e) => setSttLanguage(e.target.value)}
                  aria-label="Transcription language"
                  className="input-field text-xs"
                >
                  {STT_LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <select
                  value={sttMode}
                  onChange={(e) => setSttMode(e.target.value)}
                  aria-label="Transcription mode"
                  className="input-field text-xs"
                >
                  <option value="transcribe">Original script (transcribe)</option>
                  <option value="translate">Translate speech to English</option>
                  <option value="verbatim">Verbatim</option>
                  <option value="codemix">Code-mixed Indian speech</option>
                </select>
              </div>

              <label className="flex items-center gap-2 font-sans text-xs text-[#77786E]">
                <input
                  type="checkbox"
                  checked={withDiarization}
                  onChange={(e) => setWithDiarization(e.target.checked)}
                />
                Separate speakers (diarization)
              </label>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={transcribing}
                  onClick={() => void handleTranscribe()}
                  className="btn-secondary w-full text-xs"
                >
                  {transcribing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {transcribing ? 'Transcribing...' : 'Transcribe with Sarvam Saaras'}
                </button>
                <button
                  type="button"
                  disabled={analyzing || !transcriptInput.trim()}
                  onClick={() => void handleAnalyze()}
                  className="btn-primary w-full text-xs"
                >
                  {analyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {analyzing ? 'Extracting story notes...' : 'Extract story & call questions (105B)'}
                </button>
              </div>
            </div>

            {(memory.people.length > 0 || memory.places.length > 0 || memory.dates_events.length > 0) && (
              <div className="paper-sheet space-y-4 p-6">
                <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-xl font-normal text-[#292D28]">
                  Details mentioned
                </h2>
                {memory.people.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#77786E]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" /> People
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {memory.people.map((p) => (
                        <ArchiveLabel key={p} tone="olive">
                          {p}
                        </ArchiveLabel>
                      ))}
                    </div>
                  </div>
                )}
                {memory.places.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#77786E]">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Places
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {memory.places.map((p) => (
                        <ArchiveLabel key={p} tone="forest">
                          {p}
                        </ArchiveLabel>
                      ))}
                    </div>
                  </div>
                )}
                {memory.dates_events.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#77786E]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> Dates &amp; events
                    </p>
                    <ul className="space-y-1 font-sans text-xs text-[#292D28]">
                      {memory.dates_events.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {memory.explicit_facts.length > 0 && (
                  <>
                    <EditorialDivider />
                    <div className="space-y-1.5">
                      <p className="font-sans text-xs font-medium text-[#292D28]">
                        Explicitly stated facts
                      </p>
                      <ul className="list-disc space-y-1 pl-4 font-sans text-xs text-[#77786E]">
                        {memory.explicit_facts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </div>
            )}

            {prompts.length > 0 && (
              <div className="paper-sheet space-y-3 p-6">
                <div className="flex items-center justify-between border-b border-[#D9D5CA] pb-2">
                  <h2 className="font-editorial text-xl font-normal text-[#292D28]">
                    Questions for your next call
                  </h2>
                  <Link
                    to={`/call-companion?memory=${memory.id}`}
                    className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#35483A] hover:underline"
                  >
                    <PhoneCall className="h-3 w-3" aria-hidden="true" />
                    Call notes
                  </Link>
                </div>
                <ul className="space-y-2.5">
                  {prompts.map((p) => (
                    <li key={p.id} className="stone-panel p-3.5 font-sans text-sm leading-relaxed text-[#292D28]">
                      “{p.question_text}”
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${memory.title}"`}
        description="This permanently removes the original recording, transcript, and generated notes from your archive."
        confirmLabel="Delete memory"
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
