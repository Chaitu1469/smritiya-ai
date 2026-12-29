import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileAudio,
  ImagePlus,
  Loader2,
  Mic,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react'
import {
  attachOptionalVoiceSample,
  createCompanion,
  fetchStandardVoices,
  previewStandardVoice,
} from '../lib/api'
import {
  formatBytes,
  formatDuration,
  startWavRecorder,
  type ActiveRecorder,
} from '../lib/audioRecorder'
import { playWavThroughAudioContext } from '../lib/realtimeAudio'
import { ALL_23_LANGUAGES, getLanguageLabel, getLanguageOption } from '../lib/languages'
import type { StandardVoiceOption } from '../types'
import { AudioLevelVisualizer } from '../components/AudioLevelVisualizer'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { PageHeader } from '../components/PageHeader'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

const RELATIONSHIP_OPTIONS = [
  'Grandfather',
  'Grandmother',
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Uncle',
  'Aunt',
  'Friend',
  'Other',
]

const WIZARD_STEPS = [
  'Details & photo',
  'Optional voice',
  'Voice preference',
  'Preview voice',
  'Save & finish',
]

const VOICE_PREFERENCE_OPTIONS: Array<{
  value: 'feminine' | 'masculine' | 'choose'
  title: string
  hint: string
}> = [
  {
    value: 'feminine',
    title: 'Feminine-sounding voice',
    hint: 'Choose a warm feminine standard voice when a personal clone is not used.',
  },
  {
    value: 'masculine',
    title: 'Masculine-sounding voice',
    hint: 'Choose a warm masculine standard voice when a personal clone is not used.',
  },
  {
    value: 'choose',
    title: 'Let me choose',
    hint: 'Pick any compatible standard voice yourself on the next step.',
  },
]

const NEUTRAL_CONSENT_COPY =
  "I confirm that I have the necessary permission or authorization to create this private AI voice profile. I understand that generated speech is AI-generated and is not the person's original recording."

interface LocalCheck {
  durationSec: number
  speechSec: number
  rms: number
  status: 'ready' | 'short' | 'silent' | 'warning'
  message: string
}

