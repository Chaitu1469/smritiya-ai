import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileAudio, Loader2, Mic, Sparkles, Square, Upload } from 'lucide-react'
import { analyzeMemory, createMemory, fetchCompanions, transcribeMemory } from '../lib/api'
import {
  formatBytes,
  formatDuration,
  startWavRecorder,
  type ActiveRecorder,
} from '../lib/audioRecorder'
import { STT_LANGUAGE_OPTIONS } from '../lib/languages'
import type { CapabilitiesStatus, Companion } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { PhotoFrame } from '../components/archive/PhotoFrame'

interface RecorderPageProps {
  capabilities?: CapabilitiesStatus | null
}

export function RecorderPage({ capabilities = null }: RecorderPageProps) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'upload' ? 'upload' : 'record'

  const [modeTab, setModeTab] = useState<'record' | 'upload'>(initialTab)
  const [isRecording, setIsRecording] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [liveLevels, setLiveLevels] = useState<number[]>(Array(28).fill(0.14))
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [measuredDuration, setMeasuredDuration] = useState<number | null>(null)

  const [title, setTitle] = useState('')
  const [familyMemberName, setFamilyMemberName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [spokenLanguage, setSpokenLanguage] = useState('te-IN')
  const [companionId, setCompanionId] = useState(searchParams.get('companion') || '')
  const [companions, setCompanions] = useState<Companion[]>([])
  const [recordingConsent, setRecordingConsent] = useState(false)
  const [runAiAfterSave, setRunAiAfterSave] = useState(true)

  const [submitting, setSubmitting] = useState(false)
  const [stageMessage, setStageMessage] = useState('')
  const [error, setError] = useState('')

  const recorderRef = useRef<ActiveRecorder | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setModeTab(searchParams.get('tab') === 'upload' ? 'upload' : 'record')
    const cid = searchParams.get('companion')
    if (cid) setCompanionId(cid)
  }, [searchParams])

  useEffect(() => {
    fetchCompanions().then(setCompanions).catch(() => setCompanions([]))
  }, [])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      recorderRef.current?.cancel()
    }
  }, [previewUrl])

  const attachSelectedFile = (file: File, durationHint?: number | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setAudioFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setMeasuredDuration(durationHint ?? null)
    setError('')
  }

  const handleStartRecording = async () => {
    setError('')
    try {
      const rec = await startWavRecorder((level) => {
        setLiveLevels((prev) => [...prev.slice(1), Math.max(0.12, level)])
      })
      recorderRef.current = rec
      setIsRecording(true)
      setElapsedSeconds(0)
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1)
      }, 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start microphone recording.')
    }
  }

  const handleStopRecording = async () => {
    if (!recorderRef.current) return
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    const stopped = await recorderRef.current.stop()
    recorderRef.current = null
    setIsRecording(false)
    attachSelectedFile(stopped.file, stopped.durationSeconds)
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0]
    if (!picked) return
    if (picked.size > 25 * 1024 * 1024) {
      setError('File exceeds the 25 MB upload limit.')
      return
    }
    attachSelectedFile(picked, null)
  }

  const handleSaveAndProcess = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!audioFile) {
      setError('Please record or upload a family audio clip first.')
      return
    }
    if (!recordingConsent) {
      setError('Please confirm that the speaker gave permission to record and preserve this memory.')
      return
    }

    setSubmitting(true)
    setStageMessage('Preserving original recording securely...')
    let savedMemoryId = ''
    try {
      const fd = new FormData()
      fd.append('file', audioFile)
      fd.append('title', title.trim() || 'Untitled Family Memory')
      fd.append('family_member_name', familyMemberName.trim())
      fd.append('relationship', relationship.trim())
      fd.append('spoken_language', spokenLanguage)
      if (companionId) fd.append('companion_id', companionId)
      fd.append('recording_consent_confirmed', 'true')

      const created = await createMemory(fd)
      savedMemoryId = created.id

      if (runAiAfterSave) {
        setStageMessage('Transcribing spoken story with Sarvam Saaras...')
        try {
          await transcribeMemory(created.id, { language_code: spokenLanguage, mode: 'transcribe' })
          setStageMessage('Structuring memory and call prompts with Sarvam 105B...')
          await analyzeMemory(created.id)
        } catch (aiErr) {
          navigate(`/memories/${created.id}`, {
            state: {
              notice:
                aiErr instanceof Error
                  ? aiErr.message
                  : 'AI processing failed; original audio is saved.',
            },
          })
          return
        }
      }

      navigate(`/memories/${created.id}`)
    } catch (err) {
      if (savedMemoryId) {
        navigate(`/memories/${savedMemoryId}`)
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save memory.')
      }
    } finally {
      setSubmitting(false)
      setStageMessage('')
    }
  }

  return (
    <div>
      {/* Band 1: Quiet Warm Dark Walnut Listening Parlor Header */}
      <section className="band-walnut archive-grain border-b border-brass/30 pb-10 pt-6 sm:pb-12 sm:pt-8">
        <div className="archive-container relative z-10 space-y-6">
          <StatusBanner capabilities={capabilities} dark />

          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <ArchiveLabel tone="dark">Quiet Family Room Studio · Master Capture</ArchiveLabel>
              <h1 className="font-serif text-4xl font-semibold leading-tight text-warmwhite sm:text-5xl">
                Preserve a Family Memory
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">
                Sit together in an unhurried room or upload an existing voice message from home. Your original audio stays stored untouched alongside transcripts and story notes.
              </p>

              <div
                className="inline-flex rounded-md border border-brass/40 bg-midnight/85 p-1 shadow-soft"
                role="tablist"
                aria-label="Audio input method"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'record'}
                  onClick={() => setModeTab('record')}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-sm px-4 py-2 font-sans text-sm transition-none ${
                    modeTab === 'record'
                      ? 'bg-brass font-semibold text-midnight shadow-soft'
                      : 'font-medium text-ivory/90 hover:text-warmwhite'
                  }`}
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Microphone Recorder
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'upload'}
                  onClick={() => setModeTab('upload')}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-sm px-4 py-2 font-sans text-sm transition-none ${
                    modeTab === 'upload'
                      ? 'bg-brass font-semibold text-midnight shadow-soft'
                      : 'font-medium text-ivory/90 hover:text-warmwhite'
                  }`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload Audio File
                </button>
              </div>
            </div>

            <div className="md:max-w-sm lg:col-span-5 lg:max-w-none">
              <PhotoFrame
                variant="dark"
                src="/assets/heritage-parlor.jpg"
                alt="Warm family parlor table with antique brass ribbon microphone and open memory notebook"
                caption="Quiet parlor listening deck"
                plateLabel="Audio Sanctuary"
                aspectClassName="aspect-[16/10]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Contrasting Warm Ivory Studio Deck & Archival Filing Surface */}
      <section className="band-ivory py-10 sm:py-12">
        <div className="archive-container max-w-4xl">
          <form onSubmit={handleSaveAndProcess} className="space-y-8">
            {modeTab === 'record' ? (
              <div className="band-midnight rounded-md border border-brass/40 p-7 text-center shadow-exhibition sm:p-9">
                <div className="mb-3 flex justify-center">
                  <ArchiveLabel tone={isRecording ? 'terracotta' : 'dark'}>
                    {isRecording ? 'Capturing Live Audio (16 kHz WAV)' : 'Ready When You Are'}
                  </ArchiveLabel>
                </div>

                <div
                  role="img"
                  className="mx-auto my-5 flex h-24 max-w-xl items-center justify-center gap-1.5 rounded-sm border border-brass/30 bg-walnut/90 px-5 shadow-inner"
                  aria-label="Live microphone volume bars"
                >
                  {liveLevels.map((lv, idx) => (
                    <div
                      key={idx}
                      className={`w-2 rounded-full transition-all duration-100 ${
                        isRecording ? 'bg-terracotta' : 'bg-brass/50'
                      }`}
                      style={{ height: `${Math.round(lv * 100)}%` }}
                    />
                  ))}
                </div>

                <p className="mb-6 font-sans text-sm font-medium tabular-nums text-ivory/90">
                  {isRecording
                    ? `Recording duration · ${formatDuration(elapsedSeconds)}`
                    : 'Allow microphone access when prompted, then speak naturally in any supported language.'}
                </p>

                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="btn-brass px-7 py-3 text-base"
                  >
                    <Mic className="h-5 w-5" />
                    {audioFile ? 'Record Again' : 'Start Recording'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStopRecording()}
                    className="recording-pulse inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-md border border-brass bg-burgundy px-8 py-3 font-sans text-base font-medium text-warmwhite shadow-soft transition hover:bg-burgundy-dark"
                  >
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    Stop Recording
                  </button>
                )}
              </div>
            ) : (
              <label className="correspondence-paper flex cursor-pointer flex-col items-center justify-center gap-3.5 border-2 border-dashed border-inputborder p-10 text-center transition focus-within:ring-2 focus-within:ring-terracotta-dark hover:border-terracotta-dark">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-terracotta/35 bg-terracotta-soft text-terracotta-dark shadow-soft">
                  <FileAudio className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="font-serif text-2xl font-semibold text-ink">
                    Choose an audio file from your device
                  </p>
                  <p className="font-sans text-xs text-ink-muted">
                    Supports WAV, MP3, WebM, OGG, M4A, FLAC, OPUS · Maximum 25 MB per story
                  </p>
                </div>
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.webm,.ogg,.m4a,.opus,.flac"
                  onChange={handleFileInput}
                  className="sr-only"
                />
              </label>
            )}

            {audioFile && previewUrl && (
              <div className="memoir-sheet space-y-3 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-deepforest">
                    <CheckCircle2 className="h-4 w-4" />
                    {audioFile.name}
                  </span>
                  <span className="tabular-nums">
                    {formatBytes(audioFile.size)}
                    {measuredDuration ? ` · ${formatDuration(measuredDuration)}` : ''}
                  </span>
                </div>
                <AudioWaveformPlayer src={previewUrl} title="Recorded / Selected Audio Preview" />
              </div>
            )}

            {/* Archival Catalog Entry Sheet */}
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-2xl font-semibold text-ink">
                  Story Details &amp; Provenance
                </h2>
                <p className="mt-0.5 font-sans text-xs text-ink-muted">
                  Label who shared this memory and select the primary spoken language for Saaras.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="rec-title"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Memory Title (Optional — Sarvam 105B can generate one)
                  </label>
                  <input
                    id="rec-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Thatha's Monsoon Train Journey"
                    className="input-field"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rec-member"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Family Member
                  </label>
                  <input
                    id="rec-member"
                    type="text"
                    value={familyMemberName}
                    onChange={(e) => setFamilyMemberName(e.target.value)}
                    placeholder="e.g., Thatha, Amma, Nani"
                    className="input-field"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rec-relationship"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Relationship
                  </label>
                  <input
                    id="rec-relationship"
                    type="text"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="e.g., Grandfather, Mother"
                    className="input-field"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rec-language"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Spoken Language
                  </label>
                  <select
                    id="rec-language"
                    value={spokenLanguage}
                    onChange={(e) => setSpokenLanguage(e.target.value)}
                    className="input-field"
                  >
                    {STT_LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label} ({lang.nativeName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="rec-companion"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Assign to Companion Archive (Optional)
                  </label>
                  <select
                    id="rec-companion"
                    value={companionId}
                    onChange={(e) => {
                      const id = e.target.value
                      setCompanionId(id)
                      const match = companions.find((c) => c.id === id)
                      if (match) {
                        if (!familyMemberName) setFamilyMemberName(match.name)
                        if (!relationship) setRelationship(match.relationship)
                      }
                    }}
                    className="input-field"
                  >
                    <option value="">Standalone Memory Vault Entry</option>
                    {companions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.relationship || 'Family'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3 rounded-sm border border-warmborder bg-linen/55 p-4 font-sans text-sm">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={recordingConsent}
                    onChange={(e) => setRecordingConsent(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded-sm border-warmborder text-deepforest focus:ring-brass"
                  />
                  <span className="leading-relaxed text-ink">
                    I confirm I have permission from the speaker to record, save, and transcribe this family story privately.
                  </span>
                </label>

                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={runAiAfterSave}
                    onChange={(e) => setRunAiAfterSave(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded-sm border-warmborder text-terracotta focus:ring-brass"
                  />
                  <span className="inline-flex flex-wrap items-center gap-1.5 leading-relaxed text-ink">
                    <Sparkles className="h-4 w-4 shrink-0 text-terracotta" />
                    Immediately transcribe with <strong>Saaras</strong> &amp; organize story with{' '}
                    <strong>Sarvam 105B</strong>
                  </span>
                </label>
              </div>

              <ErrorAlert message={error} />

              {submitting && stageMessage && (
                <div className="flex items-center gap-2.5 rounded-sm border border-brass/50 bg-brass-soft px-4 py-3 font-sans text-sm font-medium text-walnut">
                  <Loader2 className="h-4 w-4 animate-spin text-terracotta" />
                  <span>{stageMessage}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-warmborder/80 pt-4">
                <button type="submit" disabled={submitting || isRecording} className="btn-primary px-6">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {submitting ? 'Saving Memory...' : 'Save Memory & Continue'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>
    </div>
  )
}
