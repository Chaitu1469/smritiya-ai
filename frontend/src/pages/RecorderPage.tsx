import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileAudio, Loader2, Mic, Square, Upload, Sparkles } from 'lucide-react'
import { analyzeMemory, createMemory, transcribeMemory } from '../lib/api'
import {
  formatBytes,
  formatDuration,
  startWavRecorder,
  type ActiveRecorder,
} from '../lib/audioRecorder'
import { STT_LANGUAGE_OPTIONS } from '../lib/languages'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'

export function RecorderPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'upload' ? 'upload' : 'record'

  const [modeTab, setModeTab] = useState<'record' | 'upload'>(initialTab)
  const [isRecording, setIsRecording] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [liveLevels, setLiveLevels] = useState<number[]>(Array(24).fill(0.12))
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [measuredDuration, setMeasuredDuration] = useState<number | null>(null)

  const [title, setTitle] = useState('')
  const [familyMemberName, setFamilyMemberName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [spokenLanguage, setSpokenLanguage] = useState('te-IN')
  const [recordingConsent, setRecordingConsent] = useState(false)
  const [runAiAfterSave, setRunAiAfterSave] = useState(true)

  const [submitting, setSubmitting] = useState(false)
  const [stageMessage, setStageMessage] = useState('')
  const [error, setError] = useState('')

  const recorderRef = useRef<ActiveRecorder | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setModeTab(searchParams.get('tab') === 'upload' ? 'upload' : 'record')
  }, [searchParams])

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
        setLiveLevels((prev) => [...prev.slice(1), Math.max(0.1, level)])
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
              notice: aiErr instanceof Error ? aiErr.message : 'AI processing failed; original audio is saved.',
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
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="exhibition-panel p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="font-sans text-xs font-medium uppercase tracking-[0.2em] text-gold">
              ✦ Quiet Family Room Studio ✦
            </p>
            <h1 className="font-serif text-3xl font-semibold text-paper sm:text-4xl">
              Preserve a Family Memory
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-antique/90">
              Sit together in a quiet room or upload a shared voice clip. Original recordings remain untouched alongside their transcripts.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-gold/40 bg-espresso p-1 shadow-soft">
            <button
              type="button"
              onClick={() => setModeTab('record')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-4 py-2 font-sans text-sm font-medium transition ${
                modeTab === 'record'
                  ? 'bg-paper text-ink shadow-soft'
                  : 'text-antique/85 hover:text-paper'
              }`}
            >
              <Mic className="h-4 w-4 text-copper" />
              Microphone Recorder
            </button>
            <button
              type="button"
              onClick={() => setModeTab('upload')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-4 py-2 font-sans text-sm font-medium transition ${
                modeTab === 'upload'
                  ? 'bg-paper text-ink shadow-soft'
                  : 'text-antique/85 hover:text-paper'
              }`}
            >
              <Upload className="h-4 w-4 text-olive" />
              Upload Audio File
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSaveAndProcess} className="memoir-sheet space-y-6 p-6 sm:p-8">
        {modeTab === 'record' ? (
          <div className="rounded-xl border border-gold/40 bg-espresso p-6 text-center text-paper shadow-soft sm:p-8">
            <p className="mb-3 font-sans text-[11px] uppercase tracking-[0.22em] text-gold">
              {isRecording ? '✦ Recording Live Story ✦' : '✦ Ready in the Family Room ✦'}
            </p>

            <div className="mx-auto mb-5 flex h-20 max-w-lg items-center justify-center gap-1.5 rounded-lg border border-gold/30 bg-walnut/85 px-5">
              {liveLevels.map((lv, idx) => (
                <div
                  key={idx}
                  className={`w-2 rounded-full transition-all duration-100 ${
                    isRecording ? 'bg-copper' : 'bg-gold/55'
                  }`}
                  style={{ height: `${Math.round(lv * 100)}%` }}
                />
              ))}
            </div>

            <div className="mb-5 font-sans text-sm font-medium tabular-nums text-antique">
              {isRecording
                ? `Capturing 16 kHz WAV · ${formatDuration(elapsedSeconds)}`
                : 'Press below to begin recording directly in your browser'}
            </div>

            {!isRecording ? (
              <button
                type="button"
                onClick={() => void handleStartRecording()}
                className="btn-primary px-7 py-3 text-base"
              >
                <Mic className="h-5 w-5" />
                {audioFile ? 'Record Again' : 'Start Recording'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStopRecording()}
                className="recording-pulse inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-gold bg-burgundy px-7 py-3 font-sans text-base font-medium text-paper shadow-soft transition hover:bg-burgundy-dark"
              >
                <Square className="h-4 w-4 fill-current" />
                Stop Recording
              </button>
            )}
          </div>
        ) : (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-warmborder bg-antique/45 p-9 text-center transition hover:border-copper hover:bg-antique/70">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-copper/35 bg-paper text-copper-dark shadow-soft">
              <FileAudio className="h-6 w-6" />
            </div>
            <div>
              <p className="font-serif text-xl font-semibold text-ink">
                Choose an audio file from your device
              </p>
              <p className="mt-1 font-sans text-xs text-sepia">
                Supports WAV, MP3, WebM, OGG, M4A, FLAC, OPUS · Max 25 MB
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
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-xs text-sepia">
              <span className="inline-flex items-center gap-1.5 font-medium text-olive-dark">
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Memory Title (Optional — Sarvam 105B can generate one)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Thatha's Monsoon Train Journey"
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Family Member
            </label>
            <input
              type="text"
              value={familyMemberName}
              onChange={(e) => setFamilyMemberName(e.target.value)}
              placeholder="e.g., Thatha, Amma, Nani"
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Relationship
            </label>
            <input
              type="text"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="e.g., Grandfather, Mother"
              className="input-field"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Spoken Language
            </label>
            <select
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
        </div>

        <div className="antique-folio space-y-3 p-4 font-sans text-sm">
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={recordingConsent}
              onChange={(e) => setRecordingConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-warmborder text-olive focus:ring-olive"
            />
            <span>
              I confirm I have permission from the speaker to record, save, and transcribe this family story privately.
            </span>
          </label>

          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={runAiAfterSave}
              onChange={(e) => setRunAiAfterSave(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-warmborder text-copper focus:ring-copper"
            />
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-copper" />
              Immediately transcribe with <strong>Saaras</strong> &amp; organize story with <strong>Sarvam 105B</strong>
            </span>
          </label>
        </div>

        <ErrorAlert message={error} />

        {submitting && stageMessage && (
          <div className="flex items-center gap-2.5 rounded-xl border border-gold/45 bg-antique/70 px-4 py-3 font-sans text-sm font-medium text-ink">
            <Loader2 className="h-4 w-4 animate-spin text-copper" />
            <span>{stageMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="submit" disabled={submitting || isRecording} className="btn-primary">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitting ? 'Saving Memory...' : 'Save Memory & Continue'}
          </button>
        </div>
      </form>
    </div>
  )
}
