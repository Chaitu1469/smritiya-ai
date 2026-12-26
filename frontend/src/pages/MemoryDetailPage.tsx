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
  Sparkles,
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
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'
import { StoryQuote } from '../components/archive/StoryQuote'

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

  const [savingEdits, setSavingEdits] = useState(false)
  const [savedFlag, setSavedFlag] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)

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
      const [m, cp] = await Promise.all([
        fetchMemory(id),
        fetchCallPrompts({ memory_id: id }),
      ])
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

  const handleDelete = async () => {
    if (!memory) return
    if (!window.confirm(`Delete "${memory.title}" and all associated recordings permanently?`)) return
    await deleteMemory(memory.id)
    navigate('/vault')
  }

  if (loading) {
    return (
      <section className="band-ivory py-12">
        <div className="archive-container">
          <h1 className="sr-only">Loading family memory</h1>
          <div className="memoir-sheet space-y-4 p-8" role="status" aria-label="Loading memory">
            <div className="skeleton-warm h-5 w-40 rounded-sm" />
            <div className="skeleton-warm h-10 w-2/3 rounded-sm" />
            <div className="skeleton-warm h-28 w-full rounded-sm" />
          </div>
        </div>
      </section>
    )
  }

  if (!memory) {
    return (
      <section className="band-ivory py-12">
        <div className="archive-container space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-ink">Memory Not Found</h1>
          <ErrorAlert message={error || 'Memory not found.'} />
          <Link to="/vault" className="btn-outline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Vault
          </Link>
        </div>
      </section>
    )
  }

  return (
    <div>
      {/* Band 1: Deep Forest Memoir Monograph Header + Untouched Master Recording */}
      <section className="band-forest archive-grain border-b border-brass/30 pb-10 pt-6 sm:pb-12 sm:pt-8">
        <div className="archive-container relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/vault"
              className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-xs font-medium uppercase tracking-[0.16em] text-brass-soft hover:text-warmwhite"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Memory Vault
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link to={`/voice-bridge/${memory.id}`} className="btn-brass">
                <Languages className="h-4 w-4" aria-hidden="true" />
                Multilingual Voice Bridge
              </Link>
              <a
                href={`/api/memories/${memory.id}/export?format=markdown`}
                className="btn-outline-light"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export
              </a>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-brass/45 bg-burgundy-dark/80 px-3.5 text-warmwhite transition hover:bg-burgundy"
                aria-label="Delete this memory"
                title="Delete this memory"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <ErrorAlert message={error} />

          <div className="space-y-4 border-t border-brass/25 pt-5">
            <ArchiveLabel tone="dark">Family Memoir Monograph · Story Intelligence</ArchiveLabel>

            <h1 className="break-words font-serif text-3xl font-semibold text-warmwhite sm:text-5xl">
              {titleInput.trim() || memory.title}
            </h1>

            <div className="flex flex-wrap items-center gap-3 font-sans text-xs text-ivory/85">
              {(memory.family_member_name || memory.relationship) && (
                <ArchiveLabel tone="brass">
                  {[memory.family_member_name, memory.relationship].filter(Boolean).join(' · ')}
                </ArchiveLabel>
              )}
              <span>
                Spoken / Detected:{' '}
                <strong className="text-warmwhite">
                  {getLanguageLabel(memory.detected_language || memory.spoken_language)}
                </strong>
              </span>
              <span className="tabular-nums">Duration: {formatDuration(memory.duration_seconds)}</span>
              <span className="tabular-nums">Saved: {new Date(memory.created_at).toLocaleString()}</span>
            </div>
          </div>

          <AudioWaveformPlayer
            src={memory.original_audio_url}
            title={memory.original_filename}
            downloadFilename={memory.original_filename}
          />
        </div>
      </section>

      {/* Band 2: Editorial Reading Spread (Transcript vs Sarvam 105B Memoir) */}
      <section className="band-ivory py-12">
        <div className="archive-container grid gap-7 lg:grid-cols-2">
          <div className="memoir-sheet space-y-5 p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warmborder pb-3.5">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-ink">
                  Folio I · Saaras Transcript
                </h2>
                <p className="font-sans text-xs text-ink-muted">
                  Status: <strong className="text-walnut">{memory.transcription_status}</strong>
                  {memory.detected_language
                    ? ` · Detected ${getLanguageLabel(memory.detected_language)}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleTranscribe()}
                disabled={transcribing}
                className="btn-primary px-4 py-2 text-xs"
              >
                {transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {transcribing
                  ? 'Transcribing...'
                  : memory.transcript
                    ? 'Re-run Saaras'
                    : 'Transcribe with Saaras'}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={sttLanguage}
                onChange={(e) => setSttLanguage(e.target.value)}
                className="input-field py-2 text-xs"
                aria-label="Transcription language"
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
                className="input-field py-2 text-xs"
                aria-label="Saaras output mode"
              >
                <option value="transcribe">Transcribe (Native Script)</option>
                <option value="codemix">Code-Mix (Hinglish / Bilingual)</option>
                <option value="translate">Translate to English</option>
                <option value="translit">Transliterate (Latin Script)</option>
                <option value="verbatim">Verbatim</option>
              </select>
            </div>

            {memory.transcription_error && (
              <p className="rounded-sm border border-burgundy/40 bg-burgundy-soft px-3.5 py-2.5 font-sans text-xs text-burgundy-dark">
                {memory.transcription_error}
              </p>
            )}

            <div>
              <label
                htmlFor="detail-transcript"
                className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
              >
                Editable Transcript
              </label>
              <textarea
                id="detail-transcript"
                rows={9}
                value={transcriptInput}
                onChange={(e) => setTranscriptInput(e.target.value)}
                placeholder="Run Saaras transcription above—or type/edit the spoken story directly here..."
                className="input-field font-body leading-relaxed"
              />
            </div>

            {memory.transcript && memory.edited_transcript !== memory.transcript && (
              <details className="rounded-sm border border-warmborder bg-linen/50 p-3.5 font-sans text-xs text-ink-muted">
                <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-ink">
                  View raw original Saaras transcript
                </summary>
                <p className="mt-2 whitespace-pre-wrap font-body leading-relaxed text-ink">
                  {memory.transcript}
                </p>
              </details>
            )}
          </div>

          <div className="memoir-sheet space-y-5 p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warmborder pb-3.5">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-ink">
                  Folio II · Sarvam 105B Memoir
                </h2>
                <p className="font-sans text-xs text-ink-muted">
                  Status: <strong className="text-walnut">{memory.intelligence_status}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={analyzing || !transcriptInput.trim()}
                className="btn-forest px-4 py-2 text-xs"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-brass" />
                )}
                {analyzing ? 'Analyzing...' : 'Generate Story Intelligence'}
              </button>
            </div>

            {memory.intelligence_error && (
              <p className="rounded-sm border border-burgundy/40 bg-burgundy-soft px-3.5 py-2.5 font-sans text-xs text-burgundy-dark">
                {memory.intelligence_error}
              </p>
            )}

            {summaryInput && <StoryQuote quote={summaryInput} />}

            <div>
              <label
                htmlFor="detail-memory-title"
                className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
              >
                Monograph Title (Editable)
              </label>
              <input
                id="detail-memory-title"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Enter story title..."
                className="input-field"
                aria-label="Memory Title"
              />
            </div>

            <div>
              <label
                htmlFor="detail-summary"
                className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
              >
                Short Summary (Editable)
              </label>
              <textarea
                id="detail-summary"
                rows={3}
                value={summaryInput}
                onChange={(e) => setSummaryInput(e.target.value)}
                placeholder="Concise summary grounded strictly in the recording..."
                className="input-field font-body leading-relaxed"
              />
            </div>

            <div>
              <label
                htmlFor="detail-detailed"
                className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
              >
                Detailed Story (Editable)
              </label>
              <textarea
                id="detail-detailed"
                rows={5}
                value={detailedInput}
                onChange={(e) => setDetailedInput(e.target.value)}
                placeholder="Readable family story preserving spoken details without invented events..."
                className="input-field font-body leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-warmborder/80 pt-3">
              {savedFlag && (
                <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-deepforest">
                  <CheckCircle2 className="h-4 w-4" />
                  Saved to vault
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleSaveEdits()}
                disabled={savingEdits}
                className="btn-outline"
              >
                <Save className="h-4 w-4" />
                {savingEdits ? 'Saving...' : 'Save Edits'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Soft Linen Catalog Index & Truthfulness Separation */}
      <section className="band-linen py-12">
        <div className="archive-container space-y-8">
          <EditorialDivider label="Provenance · People, Chapters & Truthfulness" />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="memoir-sheet space-y-4 p-6 lg:col-span-4">
              <h3 className="border-b border-warmborder pb-2 font-serif text-xl font-semibold text-ink">
                Extracted Elements
              </h3>
              <div className="space-y-4 text-sm">
                <div>
                  <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    <Users className="h-3.5 w-3.5 text-terracotta" /> People Mentioned
                  </p>
                  <p className="text-ink">
                    {memory.people.length ? memory.people.join(', ') : 'None extracted yet.'}
                  </p>
                </div>
                <div>
                  <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    <MapPin className="h-3.5 w-3.5 text-burgundy" /> Places Mentioned
                  </p>
                  <p className="text-ink">
                    {memory.places.length ? memory.places.join(', ') : 'None extracted yet.'}
                  </p>
                </div>
                <div>
                  <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    <Calendar className="h-3.5 w-3.5 text-deepforest" /> Dates &amp; Events Stated
                  </p>
                  <p className="text-ink">
                    {memory.dates_events.length
                      ? memory.dates_events.join(', ')
                      : 'None explicitly stated.'}
                  </p>
                </div>
                {memory.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {memory.topics.map((t) => (
                      <ArchiveLabel key={t} tone="brass">
                        {t}
                      </ArchiveLabel>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="memoir-sheet space-y-5 p-6 lg:col-span-8">
              <h3 className="border-b border-warmborder pb-2 font-serif text-xl font-semibold text-ink">
                Truthfulness Separation: Explicit vs. AI-Inferred vs. Unknown
              </h3>
              <div className="grid gap-4 text-xs sm:grid-cols-3">
                <div className="rounded-sm border border-olive/45 bg-olive-soft p-4">
                  <p className="mb-2 font-sans font-semibold uppercase tracking-[0.12em] text-deepforest">
                    Explicitly in Recording
                  </p>
                  {memory.explicit_facts.length ? (
                    <ul className="list-disc space-y-1.5 pl-4 text-ink">
                      {memory.explicit_facts.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-ink-muted">
                      Run Story Intelligence to extract verified statements.
                    </p>
                  )}
                </div>

                <div className="rounded-sm border border-burgundy/35 bg-burgundy-soft p-4">
                  <p className="mb-2 font-sans font-semibold uppercase tracking-[0.12em] text-burgundy-dark">
                    AI Interpretations
                  </p>
                  {memory.ai_interpretations.length ? (
                    <ul className="list-disc space-y-1.5 pl-4 text-ink">
                      {memory.ai_interpretations.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-ink-muted">
                      Clearly labeled thematic observations appear here.
                    </p>
                  )}
                </div>

                <div className="rounded-sm border border-warmborder bg-ivory p-4">
                  <p className="mb-2 font-sans font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Unknown / Unstated
                  </p>
                  {memory.unknown_details.length ? (
                    <ul className="list-disc space-y-1.5 pl-4 text-ink">
                      {memory.unknown_details.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-ink-muted">
                      Missing details (like dates or names) are noted here.
                    </p>
                  )}
                </div>
              </div>

              {memory.chapters.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Story Chapters
                  </h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {memory.chapters.map((ch, idx) => (
                      <div key={idx} className="rounded-sm border border-warmborder bg-ivory/75 p-4">
                        <p className="font-serif text-lg font-semibold text-ink">{ch.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">{ch.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Band 4: Antique Ivory Call Companion Dispatch */}
      <section className="band-ivory py-12">
        <div className="archive-container">
          <div className="correspondence-paper space-y-4 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warmborder pb-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-ink">
                  Questions for Your Next Family Call
                </h2>
                <p className="text-xs text-ink-muted">
                  Generated directly from this saved memory so you can deepen the conversation.
                </p>
              </div>
              <Link to={`/call-companion?memory=${memory.id}`} className="btn-forest text-xs">
                <PhoneCall className="h-4 w-4 text-brass" />
                Open in Call Companion
              </Link>
            </div>

            {prompts.length === 0 ? (
              <p className="text-sm text-ink-muted">
                Run <strong>Generate Story Intelligence</strong> above or visit the Call Companion to generate personalized call prompts from this memory.
              </p>
            ) : (
              <ul className="space-y-3">
                {prompts.map((p) => (
                  <li key={p.id} className="rounded-sm border border-warmborder bg-ivory/70 p-4 text-sm">
                    <p className="font-serif text-lg font-semibold text-ink">{p.question_text}</p>
                    {p.source_context && (
                      <p className="mt-1 font-hand text-base text-walnut">
                        Based on: {p.source_context}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
