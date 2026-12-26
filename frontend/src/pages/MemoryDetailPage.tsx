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

  const handleDelete = async () => {
    if (!memory) return
    if (!window.confirm(`Delete "${memory.title}" and all associated recordings permanently?`)) return
    await deleteMemory(memory.id)
    navigate('/vault')
  }

  if (loading) {
    return (
      <div className="studio-container py-12">
        <h1 className="sr-only">Loading family memory</h1>
        <div className="surface-card space-y-4 p-8" role="status" aria-label="Loading memory">
          <div className="skeleton-dark h-5 w-40 rounded" />
          <div className="skeleton-dark h-10 w-2/3 rounded" />
          <div className="skeleton-dark h-28 w-full rounded" />
        </div>
      </div>
    )
  }

  if (!memory) {
    return (
      <div className="studio-container space-y-4 py-12">
        <h1 className="font-display text-3xl font-semibold text-[#F4F6FC]">Memory Not Found</h1>
        <ErrorAlert message={error || 'Memory not found.'} />
        <Link to="/vault" className="btn-outline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Vault
        </Link>
      </div>
    )
  }

  const isLongAudio = (memory.duration_seconds || 0) > 29

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-10 pt-6 sm:pb-12 sm:pt-8">
        <div className="studio-container space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/vault"
              className="inline-flex min-h-[42px] items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6] hover:text-[#A5F3E5]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Memory Vault
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link to={`/voice-bridge/${memory.id}`} className="btn-primary">
                <Languages className="h-4 w-4" aria-hidden="true" />
                Multilingual Voice Bridge
              </Link>
              <a
                href={`/api/memories/${memory.id}/export?format=markdown`}
                className="btn-outline"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export
              </a>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="btn-danger px-3.5"
                aria-label="Delete this memory"
                title="Delete this memory"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <ErrorAlert message={error} />

          <div className="space-y-4 border-t border-[#243047] pt-5">
            <div className="flex flex-wrap gap-2">
              <ArchiveLabel tone="accent">Story Intelligence Workspace</ArchiveLabel>
              {isLongAudio && <ArchiveLabel tone="voice">Long Audio (&gt;30s Batch Route)</ArchiveLabel>}
            </div>

            <h1 className="break-words font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              {titleInput.trim() || memory.title}
            </h1>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#9AA7BA]">
              {(memory.family_member_name || memory.relationship) && (
                <ArchiveLabel tone="muted">
                  {[memory.family_member_name, memory.relationship].filter(Boolean).join(' · ')}
                </ArchiveLabel>
              )}
              <span>
                Language:{' '}
                <strong className="text-[#F4F6FC]">
                  {getLanguageLabel(memory.detected_language || memory.spoken_language)}
                </strong>
              </span>
              <span className="font-mono-data">Duration: {formatDuration(memory.duration_seconds)}</span>
              <span className="font-mono-data">Saved: {new Date(memory.created_at).toLocaleString()}</span>
            </div>
          </div>

          <AudioWaveformPlayer
            src={memory.original_audio_url}
            title={memory.original_filename}
            downloadFilename={memory.original_filename}
          />
        </div>
      </section>

      <div className="studio-container mt-8 space-y-10">
        <div className="grid gap-7 lg:grid-cols-2">
          {/* Saaras Transcript Panel */}
          <div className="surface-card space-y-5 p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#243047] pb-3.5">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                  01 · Saaras v4 Transcript
                </h2>
                <p className="font-mono-data text-xs text-[#9AA7BA]">
                  Status: <strong className="text-[#46D9C6]">{memory.transcription_status}</strong>
                  {memory.detected_language ? ` · Detected ${getLanguageLabel(memory.detected_language)}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleTranscribe()}
                disabled={transcribing}
                className="btn-voice px-4 py-2 text-xs"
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

            <label className="flex items-center gap-2 rounded-lg border border-[#243047] bg-[#0D1220] px-3 py-2 text-xs text-[#9AA7BA]">
              <input
                type="checkbox"
                checked={withDiarization}
                onChange={(e) => setWithDiarization(e.target.checked)}
              />
              <span>Enable speaker diarization (routes through Saaras v4 Batch Job with timestamps)</span>
            </label>

            {memory.transcription_error && (
              <p className="rounded-lg border border-[#FF6B75]/40 bg-[#FF6B75]/10 px-3.5 py-2.5 text-xs text-[#FF9BA2]">
                {memory.transcription_error}
              </p>
            )}

            <div>
              <label htmlFor="detail-transcript" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Editable Transcript
              </label>
              <textarea
                id="detail-transcript"
                rows={9}
                value={transcriptInput}
                onChange={(e) => setTranscriptInput(e.target.value)}
                placeholder="Run Saaras transcription above—or enter/edit the spoken transcript here..."
                className="input-field leading-relaxed"
              />
            </div>

            {memory.transcript && memory.edited_transcript !== memory.transcript && (
              <details className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5 text-xs text-[#9AA7BA]">
                <summary className="flex min-h-[38px] cursor-pointer items-center font-semibold text-[#F4F6FC]">
                  View raw original Saaras transcript
                </summary>
                <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#9AA7BA]">
                  {memory.transcript}
                </p>
              </details>
            )}
          </div>

          {/* Sarvam 105B Story Intelligence Panel */}
          <div className="surface-card space-y-5 p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#243047] pb-3.5">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                  02 · Sarvam 105B Intelligence
                </h2>
                <p className="font-mono-data text-xs text-[#9AA7BA]">
                  Status: <strong className="text-[#8B7CFF]">{memory.intelligence_status}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={analyzing || !transcriptInput.trim()}
                className="btn-primary px-4 py-2 text-xs"
              >
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {analyzing ? 'Analyzing...' : 'Generate Story Intelligence'}
              </button>
            </div>

            {memory.intelligence_error && (
              <p className="rounded-lg border border-[#FF6B75]/40 bg-[#FF6B75]/10 px-3.5 py-2.5 text-xs text-[#FF9BA2]">
                {memory.intelligence_error}
              </p>
            )}

            {summaryInput && (
              <blockquote className="rounded-r-xl border-l-2 border-[#46D9C6] bg-[#0D1220] px-4 py-3 text-sm italic leading-relaxed text-[#A5F3E5]">
                &ldquo;{summaryInput}&rdquo;
              </blockquote>
            )}

            <div>
              <label htmlFor="detail-memory-title" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Memory Title (Editable)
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
              <label htmlFor="detail-summary" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Short Summary (Editable)
              </label>
              <textarea
                id="detail-summary"
                rows={3}
                value={summaryInput}
                onChange={(e) => setSummaryInput(e.target.value)}
                placeholder="Concise summary grounded strictly in the recording..."
                className="input-field leading-relaxed"
              />
            </div>

            <div>
              <label htmlFor="detail-detailed" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Detailed Narrative (Editable)
              </label>
              <textarea
                id="detail-detailed"
                rows={5}
                value={detailedInput}
                onChange={(e) => setDetailedInput(e.target.value)}
                placeholder="Detailed readable narrative without invented events..."
                className="input-field leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#243047] pt-3">
              {savedFlag && (
                <span className="inline-flex items-center gap-1 font-mono-data text-xs text-[#4DD4A5]">
                  <CheckCircle2 className="h-4 w-4" />
                  Saved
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

        <EditorialDivider label="Provenance · Extraction & Truthfulness Separation" />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="surface-card space-y-4 p-6 lg:col-span-4">
            <h3 className="border-b border-[#243047] pb-2 font-display text-lg font-semibold text-[#F4F6FC]">
              Extracted Entities
            </h3>
            <div className="space-y-4 text-sm">
              <div>
                <p className="mb-1 flex items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.1em] text-[#9AA7BA]">
                  <Users className="h-3.5 w-3.5 text-[#46D9C6]" /> People
                </p>
                <p className="text-[#F4F6FC]">
                  {memory.people.length ? memory.people.join(', ') : 'None extracted yet.'}
                </p>
              </div>
              <div>
                <p className="mb-1 flex items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.1em] text-[#9AA7BA]">
                  <MapPin className="h-3.5 w-3.5 text-[#8B7CFF]" /> Places
                </p>
                <p className="text-[#F4F6FC]">
                  {memory.places.length ? memory.places.join(', ') : 'None extracted yet.'}
                </p>
              </div>
              <div>
                <p className="mb-1 flex items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.1em] text-[#9AA7BA]">
                  <Calendar className="h-3.5 w-3.5 text-[#4DD4A5]" /> Dates &amp; Events Stated
                </p>
                <p className="text-[#F4F6FC]">
                  {memory.dates_events.length ? memory.dates_events.join(', ') : 'None explicitly stated.'}
                </p>
              </div>
              {memory.topics.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {memory.topics.map((t) => (
                    <ArchiveLabel key={t} tone="accent">
                      {t}
                    </ArchiveLabel>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="surface-card space-y-5 p-6 lg:col-span-8">
            <h3 className="border-b border-[#243047] pb-2 font-display text-lg font-semibold text-[#F4F6FC]">
              Truthfulness Separation: Explicit vs. AI-Inferred vs. Unknown
            </h3>
            <div className="grid gap-4 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-[#4DD4A5]/35 bg-[#4DD4A5]/5 p-4">
                <p className="mb-2 font-mono-data font-semibold uppercase tracking-[0.1em] text-[#4DD4A5]">
                  Explicit in Recording
                </p>
                {memory.explicit_facts.length ? (
                  <ul className="list-disc space-y-1.5 pl-4 text-[#F4F6FC]">
                    {memory.explicit_facts.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[#9AA7BA]">Run Story Intelligence to extract verified statements.</p>
                )}
              </div>

              <div className="rounded-xl border border-[#8B7CFF]/35 bg-[#8B7CFF]/10 p-4">
                <p className="mb-2 font-mono-data font-semibold uppercase tracking-[0.1em] text-[#C4BCFF]">
                  AI Interpretations
                </p>
                {memory.ai_interpretations.length ? (
                  <ul className="list-disc space-y-1.5 pl-4 text-[#F4F6FC]">
                    {memory.ai_interpretations.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[#9AA7BA]">Clearly labeled thematic observations appear here.</p>
                )}
              </div>

              <div className="rounded-xl border border-[#243047] bg-[#0D1220] p-4">
                <p className="mb-2 font-mono-data font-semibold uppercase tracking-[0.1em] text-[#9AA7BA]">
                  Unknown / Unstated
                </p>
                {memory.unknown_details.length ? (
                  <ul className="list-disc space-y-1.5 pl-4 text-[#F4F6FC]">
                    {memory.unknown_details.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[#9AA7BA]">Unstated dates or missing context appear here.</p>
                )}
              </div>
            </div>

            {memory.chapters.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <h4 className="font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Story Chapters
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  {memory.chapters.map((ch, idx) => (
                    <div key={idx} className="rounded-xl border border-[#243047] bg-[#0D1220] p-4">
                      <p className="font-display text-base font-semibold text-[#F4F6FC]">{ch.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#9AA7BA]">{ch.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="surface-card space-y-4 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#243047] pb-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                Questions for Your Next Family Call
              </h2>
              <p className="text-xs text-[#9AA7BA]">
                Generated strictly from this recording to deepen your next conversation.
              </p>
            </div>
            <Link to={`/call-companion?memory=${memory.id}`} className="btn-voice text-xs">
              <PhoneCall className="h-4 w-4" />
              Open in Call Companion
            </Link>
          </div>

          {prompts.length === 0 ? (
            <p className="text-sm text-[#9AA7BA]">
              Run <strong className="text-[#F4F6FC]">Generate Story Intelligence</strong> above or open Call Companion to generate follow-up questions.
            </p>
          ) : (
            <ul className="space-y-3">
              {prompts.map((p) => (
                <li key={p.id} className="rounded-xl border border-[#243047] bg-[#0D1220] p-4 text-sm">
                  <p className="font-display text-base font-semibold text-[#F4F6FC]">{p.question_text}</p>
                  {p.source_context && (
                    <p className="mt-1 text-xs text-[#9AA7BA]">
                      Based on: {p.source_context}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
