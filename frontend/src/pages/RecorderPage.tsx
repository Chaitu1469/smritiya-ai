import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, FileAudio, Loader2, Mic, Square, Upload } from 'lucide-react'
import {
  analyzeMemory,
  createMemory,
  dictateTranscribeFile,
  fetchCompanions,
  transcribeMemory,
} from '../lib/api'
import {
  formatBytes,
  formatDuration,
  startWavRecorder,
  type ActiveRecorder,
} from '../lib/audioRecorder'
import { STT_LANGUAGE_OPTIONS } from '../lib/languages'
import type { CapabilitiesStatus, Companion } from '../types'
import { AudioLevelVisualizer } from '../components/AudioLevelVisualizer'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { PageHeader } from '../components/PageHeader'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { UploadProgress } from '../components/UploadProgress'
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
  const [dictating, setDictating] = useState(false)
  const [dictatePreview, setDictatePreview] = useState('')

  const handleDictatePreview = async () => {
    if (!audioFile) {
      setError('Record or upload an audio file before running Dictate preview.')
      return
    }
    setDictating(true)
    setError('')
    setDictatePreview('')
    try {
      const res = await dictateTranscribeFile(
        audioFile,
        audioFile.name || 'recording.wav',
        spokenLanguage === 'unknown' ? 'auto' : spokenLanguage,
      )
      setDictatePreview(res.clean_text || res.raw_transcript)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dictate preview failed.')
    } finally {
      setDictating(false)
    }
  }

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
    setStageMessage('Preserving original audio file...')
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
        setStageMessage('Transcribing story with Sarvam Saaras...')
        try {
          await transcribeMemory(created.id, { language_code: spokenLanguage, mode: 'transcribe' })
          setStageMessage('Organizing memory notes with Sarvam 105B...')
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
    <div className="pb-20">
      <section className="band-peach border-b border-[#E4E5DC] pb-10 pt-10 sm:pt-12">
        <div className="archive-shell">
          <PageHeader
            eyebrow="Preserving stories"
            title="Record or upload a family story"
            description="Record directly in a quiet room or upload an existing voice recording. The original audio stays safely preserved alongside its transcript."
          />
        </div>
      </section>

      <div className="archive-shell mt-8 space-y-8">
        <StatusBanner capabilities={capabilities} />

        <div className="inline-flex rounded-full border border-[#E4E5DC] bg-[#FFFFFF] p-1 shadow-subtle" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={modeTab === 'record'}
            onClick={() => setModeTab('record')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-1.5 font-sans text-sm transition ${
              modeTab === 'record'
                ? 'bg-[#304A39] font-semibold text-[#FFFFFF]'
                : 'text-[#747B70] hover:text-[#28332B]'
            }`}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            Record microphone
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modeTab === 'upload'}
            onClick={() => setModeTab('upload')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-1.5 font-sans text-sm transition ${
              modeTab === 'upload'
                ? 'bg-[#304A39] font-semibold text-[#FFFFFF]'
                : 'text-[#747B70] hover:text-[#28332B]'
            }`}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload audio file
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveAndProcess(e)} className="space-y-6">
          {modeTab === 'record' ? (
            <div className="paper-sheet space-y-5 p-6 text-center sm:p-8">
              <div className="flex justify-center">
                <ArchiveLabel tone={isRecording ? 'terracotta' : 'olive'}>
                  {isRecording ? `Recording · ${formatDuration(elapsedSeconds)}` : 'Quiet microphone standby'}
                </ArchiveLabel>
              </div>

              <AudioLevelVisualizer
                mode={isRecording ? 'listening' : 'idle'}
                level={isRecording ? micLevel : 0}
                label={isRecording ? 'Listening through microphone' : 'Press record when ready to speak'}
              />

              <div className="flex justify-center">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="btn-primary px-6"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    Start recording
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStopRecording()}
                    className="btn-terracotta px-6"
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    Stop recording
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="paper-sheet space-y-4 p-6 text-center sm:p-8">
              <FileAudio className="mx-auto h-7 w-7 text-[#304A39]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-sans text-sm font-medium text-[#28332B]">
                  Choose a voice recording (WAV, MP3, M4A, OGG, WebM — up to 25 MB)
                </p>
                <p className="font-sans text-xs text-[#747B70]">
                  Stored locally alongside optional transcription and story notes.
                </p>
              </div>
              <label className="btn-secondary inline-flex cursor-pointer">
                <Upload className="h-4 w-4" aria-hidden="true" />
                Select audio file
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
                  onChange={handleFileInput}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          {audioFile && previewUrl && (
            <div className="stone-panel space-y-3 p-5">
              <p className="font-sans text-xs font-medium text-[#28332B]">
                Selected file: {audioFile.name} ({formatBytes(audioFile.size)}
                {measuredDuration != null ? ` · ${formatDuration(measuredDuration)}` : ''})
              </p>
              <AudioWaveformPlayer src={previewUrl} title="Original recording preview" />
            </div>
          )}

          <div className="paper-sheet space-y-5 p-6 sm:p-8">
            <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-2xl font-normal text-[#28332B]">
              Story details
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="rec-title" className="field-label">
                  Memory title
                </label>
                <input
                  id="rec-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., How Grandfather met Ammama"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="rec-lang" className="field-label">
                  Spoken language
                </label>
                <select
                  id="rec-lang"
                  value={spokenLanguage}
                  onChange={(e) => setSpokenLanguage(e.target.value)}
                  className="input-field"
                >
                  {STT_LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="rec-person" className="field-label">
                  Attach to family person
                </label>
                <select
                  id="rec-person"
                  value={companionId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setCompanionId(nextId)
                    const match = companions.find((c) => c.id === nextId)
                    if (match && !familyMemberName) setFamilyMemberName(match.name)
                    if (match && !relationship) setRelationship(match.relationship)
                  }}
                  className="input-field"
                >
                  <option value="">Standalone archive item</option>
                  {companions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rec-member" className="field-label">
                  Speaker name
                </label>
                <input
                  id="rec-member"
                  type="text"
                  value={familyMemberName}
                  onChange={(e) => setFamilyMemberName(e.target.value)}
                  placeholder="e.g., Tatayya"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="rec-rel" className="field-label">
                  Relationship
                </label>
                <input
                  id="rec-rel"
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g., Grandfather"
                  className="input-field"
                />
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#E4E5DC] pt-4">
              <label className="flex items-start gap-2.5 font-sans text-sm text-[#28332B]">
                <input
                  type="checkbox"
                  checked={recordingConsent}
                  onChange={(e) => setRecordingConsent(e.target.checked)}
                  className="mt-1"
                />
                <span>
                  I confirm that the speaker or family gave permission to record and preserve this memory.
                </span>
              </label>
              <label className="flex items-start gap-2.5 font-sans text-sm text-[#747B70]">
                <input
                  type="checkbox"
                  checked={runAiAfterSave}
                  onChange={(e) => setRunAiAfterSave(e.target.checked)}
                  className="mt-1"
                />
                <span>
                  Transcribe with Sarvam Saaras and organize story chapters &amp; call questions automatically.
                </span>
              </label>
            </div>
          </div>

          <ErrorAlert message={error} />

          {uploadProgress !== null && (
            <UploadProgress percent={uploadProgress} label={stageMessage || 'Preserving recording'} />
          )}

          {stageMessage && uploadProgress === 100 && (
            <div className="stone-panel flex items-center gap-2 p-3.5 font-sans text-xs text-[#28332B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#304A39]" aria-hidden="true" />
              <span>{stageMessage}</span>
            </div>
          )}

          {dictatePreview && (
            <div className="paper-sheet space-y-1.5 border-[#B7C3A9] p-4">
              <p className="font-sans text-xs font-medium text-[#304A39]">
                Dictate polished preview (dictate-v1-2026-11-05)
              </p>
              <p className="font-sans text-sm leading-relaxed text-[#28332B]">{dictatePreview}</p>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5">
            {audioFile && (
              <button
                type="button"
                disabled={dictating || submitting}
                onClick={() => void handleDictatePreview()}
                className="btn-secondary"
              >
                {dictating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {dictating ? 'Running Dictate...' : 'Preview with Dictate'}
              </button>
            )}
            <button type="submit" disabled={submitting} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Preserving...' : 'Save memory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