export function CreateCompanionPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')

  // Step 1 — Name, relationship, optional photo
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('Friend')
  const [birthYear, setBirthYear] = useState('')
  const [biography, setBiography] = useState('')
  const [isDeceased, setIsDeceased] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')

  // Step 2 — Optional voice sample
  const [sampleFile, setSampleFile] = useState<File | null>(null)
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('')
  const [localCheck, setLocalCheck] = useState<LocalCheck | null>(null)
  const [checkingAudio, setCheckingAudio] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [micLevel, setMicLevel] = useState(0)
  const [consentChecked, setConsentChecked] = useState(false)
  const [authorizerName, setAuthorizerName] = useState('')
  const recorderRef = useRef<ActiveRecorder | null>(null)
  const timerRef = useRef<number | null>(null)

  // Step 3 — Voice preference & language (never inferred from name/photo/relationship)
  const [voicePreference, setVoicePreference] = useState<'feminine' | 'masculine' | 'choose'>('choose')
  const [preferredLanguage, setPreferredLanguage] = useState('en-IN')

  // Step 4 — Verified standard voice options & live preview
  const [stdVoices, setStdVoices] = useState<StandardVoiceOption[]>([])
  const [stdNote, setStdNote] = useState('')
  const [stdNativeSupported, setStdNativeSupported] = useState(true)
  const [selectedStdVoiceId, setSelectedStdVoiceId] = useState('')
  const [loadingVoices, setLoadingVoices] = useState(false)
  const [previewingId, setPreviewingId] = useState('')
  const [previewNotice, setPreviewNotice] = useState('')

  // Step 5 — Save
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
      if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl)
      if (timerRef.current) window.clearInterval(timerRef.current)
      recorderRef.current?.cancel()
    }
  }, [photoPreviewUrl, samplePreviewUrl])

  useEffect(() => {
    const controller = new AbortController()
    setLoadingVoices(true)
    fetchStandardVoices(preferredLanguage, voicePreference, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return
        setStdVoices(res.voices || [])
        setStdNote(res.note || '')
        setStdNativeSupported(res.native_supported)
        setSelectedStdVoiceId((prev) => {
          if (prev && res.voices.some((v) => v.voice_id === prev && v.matches_preference !== false)) {
            return prev
          }
          const matched = res.voices.find((v) => v.matches_preference) || res.voices[0]
          return matched?.voice_id || ''
        })
      })
      .catch(() => {
        if (!controller.signal.aborted) setStdVoices([])
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingVoices(false)
      })
    return () => controller.abort()
  }, [preferredLanguage, voicePreference])

  const handlePhotoPick = (file: File | null) => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(file)
    setPhotoPreviewUrl(file ? URL.createObjectURL(file) : '')
  }

  // Genuine frame-level speech duration estimate in browser (never alters audio!)
  const inspectAudio = async (file: File) => {
    setCheckingAudio(true)
    setLocalCheck(null)
    try {
      if (file.size === 0) {
        setLocalCheck({
          durationSec: 0,
          speechSec: 0,
          rms: 0,
          status: 'silent',
          message: 'This file is empty. You can record again or continue with a standard voice.',
        })
        return
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) {
        setLocalCheck({
          durationSec: 0,
          speechSec: 0,
          rms: 0,
          status: 'warning',
          message: 'Audio selected. Speech duration will be checked when saving.',
        })
        return
      }
      const ctx = new AudioCtx()
      try {
        const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
        const data = decoded.getChannelData(0)
        const sr = decoded.sampleRate
        const dur = decoded.duration
        const frameLen = Math.max(1, Math.floor(sr * 0.02))
        const frameRms: number[] = []
        let sumSqAll = 0
        for (let start = 0; start < data.length; start += frameLen) {
          const end = Math.min(data.length, start + frameLen)
          let sq = 0
          for (let i = start; i < end; i++) sq += data[i] * data[i]
          sumSqAll += sq
          frameRms.push(Math.sqrt(sq / Math.max(1, end - start)))
        }
        const rms = Math.sqrt(sumSqAll / Math.max(1, data.length))
        const peakRms = frameRms.reduce((m, v) => (v > m ? v : m), 0)

        if (peakRms < 0.002 || rms < 0.0005) {
          setLocalCheck({
            durationSec: dur,
            speechSec: 0,
            rms,
            status: 'silent',
            message: "We couldn't detect speech in this recording. You can retake it or continue with a standard voice.",
          })
          return
        }

        const sorted = [...frameRms].sort((a, b) => a - b)
        const noiseFloor = sorted[Math.floor(sorted.length * 0.1)] || 0
        const thresh =
          noiseFloor < peakRms * 0.35
            ? Math.max(0.003, Math.min(0.035, noiseFloor * 2.2))
            : Math.max(0.003, peakRms * 0.2)
        let activeFrames = 0
        for (let i = 0; i < frameRms.length; i++) {
          if (frameRms[i] >= thresh) activeFrames++
        }
        const speechSec = activeFrames * 0.02

        if (speechSec < 0.2) {
          setLocalCheck({
            durationSec: dur,
            speechSec,
            rms,
            status: 'silent',
            message: "We couldn't detect clear speech in this recording. You can continue with a standard voice.",
          })
        } else if (speechSec < 4.0 && !(dur >= 5.0 && rms < 0.01)) {
          setLocalCheck({
            durationSec: dur,
            speechSec,
            rms,
            status: 'short',
            message: `Recording saved (${dur.toFixed(1)}s clip, ~${speechSec.toFixed(1)}s speech). Please record 10–15 seconds of clear speech for voice cloning — otherwise we'll use a standard voice.`,
          })
        } else {
          setLocalCheck({
            durationSec: dur,
            speechSec,
            rms,
            status: 'ready',
            message:
              dur >= 5.0 && speechSec < 4.0
                ? `Quiet ${dur.toFixed(1)}s clip with speech detected — Sarvam will automatically boost volume and try voice cloning when you save.`
                : `Great sample (~${speechSec.toFixed(1)}s of speech detected in a ${dur.toFixed(1)}s clip). Check permission below to clone this voice when you save.`,
          })
        }
      } finally {
        await ctx.close().catch(() => {})
      }
    } catch {
      setLocalCheck({
        durationSec: 0,
        speechSec: 0,
        rms: 0,
        status: 'warning',
        message: 'Could not preview this audio file in your browser, so we will safely check it on save or use a standard voice.',
      })
    } finally {
      setCheckingAudio(false)
    }
  }

  const attachVoiceFile = (file: File | null) => {
    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl)
    setSampleFile(file)
    setSamplePreviewUrl(file ? URL.createObjectURL(file) : '')
    setLocalCheck(null)
    if (file) void inspectAudio(file)
  }

  const handleStartRecord = async () => {
    setError('')
    try {
      const rec = await startWavRecorder((lvl) => setMicLevel(lvl))
      recorderRef.current = rec
      setIsRecording(true)
      setRecordSeconds(0)
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Microphone access is unavailable. Please allow microphone access in your browser settings.',
      )
    }
  }

  const handleStopRecord = async () => {
    if (!recorderRef.current) return
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    const stopped = await recorderRef.current.stop()
    recorderRef.current = null
    setIsRecording(false)
    setMicLevel(0)
    attachVoiceFile(stopped.file)
  }

  const handlePreviewVoice = async (voiceId: string) => {
    setPreviewingId(voiceId)
    setPreviewNotice('')
    setError('')
    try {
      const { buffer } = await previewStandardVoice({
        language_code: preferredLanguage,
        voice_preference: voicePreference,
        voice_id: voiceId,
      })
      await playWavThroughAudioContext(buffer)
      setPreviewNotice('Voice preview played.')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Audio could not be played. Check your device's sound settings and try again.",
      )
    } finally {
      setPreviewingId('')
    }
  }

  const handleSaveCompanion = async () => {
    if (!name.trim()) {
      setStep(0)
      setError('Please enter a name before saving.')
      return
    }
    setSaving(true)
    setError('')
    try {
      // 1. Always create the family profile cleanly — NEVER blocked by voice cloning!
      const fd = new FormData()
      fd.append('name', name.trim())
      fd.append('relationship', relationship.trim())
      fd.append('preferred_language', preferredLanguage)
      fd.append('biography', biography.trim())
      fd.append('birth_year', birthYear.trim())
      fd.append('is_deceased', String(isDeceased))
      fd.append('voice_mode', 'bulbul_preset')
      fd.append('voice_preference', voicePreference)
      if (selectedStdVoiceId) {
        fd.append('standard_voice_id', selectedStdVoiceId)
        fd.append('bulbul_speaker', selectedStdVoiceId)
      }
      if (photoFile) {
        fd.append('photo', photoFile)
      }
      const created = await createCompanion(fd)

      // 2. Separately attach optional voice sample (backend handles all 6 cases A-F gracefully)
      const vfd = new FormData()
      if (sampleFile) {
        vfd.append('file', sampleFile)
      }
      vfd.append('consent_granted', String(consentChecked))
      vfd.append('consent_rights_confirmed', String(consentChecked))
      vfd.append('consent_authorizer_name', authorizerName.trim())
      vfd.append('language_code', preferredLanguage)
      vfd.append('voice_preference', voicePreference)
      if (selectedStdVoiceId) {
        vfd.append('standard_voice_id', selectedStdVoiceId)
      }

      let voiceNotice = ''
      let voiceBadge = 'Standard voice ready'
      try {
        const res = await attachOptionalVoiceSample(created.id, vfd)
        voiceNotice = res.message
        voiceBadge = res.cloned
          ? 'Cloned voice ready'
          : res.voice_routing_mode === 'STANDARD'
            ? 'Standard voice ready'
            : 'Profile saved'
      } catch (voiceErr) {
        voiceNotice =
          voiceErr instanceof Error
            ? `Profile saved with a standard voice. (${voiceErr.message})`
            : 'Profile saved with a standard voice. You can try adding or cloning a voice sample later from their profile.'
      }

      const params = new URLSearchParams()
      if (voiceNotice) params.set('voice_notice', voiceNotice)
      params.set('voice_result', voiceBadge)
      navigate(`/companions/${created.id}?${params.toString()}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save this family member.')
    } finally {
      setSaving(false)
    }
  }

  const nextStep = () => {
    setError('')
    if (step === 0 && !name.trim()) {
      setError('Please enter a name before continuing.')
      return
    }
    if (step === 1 && sampleFile && !consentChecked && localCheck?.status === 'ready') {
      setError('Please check the permission confirmation box above to clone this voice — or click "Continue without voice" to use a standard voice.')
      return
    }
    setStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))
  }

  const selectedLang = getLanguageOption(preferredLanguage)

  return (
    <div className="pb-24 md:pb-20">
      <section className="band-peach border-b border-[#E4E5DC] pb-10 pt-8 sm:pt-10">
        <div className="archive-shell space-y-6">
          <PageHeader
            eyebrow="New family space"
            title="Add a family member"
            description="Follow five simple steps. Voice recording is completely optional — you can always start with a standard voice."
          />

          <ol className="flex flex-wrap gap-2" aria-label="Setup steps">
            {WIZARD_STEPS.map((label, idx) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setStep(idx)}
                  aria-current={step === idx ? 'step' : undefined}
                  className={`min-h-[42px] rounded-full border px-4 py-1.5 font-sans text-xs font-semibold transition sm:text-sm ${
                    step === idx
                      ? 'border-[#304A39] bg-[#304A39] text-[#FFFFFF] shadow-subtle'
                      : idx < step
                        ? 'border-[#687B5A] bg-[#FFFFFF] text-[#304A39]'
                        : 'border-[#E4E5DC] bg-[#FFFFFF]/75 text-[#747B70] hover:bg-[#FFFFFF]'
                  }`}
                >
                  {idx + 1}. {label}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="archive-shell mt-8 space-y-6">
        <ErrorAlert message={error} />

        <div className="paper-sheet p-6 sm:p-9">
          {/* STEP 1 — Name, relationship, optional photo */}
          {step === 0 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-5">
                <PersonIdentity
                  name={name || 'New person'}
                  photoUrl={photoPreviewUrl || null}
                  variant="arch"
                  tone="peach"
                  size="xl"
                />
                <div className="space-y-2">
                  <label className="btn-secondary cursor-pointer">
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>{photoFile ? 'Change photo' : 'Add photo (optional)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handlePhotoPick(e.target.files?.[0] || null)}
                    />
                  </label>
                  <p className="text-xs text-[#747B70]">If you skip a photo, we show their initials cleanly.</p>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="fam-name" className="field-label">
                    Name <span className="text-[#8E4C35]">*</span>
                  </label>
                  <input
                    id="fam-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Ammamma Lakshmi or Chai"
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="fam-birth" className="field-label">
                    Birth year (optional)
                  </label>
                  <input
                    id="fam-birth"
                    type="text"
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    placeholder="e.g., 1948"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="field-label">Relationship</span>
                <div className="flex flex-wrap gap-2">
                  {RELATIONSHIP_OPTIONS.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setRelationship(rel)}
                      className={`min-h-[40px] rounded-full border px-4 py-1.5 text-sm transition ${
                        relationship === rel
                          ? 'border-[#304A39] bg-[#304A39] font-semibold text-[#FFFFFF]'
                          : 'border-[#E4E5DC] bg-[#F6F5F0] text-[#28332B] hover:border-[#B7C3A9]'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="fam-bio" className="field-label">
                  Short introduction (optional)
                </label>
                <textarea
                  id="fam-bio"
                  rows={3}
                  value={biography}
                  onChange={(e) => setBiography(e.target.value)}
                  placeholder="A few warm lines about who they are and what they love..."
                  className="input-field min-h-[96px]"
                />
              </div>

              <label className="stone-panel flex items-start gap-3 p-4 text-sm text-[#28332B]">
                <input
                  type="checkbox"
                  checked={isDeceased}
                  onChange={(e) => setIsDeceased(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="font-semibold">Memorial profile for someone who has passed away</span>
                  <span className="block text-xs text-[#747B70]">
                    Smritiya AI always stays clear that this is an AI keepsake of saved memories, never the real person returning.
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* STEP 2 — Optional voice sample (NO mandatory duration!) */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-editorial text-3xl text-[#28332B]">Add a voice sample (optional)</h2>
                <p className="text-sm text-[#747B70]">
                  For voice cloning, record or upload <strong>10–15 seconds</strong> of clear, natural speech (minimum 5 seconds) and confirm permission below. You can also continue without a recording to use a standard voice.
                </p>
              </div>

              <div className="stone-panel space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#28332B]">
                    {isRecording ? `Recording · ${formatDuration(recordSeconds)}` : 'Microphone ready'}
                  </span>
                  <ArchiveLabel tone={isRecording ? 'peach' : 'olive'}>
                    {isRecording ? 'Listening now' : 'Optional'}
                  </ArchiveLabel>
                </div>

                <AudioLevelVisualizer
                  mode={isRecording ? 'listening' : 'idle'}
                  level={isRecording ? micLevel : 0}
                  label={
                    isRecording
                      ? 'Speak naturally into your microphone'
                      : 'Real microphone waveform appears while recording'
                  }
                />

                <div className="flex flex-wrap justify-center gap-3">
                  {!isRecording ? (
                    <button type="button" onClick={() => void handleStartRecord()} className="btn-primary">
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      {sampleFile ? 'Retake recording' : 'Record voice sample'}
                    </button>
                  ) : (
                    <button type="button" onClick={() => void handleStopRecord()} className="btn-coral">
                      <Square className="h-4 w-4" aria-hidden="true" />
                      Stop recording ({formatDuration(recordSeconds)})
                    </button>
                  )}

                  <label className="btn-secondary cursor-pointer">
                    <FileAudio className="h-4 w-4" aria-hidden="true" />
                    <span>{sampleFile ? 'Choose another file' : 'Upload audio file'}</span>
                    <input
                      type="file"
                      accept=".wav,.mp3,.m4a,.ogg,.webm,.flac,.aac"
                      className="sr-only"
                      onChange={(e) => attachVoiceFile(e.target.files?.[0] || null)}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      attachVoiceFile(null)
                      setConsentChecked(false)
                      setStep(2)
                    }}
                    className="btn-quiet"
                  >
                    Continue without voice
                  </button>
                </div>
              </div>

              {sampleFile && samplePreviewUrl && (
                <div className="space-y-4 rounded-2xl border border-[#E4E5DC] bg-[#F6F5F0]/70 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-[#28332B]">{sampleFile.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#747B70]">{formatBytes(sampleFile.size)}</span>
                      <button
                        type="button"
                        onClick={() => attachVoiceFile(null)}
                        className="btn-danger-outline px-3 py-1 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>

                  <AudioWaveformPlayer src={samplePreviewUrl} title="Voice sample preview" />

                  {checkingAudio && (
                    <p className="flex items-center gap-2 text-xs text-[#747B70]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Checking speech duration and clarity...
                    </p>
                  )}

                  {localCheck && (
                    <p
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                        localCheck.status === 'ready'
                          ? 'border-[#304A39]/25 bg-[#EEF0E8] text-[#304A39]'
                          : 'border-[#D78F77]/50 bg-[#F3DCD0]/65 text-[#8E4C35]'
                      }`}
                    >
                      {localCheck.message}
                    </p>
                  )}

                  <div className="space-y-3 border-t border-[#E4E5DC] pt-4">
                    <div>
                      <label htmlFor="auth-name" className="field-label">
                        Name of person giving permission (optional)
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        value={authorizerName}
                        onChange={(e) => setAuthorizerName(e.target.value)}
                        placeholder="Your name or authorized speaker"
                        className="input-field max-w-md"
                      />
                    </div>

                    <label className="flex items-start gap-3 text-sm text-[#28332B]">
                      <input
                        type="checkbox"
                        checked={consentChecked}
                        onChange={(e) => setConsentChecked(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span className="leading-relaxed">{NEUTRAL_CONSENT_COPY}</span>
                    </label>
                  </div>
                </div>
              )}

              <p className="text-xs text-[#747B70]">
                Short clips are always preserved — if a recording doesn&apos;t have enough speech for voice cloning, we automatically select a standard voice so you can keep going right away.
              </p>
            </div>
          )}

          {/* STEP 3 — Voice preference & language */}
          {step === 2 && (
            <div className="space-y-6">
              {sampleFile && (
                <div className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                  consentChecked
                    ? 'border-[#304A39]/25 bg-[#EEF0E8] text-[#304A39]'
                    : 'border-[#D78F77]/50 bg-[#F3DCD0]/65 text-[#8E4C35]'
                }`}>
                  <strong>Voice sample attached:</strong> {sampleFile.name}
                  {consentChecked
                    ? ' — ready to clone when you click Save family member on Step 5. Choose a backup standard voice below.'
                    : ' — permission checkbox on Step 2 is unchecked, so we will use a standard voice unless you go back and confirm.'}
                </div>
              )}
              <div className="space-y-1.5">
                <h2 className="font-editorial text-3xl text-[#28332B]">Choose voice preference &amp; language</h2>
                <p className="text-sm text-[#747B70]">
                  We never guess voice style from a name, relationship, or photo — choose what sounds right to you.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {VOICE_PREFERENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={voicePreference === opt.value}
                    onClick={() => setVoicePreference(opt.value)}
                    className={`rounded-2xl border p-5 text-left transition ${
                      voicePreference === opt.value
                        ? 'border-[#304A39] bg-[#EEF0E8] shadow-subtle'
                        : 'border-[#E4E5DC] bg-[#FFFFFF] hover:border-[#B7C3A9]'
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#28332B]">{opt.title}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#747B70]">{opt.hint}</p>
                  </button>
                ))}
              </div>

              <div className="space-y-2 border-t border-[#E4E5DC] pt-5">
                <label htmlFor="fam-lang" className="field-label">Preferred language</label>
                <select
                  id="fam-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="input-field max-w-md"
                >
                  {ALL_23_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {getLanguageLabel(l.code)}
                      {l.supportsBulbul ? '' : ' — Written replies'}
                    </option>
                  ))}
                </select>
                {selectedLang && !selectedLang.supportsBulbul && (
                  <p className="text-xs text-[#8E4C35]">
                    Standard spoken voices aren&apos;t available directly in {selectedLang.label} yet. Written conversations and stories work smoothly.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* STEP 4 — Preview compatible standard voices */}
          {step === 3 && (
            <div className="space-y-6">
              {sampleFile && (
                <div className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                  consentChecked
                    ? 'border-[#304A39]/25 bg-[#EEF0E8] text-[#304A39]'
                    : 'border-[#D78F77]/50 bg-[#F3DCD0]/65 text-[#8E4C35]'
                }`}>
                  <strong>Your uploaded/recorded clip stays attached:</strong> {sampleFile.name}.{' '}
                  {consentChecked
                    ? 'Cloning happens when you click Save family member on Step 5 — these previews are only backup standard voices.'
                    : 'Go back to Step 2 and check permission if you want this clip cloned.'}
                </div>
              )}
              <div className="space-y-1.5">
                <h2 className="font-editorial text-3xl text-[#28332B]">Preview a standard voice</h2>
                <p className="text-sm text-[#747B70]">
                  Listen to compatible standard voices for {getLanguageLabel(preferredLanguage)}. This voice is used when no voice sample is uploaded or as a reliable backup.
                </p>
              </div>

              {stdNote && (
                <p className="rounded-2xl border border-[#D78F77]/45 bg-[#F3DCD0]/55 px-4 py-3 text-xs text-[#8E4C35]">
                  {stdNote}
                </p>
              )}

              {previewNotice && (
                <p role="status" className="rounded-2xl border border-[#B7C3A9] bg-[#EEF0E8] px-4 py-3 text-xs font-medium text-[#304A39]">
                  {previewNotice}
                </p>
              )}

              {loadingVoices ? (
                <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading voices">
                  <div className="skeleton-stone h-20 rounded-2xl" />
                  <div className="skeleton-stone h-20 rounded-2xl" />
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {stdVoices.map((v) => {
                    const selected = selectedStdVoiceId === v.voice_id
                    return (
                      <div
                        key={v.voice_id}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                          selected
                            ? 'border-[#304A39] bg-[#EEF0E8]'
                            : 'border-[#E4E5DC] bg-[#FFFFFF]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedStdVoiceId(v.voice_id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-sm font-semibold text-[#28332B]">{v.label}</p>
                          <p className="mt-0.5 text-xs capitalize text-[#747B70]">
                            {v.presentation} voice{selected ? ' · Selected' : ''}
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={previewingId === v.voice_id || !stdNativeSupported}
                          onClick={() => void handlePreviewVoice(v.voice_id)}
                          className="btn-quiet shrink-0 px-3.5 py-2 text-xs"
                        >
                          {previewingId === v.voice_id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Preview
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 5 — Review & Save */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <PersonIdentity
                  name={name || 'New person'}
                  photoUrl={photoPreviewUrl || null}
                  variant="arch"
                  tone="sage"
                  size="lg"
                />
                <div>
                  <h2 className="font-editorial text-3xl text-[#28332B]">{name || 'Unnamed family member'}</h2>
                  <p className="text-sm text-[#747B70]">
                    {[relationship, getLanguageLabel(preferredLanguage)].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E4E5DC] rounded-2xl border border-[#E4E5DC] bg-[#F6F5F0]/70 px-5 text-sm">
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Voice setup</dt>
                  <dd className="font-semibold text-[#28332B]">
                    {sampleFile
                      ? !consentChecked
                        ? 'Permission not checked — standard voice will be used'
                        : localCheck?.status === 'ready' || localCheck?.status === 'warning'
                          ? 'Will clone this voice (standard backup ready)'
                          : 'Sample will be saved · Standard voice ready'
                      : 'Standard voice ready'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Standard voice preference</dt>
                  <dd className="font-semibold capitalize text-[#28332B]">
                    {voicePreference === 'choose' ? 'Selected voice' : `${voicePreference}-sounding`}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Selected backup voice</dt>
                  <dd className="font-semibold text-[#28332B]">
                    {stdVoices.find((v) => v.voice_id === selectedStdVoiceId)?.label || 'Automatic compatible voice'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Profile type</dt>
                  <dd className="font-semibold text-[#28332B]">
                    {isDeceased ? 'Memorial keepsake profile' : 'Living family profile'}
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-[#747B70]">
                Saving creates this profile immediately. If a voice sample is too short or cloning isn&apos;t available, your recording stays saved and a standard voice is used automatically.
              </p>
            </div>
          )}

          {/* Bottom Step Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E5DC] pt-5">
            {step > 0 ? (
              <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
            ) : (
              <span />
            )}

            {step < WIZARD_STEPS.length - 1 ? (
              <button type="button" onClick={nextStep} className="btn-primary">
                Next step
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveCompanion()}
                className="btn-coral px-7"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                {saving ? 'Saving family member...' : 'Save family member'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
