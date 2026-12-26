import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileAudio, Loader2, Mic, Radio, Sparkles, Square, Upload } from 'lucide-react'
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
import { VoiceVisualizer } from '../components/VoiceVisualizer'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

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
  const [micLevel, setMicLevel] = useState(0)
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
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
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
    fetchCompanions(true).then(setCompanions).catch(() => setCompanions([]))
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
    setMicLevel(0)
    try {
      const rec = await startWavRecorder((level) => {
        setMicLevel(Math.max(0, Math.min(1, level)))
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
    setMicLevel(0)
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
    setUploadProgress(0)
    setStageMessage('Uploading and preserving original recording securely...')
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

      const created = await createMemory(fd, (pct) => setUploadProgress(pct))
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
      setUploadProgress(null)
      setStageMessage('')
    }
  }

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-7 sm:pb-11 sm:pt-9">
        <div className="studio-container space-y-6">
          <StatusBanner capabilities={capabilities} />

          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <ArchiveLabel tone="voice">Acoustic Capture Studio</ArchiveLabel>
              <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
                Record or Upload a Family Story
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
                Capture clean 16 kHz PCM microphone audio directly in your browser or upload existing voice notes. Original recordings stay untouched inside local vault storage.
              </p>

              <div
                className="inline-flex rounded-xl border border-[#243047] bg-[#0D1220] p-1"
                role="tablist"
                aria-label="Audio input method"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'record'}
                  onClick={() => setModeTab('record')}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 font-sans text-xs font-semibold transition ${
                    modeTab === 'record'
                      ? 'bg-[#46D9C6] text-[#080B12]'
                      : 'text-[#9AA7BA] hover:text-[#F4F6FC]'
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
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 font-sans text-xs font-semibold transition ${
                    modeTab === 'upload'
                      ? 'bg-[#46D9C6] text-[#080B12]'
                      : 'text-[#9AA7BA] hover:text-[#F4F6FC]'
                  }`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload Audio File
                </button>
              </div>
            </div>

            <div className="surface-card space-y-3 p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#243047] pb-2.5">
                <span className="inline-flex items-center gap-2 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6]">
                  <Radio className="h-4 w-4" aria-hidden="true" />
                  Pipeline Specs
                </span>
                <ArchiveLabel tone={isRecording ? 'danger' : 'muted'}>
                  {isRecording ? 'Recording Active' : 'Standby'}
                </ArchiveLabel>
              </div>
              <dl className="grid grid-cols-2 gap-2.5 font-mono-data text-xs">
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                  <dt className="text-[#64748B]">Capture</dt>
                  <dd className="mt-0.5 text-[#F4F6FC]">16 kHz Mono WAV</dd>
                </div>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                  <dt className="text-[#64748B]">Max Upload</dt>
                  <dd className="mt-0.5 text-[#F4F6FC]">25 MB / File</dd>
                </div>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                  <dt className="text-[#64748B]">&lt; 30s Speech</dt>
                  <dd className="mt-0.5 text-[#46D9C6]">Saaras REST</dd>
                </div>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                  <dt className="text-[#64748B]">&gt; 30s Speech</dt>
                  <dd className="mt-0.5 text-[#8B7CFF]">Saaras Batch Job</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 max-w-4xl">
        <form onSubmit={handleSaveAndProcess} className="space-y-8">
          {modeTab === 'record' ? (
            <div className="surface-elevated space-y-5 p-6 text-center sm:p-8">
              <div className="flex justify-center">
                <ArchiveLabel tone={isRecording ? 'danger' : 'muted'}>
                  {isRecording ? `Live Capture · ${formatDuration(elapsedSeconds)}` : 'Idle · Ready to Capture'}
                </ArchiveLabel>
              </div>

              <div className="rounded-xl border border-[#243047] bg-[#080B12] py-3">
                <VoiceVisualizer
                  mode={isRecording ? 'listening' : 'idle'}
                  level={isRecording ? micLevel : 0}
                  label="Live microphone capture meter"
                />
              </div>

              {!isRecording ? (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  className="btn-voice px-7 py-3 text-sm"
                >
                  <Mic className="h-5 w-5" />
                  {audioFile ? 'Record Again' : 'Start Recording'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStopRecording()}
                  className="recording-pulse btn-danger px-8 py-3 text-sm font-semibold"
                >
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  Stop Recording
                </button>
              )}
            </div>
          ) : (
            <label className="surface-card flex cursor-pointer flex-col items-center justify-center gap-3.5 border-2 border-dashed border-[#243047] p-10 text-center transition hover:border-[#46D9C6]">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#46D9C6]/35 bg-[#46D9C6]/10 text-[#46D9C6]">
                <FileAudio className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-xl font-semibold text-[#F4F6FC]">
                  Choose an audio file from your device
                </p>
                <p className="font-mono-data text-xs text-[#9AA7BA]">
                  Supports WAV, MP3, WebM, OGG, M4A, FLAC, OPUS · Maximum 25 MB per recording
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
            <div className="surface-card space-y-3 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-xs text-[#9AA7BA]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#4DD4A5]">
                  <CheckCircle2 className="h-4 w-4" />
                  {audioFile.name}
                </span>
                <span>
                  {formatBytes(audioFile.size)}
                  {measuredDuration ? ` · ${formatDuration(measuredDuration)}` : ''}
                </span>
              </div>
              <AudioWaveformPlayer src={previewUrl} title="Recorded / Selected Audio Preview" />
            </div>
          )}

          <div className="surface-card space-y-6 p-6 sm:p-8">
            <div className="border-b border-[#243047] pb-3">
              <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                Story Metadata &amp; Ingestion Settings
              </h2>
              <p className="mt-0.5 text-xs text-[#9AA7BA]">
                Identify who spoke and choose the spoken language for Saaras v4 transcription.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="rec-title" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Memory Title (Optional — Sarvam 105B can title it)
                </label>
                <input
                  id="rec-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Monsoon Evening Railway Memory"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="rec-member" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Speaker Name
                </label>
                <input
                  id="rec-member"
                  type="text"
                  value={familyMemberName}
                  onChange={(e) => setFamilyMemberName(e.target.value)}
                  placeholder="e.g., Thatha, Amma"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="rec-relationship" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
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
                <label htmlFor="rec-language" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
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
                <label htmlFor="rec-companion" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Link to Companion Profile (Optional)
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

            <div className="space-y-3 rounded-xl border border-[#243047] bg-[#0D1220] p-4 text-sm text-[#9AA7BA]">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={recordingConsent}
                  onChange={(e) => setRecordingConsent(e.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span className="leading-relaxed">
                  I confirm I have permission from the speaker to record, store, and transcribe this story privately.
                </span>
              </label>

              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={runAiAfterSave}
                  onChange={(e) => setRunAiAfterSave(e.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span className="inline-flex flex-wrap items-center gap-1.5 leading-relaxed">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#8B7CFF]" />
                  Immediately transcribe with <strong className="text-[#F4F6FC]">Saaras v4</strong> &amp; structure story with{' '}
                  <strong className="text-[#F4F6FC]">Sarvam 105B</strong>
                </span>
              </label>
            </div>

            <ErrorAlert message={error} />

            {submitting && (
              <div className="space-y-2 rounded-xl border border-[#8B7CFF]/40 bg-[#0D1220] p-4 text-xs">
                <div className="flex items-center justify-between text-[#C4BCFF]">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Loader2 className="h-4 w-4 animate-spin text-[#46D9C6]" />
                    {stageMessage || 'Saving recording...'}
                  </span>
                  {uploadProgress !== null && (
                    <span className="font-mono-data text-[#46D9C6]">{uploadProgress}%</span>
                  )}
                </div>
                {uploadProgress !== null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#243047]">
                    <div
                      className="h-full bg-[#46D9C6] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end border-t border-[#243047] pt-4">
              <button type="submit" disabled={submitting || isRecording} className="btn-primary px-6">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitting ? 'Processing Memory...' : 'Save Memory & Continue'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
