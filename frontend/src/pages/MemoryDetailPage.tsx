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
  Quote,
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
      <div className="memoir-sheet space-y-4 p-8" aria-label="Loading memory">
        <div className="skeleton-warm h-5 w-40 rounded" />
        <div className="skeleton-warm h-10 w-2/3 rounded" />
        <div className="skeleton-warm h-28 w-full rounded" />
      </div>
    )
  }

  if (!memory) {
    return (
      <div className="space-y-4">
        <ErrorAlert message={error || 'Memory not found.'} />
        <Link to="/vault" className="btn-outline">
          <ArrowLeft className="h-4 w-4" />
          Back to Vault
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/vault" className="inline-flex min-h-[40px] items-center gap-1.5 font-sans text-sm font-medium text-sepia hover:text-ink">
          <ArrowLeft className="h-4 w-4" />
          Back to Memory Vault
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to={`/voice-bridge/${memory.id}`} className="btn-secondary">
            <Languages className="h-4 w-4" />
            Multilingual Voice Bridge
          </Link>
          <a
            href={`/api/memories/${memory.id}/export?format=markdown`}
            className="btn-outline"
          >
            <Download className="h-4 w-4" />
            Export
          </a>
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="btn-outline text-burgundy hover:bg-burgundy-soft"
            aria-label="Delete this memory"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <ErrorAlert message={error} />

      {/* Editorial Dark Walnut Memoir Masthead + Original Recording */}
      <section className="exhibition-panel space-y-6 p-6 sm:p-8">
        <div className="space-y-3 border-b border-gold/30 pb-5">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.2em] text-gold">
            ✦ Family Memoir Entry ✦
          </p>
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            className="w-full border-b border-transparent bg-transparent font-serif text-3xl font-semibold text-paper placeholder:text-antique/60 focus:border-gold focus:outline-none sm:text-4xl"
            aria-label="Memory Title"
          />
          <div className="flex flex-wrap items-center gap-3 font-sans text-xs text-antique/85">
            {(memory.family_member_name || memory.relationship) && (
              <span className="rounded-full border border-gold/45 bg-espresso px-3 py-0.5 font-medium text-paper">
                {[memory.family_member_name, memory.relationship].filter(Boolean).join(' · ')}
              </span>
            )}
            <span>Spoken / Detected: {getLanguageLabel(memory.detected_language || memory.spoken_language)}</span>
            <span className="tabular-nums">Duration: {formatDuration(memory.duration_seconds)}</span>
            <span className="tabular-nums">Saved: {new Date(memory.created_at).toLocaleString()}</span>
          </div>
        </div>

        <AudioWaveformPlayer
          src={memory.original_audio_url}
          title={memory.original_filename}
          downloadFilename={memory.original_filename}
        />
      </section>

      {/* Editorial Reading & Transcription Sheets */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="memoir-sheet space-y-4 p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder/80 pb-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-ink">
                1. Saaras Transcript
              </h2>
              <p className="font-sans text-xs text-sepia">
                Status: <strong>{memory.transcription_status}</strong>
                {memory.detected_language ? ` · Detected ${getLanguageLabel(memory.detected_language)}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleTranscribe()}
              disabled={transcribing}
              className="btn-primary px-4 py-2 text-xs"
            >
              {transcribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {transcribing ? 'Transcribing...' : memory.transcript ? 'Re-run Saaras' : 'Transcribe with Saaras'}
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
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
            <p className="rounded-lg border border-burgundy/35 bg-burgundy-soft px-3 py-2 font-sans text-xs text-burgundy-dark">
              {memory.transcription_error}
            </p>
          )}

          <div>
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Editable Transcript
            </label>
            <textarea
              rows={8}
              value={transcriptInput}
              onChange={(e) => setTranscriptInput(e.target.value)}
              placeholder="Run Saaras transcription above—or type/edit the spoken story directly here..."
              className="input-field font-body leading-relaxed"
            />
          </div>

          {memory.transcript && memory.edited_transcript !== memory.transcript && (
            <details className="rounded-lg border border-warmborder bg-antique/50 p-3 font-sans text-xs text-sepia">
              <summary className="cursor-pointer font-semibold text-ink">
                View raw original Saaras transcript
              </summary>
              <p className="mt-2 whitespace-pre-wrap font-body leading-relaxed">{memory.transcript}</p>
            </details>
          )}
        </div>

        <div className="memoir-sheet space-y-4 p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder/80 pb-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-ink">
                2. Sarvam 105B Story Intelligence
              </h2>
              <p className="font-sans text-xs text-sepia">
                Status: <strong>{memory.intelligence_status}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={analyzing || !transcriptInput.trim()}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {analyzing ? 'Analyzing...' : 'Generate Story Intelligence'}
            </button>
          </div>

          {memory.intelligence_error && (
            <p className="rounded-lg border border-burgundy/35 bg-burgundy-soft px-3 py-2 font-sans text-xs text-burgundy-dark">
              {memory.intelligence_error}
            </p>
          )}

          {summaryInput && (
            <blockquote className="flex items-start gap-2.5 rounded-lg border-l-4 border-gold bg-antique/45 px-4 py-3 font-serif text-base italic text-espresso">
              <Quote className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" />
              <span>{summaryInput}</span>
            </blockquote>
          )}

          <div>
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Short Summary (Editable)
            </label>
            <textarea
              rows={3}
              value={summaryInput}
              onChange={(e) => setSummaryInput(e.target.value)}
              placeholder="Concise summary grounded strictly in the recording..."
              className="input-field font-body leading-relaxed"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Detailed Story (Editable)
            </label>
            <textarea
              rows={5}
              value={detailedInput}
              onChange={(e) => setDetailedInput(e.target.value)}
              placeholder="Readable family story preserving spoken details without invented events..."
              className="input-field font-body leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            {savedFlag && (
              <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-olive-dark">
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
      </section>

      {/* Archival Metadata & Truthfulness Separation */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="antique-folio space-y-4 p-6">
          <h3 className="border-b border-warmborder pb-2 font-serif text-xl font-semibold text-ink">
            Extracted Elements
          </h3>
          <div className="space-y-3.5 text-sm">
            <div>
              <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase text-sepia">
                <Users className="h-3.5 w-3.5 text-copper" /> People Mentioned
              </p>
              <p className="text-ink">
                {memory.people.length ? memory.people.join(', ') : 'None extracted yet.'}
              </p>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase text-sepia">
                <MapPin className="h-3.5 w-3.5 text-burgundy" /> Places Mentioned
              </p>
              <p className="text-ink">
                {memory.places.length ? memory.places.join(', ') : 'None extracted yet.'}
              </p>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase text-sepia">
                <Calendar className="h-3.5 w-3.5 text-olive" /> Dates &amp; Events Stated
              </p>
              <p className="text-ink">
                {memory.dates_events.length ? memory.dates_events.join(', ') : 'None explicitly stated.'}
              </p>
            </div>
            {memory.topics.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {memory.topics.map((t) => (
                  <span key={t} className="rounded border border-warmborder bg-paper px-2.5 py-0.5 font-sans text-xs font-medium text-espresso">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="memoir-sheet space-y-4 p-6 lg:col-span-2">
          <h3 className="border-b border-warmborder pb-2 font-serif text-xl font-semibold text-ink">
            Truthfulness Separation: Explicit vs. AI-Inferred vs. Unknown
          </h3>
          <div className="grid gap-4 text-xs sm:grid-cols-3">
            <div className="rounded-lg border border-olive/35 bg-olive-soft/75 p-4">
              <p className="mb-2 font-sans font-semibold uppercase tracking-wide text-olive-dark">
                Explicitly in Recording
              </p>
              {memory.explicit_facts.length ? (
                <ul className="list-disc space-y-1.5 pl-4 text-ink">
                  {memory.explicit_facts.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sepia">Run Story Intelligence to extract verified statements.</p>
              )}
            </div>

            <div className="rounded-lg border border-burgundy/30 bg-burgundy-soft/70 p-4">
              <p className="mb-2 font-sans font-semibold uppercase tracking-wide text-burgundy-dark">
                AI Interpretations
              </p>
              {memory.ai_interpretations.length ? (
                <ul className="list-disc space-y-1.5 pl-4 text-ink">
                  {memory.ai_interpretations.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sepia">Clearly labeled thematic observations appear here.</p>
              )}
            </div>

            <div className="rounded-lg border border-warmborder bg-antique/45 p-4">
              <p className="mb-2 font-sans font-semibold uppercase tracking-wide text-sepia">
                Unknown / Unstated
              </p>
              {memory.unknown_details.length ? (
                <ul className="list-disc space-y-1.5 pl-4 text-ink">
                  {memory.unknown_details.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sepia">Missing details (like dates or names) are noted here.</p>
              )}
            </div>
          </div>

          {memory.chapters.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h4 className="font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
                Story Chapters
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {memory.chapters.map((ch, idx) => (
                  <div key={idx} className="rounded-lg border border-warmborder bg-parchment/70 p-3.5">
                    <p className="font-serif text-base font-semibold text-ink">{ch.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-sepia">{ch.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="correspondence-paper space-y-4 p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-2xl font-semibold text-ink">
              Questions for Your Next Family Call
            </h3>
            <p className="text-xs text-sepia">
              Generated directly from this saved memory so you can deepen the conversation.
            </p>
          </div>
          <Link to={`/call-companion?memory=${memory.id}`} className="btn-secondary text-xs">
            <PhoneCall className="h-4 w-4" />
            Open in Call Companion
          </Link>
        </div>

        {prompts.length === 0 ? (
          <p className="text-sm text-sepia">
            Run <strong>Generate Story Intelligence</strong> above or visit the Call Companion to generate personalized call prompts from this memory.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {prompts.map((p) => (
              <li key={p.id} className="rounded-lg border border-warmborder bg-antique/35 p-4 text-sm">
                <p className="font-medium text-ink">{p.question_text}</p>
                {p.source_context && (
                  <p className="mt-1 font-hand text-base text-sepia">Based on: {p.source_context}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
