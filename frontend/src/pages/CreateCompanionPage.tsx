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
  Plus,
  Square,
  Trash2,
} from 'lucide-react'
import {
  createCompanion,
  createCompanionFact,
  createVoiceProfile,
  registerVoiceProfile,
} from '../lib/api'
import {
  formatBytes,
  formatDuration,
  startWavRecorder,
  type ActiveRecorder,
} from '../lib/audioRecorder'
import { ALL_23_LANGUAGES, getLanguageLabel, getLanguageOption } from '../lib/languages'
import type { VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { PageHeader } from '../components/PageHeader'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

interface DraftMemory {
  title: string
  category: string
  content: string
  importantDate: string
}

interface QualityMetrics {
  durationSec: number
  sampleRate: number
  rms: number
  status: 'pass' | 'warning'
  note: string
}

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
  'Who is this?',
  'Add their voice',
  'Add memories',
  'Language',
  'Review & save',
]

export function CreateCompanionPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')

  // Step 1 — Who is this?
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('Grandmother')
  const [birthYear, setBirthYear] = useState('')
  const [biography, setBiography] = useState('')
  const [isDeceased, setIsDeceased] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')

  // Step 2 — Add their voice
  const [voiceMode, setVoiceMode] = useState<'cloned_voice' | 'bulbul_preset'>('cloned_voice')
  const [sampleFile, setSampleFile] = useState<File | null>(null)
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('')
  const [quality, setQuality] = useState<QualityMetrics | null>(null)
  const [validatingAudio, setValidatingAudio] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [consentChecked, setConsentChecked] = useState(false)
  const [authorizerName, setAuthorizerName] = useState('')
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null)
  const [registeringVoice, setRegisteringVoice] = useState(false)
  const [voiceStatusNote, setVoiceStatusNote] = useState('')
  const recorderRef = useRef<ActiveRecorder | null>(null)
  const timerRef = useRef<number | null>(null)

  // Step 3 — Add memories
  const [draftMemories, setDraftMemories] = useState<DraftMemory[]>([])
  const [memTitle, setMemTitle] = useState('')
  const [memCategory, setMemCategory] = useState('story')
  const [memDate, setMemDate] = useState('')
  const [memContent, setMemContent] = useState('')

  // Step 4 — Language
  const [preferredLanguage, setPreferredLanguage] = useState('te-IN')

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

  const handlePhotoPick = (file: File | null) => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(file)
    setPhotoPreviewUrl(file ? URL.createObjectURL(file) : '')
  }

  const inspectAudio = async (file: File) => {
    setValidatingAudio(true)
    setError('')
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) {
        setQuality({
          durationSec: 0,
          sampleRate: 0,
          rms: 0,
          status: 'warning',
          note: 'Audio selected. Quality will be checked when saving.',
        })
        return
      }
      const ctx = new AudioCtx()
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer())
      const data = decoded.getChannelData(0)
      let sumSq = 0
      const stepN = Math.max(1, Math.floor(data.length / 8000))
      let count = 0
      for (let i = 0; i < data.length; i += stepN) {
        sumSq += data[i] * data[i]
        count++
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0
      const dur = decoded.duration
      const sr = decoded.sampleRate
      await ctx.close()

      if (dur < 5) {
        setQuality({
          durationSec: dur,
          sampleRate: sr,
          rms,
          status: 'warning',
          note: 'This recording is shorter than 5 seconds. Aim for 10 to 15 seconds of clear speaking.',
        })
      } else if (rms < 0.004) {
        setQuality({
          durationSec: dur,
          sampleRate: sr,
          rms,
          status: 'warning',
          note: 'This recording sounds very quiet. Try recording closer to the microphone.',
        })
      } else {
        setQuality({
          durationSec: dur,
          sampleRate: sr,
          rms,
          status: 'pass',
          note: `Clear recording ready (${dur.toFixed(1)} seconds).`,
        })
      }
    } catch {
      setQuality({
        durationSec: 0,
        sampleRate: 0,
        rms: 0,
        status: 'warning',
        note: 'Could not preview audio waveform in this browser, but you can still save the file.',
      })
    } finally {
      setValidatingAudio(false)
    }
  }

  const attachVoiceFile = (file: File | null) => {
    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl)
    setVoiceProfile(null)
    setVoiceStatusNote('')
    setSampleFile(file)
    setSamplePreviewUrl(file ? URL.createObjectURL(file) : '')
    setQuality(null)
    if (file) {
      void inspectAudio(file)
    }
  }

  const handleStartRecord = async () => {
    setError('')
    try {
      const rec = await startWavRecorder(() => {})
      recorderRef.current = rec
      setIsRecording(true)
      setRecordSeconds(0)
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open your microphone.')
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
    attachVoiceFile(stopped.file)
  }

  const handleCreateVoiceNow = async () => {
    if (!sampleFile) {
      setError('Upload or record a short voice sample first.')
      return
    }
    if (!consentChecked) {
      setError('Please confirm you have permission before creating a saved voice.')
      return
    }
    const langInfo = getLanguageOption(preferredLanguage)
    if (langInfo && !langInfo.supportsCloning) {
      setError(
        `${langInfo.label} does not support personal voice cloning yet. Pick one of the 12 supported languages in Step 4 or switch to a story-only / narrator option.`,
      )
      return
    }

    setRegisteringVoice(true)
    setError('')
    setVoiceStatusNote('')
    try {
      const fd = new FormData()
      fd.append('file', sampleFile)
      fd.append('family_member_name', name.trim() || 'Family member')
      fd.append('relationship', relationship.trim())
      fd.append('language_code', langInfo?.supportsCloning ? preferredLanguage : 'en-IN')
      fd.append('consent_granted', 'true')
      fd.append('consent_rights_confirmed', 'true')
      fd.append('consent_speaker_name', authorizerName.trim() || name.trim() || 'Family member')
      fd.append(
        'consent_statement',
        isDeceased
          ? 'Authorized family member confirmed rights to preserve this voice sample as a memorial AI simulation.'
          : 'User confirmed permission from the speaker to create a private family AI voice profile.',
      )
      const created = await createVoiceProfile(fd)
      setVoiceProfile(created)
      try {
        const registered = await registerVoiceProfile(created.id)
        setVoiceProfile(registered)
        setVoiceStatusNote(
          registered.status === 'active'
            ? 'Personal voice is saved and ready to talk.'
            : 'Voice sample saved locally. Voice setup can be retried from the profile page.',
        )
      } catch (regErr) {
        setVoiceStatusNote(
          regErr instanceof Error
            ? `Voice sample saved locally, but cloud voice creation failed: ${regErr.message}`
            : 'Voice sample saved locally. You can retry voice creation from their profile.',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save voice sample.')
    } finally {
      setRegisteringVoice(false)
    }
  }

  const handleAddMemory = () => {
    const t = memTitle.trim()
    const c = memContent.trim()
    if (!t || !c) {
      setError('Enter both a title and a short memory before adding.')
      return
    }
    setError('')
    setDraftMemories((prev) => [
      ...prev,
      { title: t, category: memCategory, content: c, importantDate: memDate.trim() },
    ])
    setMemTitle('')
    setMemDate('')
    setMemContent('')
  }

  const handleSaveCompanion = async () => {
    if (!name.trim()) {
      setStep(0)
      setError('Please enter your family member’s name first.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      fd.append('relationship', relationship.trim())
      fd.append('preferred_language', preferredLanguage)
      fd.append('biography', biography.trim())
      fd.append('birth_year', birthYear.trim())
      fd.append('is_deceased', String(isDeceased))
      fd.append('voice_mode', voiceMode)
      fd.append('consent_confirmed', String(consentChecked || voiceMode === 'bulbul_preset'))
      fd.append('consent_authorizer_name', authorizerName.trim())
      if (voiceProfile) {
        fd.append('voice_profile_id', voiceProfile.id)
      }
      if (photoFile) {
        fd.append('photo', photoFile)
      }

      const created = await createCompanion(fd)
      for (const item of draftMemories) {
        await createCompanionFact(created.id, {
          title: item.title,
          category: item.category,
          provenance: 'family_provided',
          content: item.content,
          language_code: preferredLanguage,
          important_date: item.importantDate,
        })
      }
      navigate(`/companions/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save this family member.')
    } finally {
      setSaving(false)
    }
  }

  const nextStep = () => {
    setError('')
    if (step === 0 && !name.trim()) {
      setError('Please add a name before continuing.')
      return
    }
    setStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))
  }

  const selectedLang = getLanguageOption(preferredLanguage)

  return (
    <div className="pb-20">
      <section className="band-peach border-b border-[#E4E5DC] pb-10 pt-8 sm:pt-10">
        <div className="archive-shell space-y-6">
          <PageHeader
            eyebrow="New family space"
            title="Add a family member"
            description="Follow five short steps to save their photo, voice, stories, and preferred language."
          />

          {/* Clear 5-step progress indicator */}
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
          {/* STEP 1 — WHO IS THIS? */}
          {step === 0 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-5">
                <PersonIdentity name={name || 'New person'} photoUrl={photoPreviewUrl || null} size="xl" />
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
                    placeholder="e.g., Ammamma Lakshmi"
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
                      className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-sm transition ${
                        relationship === rel
                          ? 'border-[#304A39] bg-[#304A39] font-medium text-[#FFFFFF]'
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
                  <span className="font-medium">Memorial profile for someone who has passed away</span>
                  <span className="block text-xs text-[#747B70]">
                    Smritiya AI always stays honest that this is an AI keepsake of saved memories, never the real person returning.
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* STEP 2 — ADD THEIR VOICE */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h2 className="font-editorial text-2xl text-[#28332B]">Add their voice (optional)</h2>
                <p className="text-sm text-[#747B70]">
                  Upload or record 10 to 15 seconds of clear speaking in a quiet room so conversations can use an authorized saved voice.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setVoiceMode('cloned_voice')}
                  className={`rounded-2xl border p-4 text-left transition ${
                    voiceMode === 'cloned_voice'
                      ? 'border-[#304A39] bg-[#EEF0E8]'
                      : 'border-[#E4E5DC] bg-[#FFFFFF]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#28332B]">Use their voice sample</p>
                  <p className="mt-1 text-xs text-[#747B70]">
                    Requires clear permission from the speaker or authorized family.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceMode('bulbul_preset')}
                  className={`rounded-2xl border p-4 text-left transition ${
                    voiceMode === 'bulbul_preset'
                      ? 'border-[#304A39] bg-[#EEF0E8]'
                      : 'border-[#E4E5DC] bg-[#FFFFFF]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#28332B]">Use a standard narrator voice</p>
                  <p className="mt-1 text-xs text-[#747B70]">
                    Easy option when no voice recording is available yet.
                  </p>
                </button>
              </div>

              {voiceMode === 'cloned_voice' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap gap-3">
                    <label className="btn-secondary cursor-pointer">
                      <FileAudio className="h-4 w-4" aria-hidden="true" />
                      <span>{sampleFile ? 'Replace audio file' : 'Upload audio file'}</span>
                      <input
                        type="file"
                        accept=".wav,.mp3,.m4a,.ogg,.webm,.flac,.aac"
                        className="sr-only"
                        onChange={(e) => attachVoiceFile(e.target.files?.[0] || null)}
                      />
                    </label>

                    {!isRecording ? (
                      <button type="button" onClick={() => void handleStartRecord()} className="btn-secondary">
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        Record with microphone
                      </button>
                    ) : (
                      <button type="button" onClick={() => void handleStopRecord()} className="btn-terracotta">
                        <Square className="h-4 w-4" aria-hidden="true" />
                        Stop recording ({formatDuration(recordSeconds)})
                      </button>
                    )}

                    {sampleFile && (
                      <button
                        type="button"
                        onClick={() => attachVoiceFile(null)}
                        className="btn-danger-outline"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[#747B70]">
                    Accepted formats: WAV, MP3, M4A, OGG, WebM, FLAC (up to 25 MB, ideally 10–15 seconds of one speaker).
                  </p>

                  {sampleFile && samplePreviewUrl && (
                    <div className="stone-panel space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-[#28332B]">{sampleFile.name}</span>
                        <span className="text-xs text-[#747B70]">{formatBytes(sampleFile.size)}</span>
                      </div>
                      <AudioWaveformPlayer src={samplePreviewUrl} title="Original voice sample" />
                      {validatingAudio && (
                        <p className="flex items-center gap-2 text-xs text-[#747B70]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Checking sound clarity...
                        </p>
                      )}
                      {quality && (
                        <p className={`text-xs font-medium ${quality.status === 'pass' ? 'text-[#304A39]' : 'text-[#8E4C35]'}`}>
                          {quality.note}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-3 border-t border-[#E4E5DC] pt-4">
                    <div>
                      <label htmlFor="auth-name" className="field-label">
                        Who gave permission? (optional)
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        value={authorizerName}
                        onChange={(e) => setAuthorizerName(e.target.value)}
                        placeholder="Your name or the speaker's name"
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
                      <span>
                        I confirm I have permission from {name || 'this person'} or authorized family to create this private AI voice profile. I understand generated speech is an AI simulation, not original audio.
                      </span>
                    </label>

                    {sampleFile && (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={registeringVoice || !consentChecked}
                          onClick={() => void handleCreateVoiceNow()}
                          className="btn-primary"
                        >
                          {registeringVoice ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          )}
                          {registeringVoice
                            ? 'Saving voice...'
                            : voiceProfile?.status === 'active'
                              ? 'Voice ready'
                              : 'Save & prepare voice'}
                        </button>
                        {voiceProfile && (
                          <ArchiveLabel tone={voiceProfile.status === 'active' ? 'forest' : 'terracotta'}>
                            {voiceProfile.status === 'active' ? 'Voice ready' : voiceProfile.status.replace('_', ' ')}
                          </ArchiveLabel>
                        )}
                      </div>
                    )}
                    {voiceStatusNote && (
                      <p className="text-xs text-[#747B70]">{voiceStatusNote}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3 — ADD MEMORIES */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h2 className="font-editorial text-2xl text-[#28332B]">Add memories (optional)</h2>
                <p className="text-sm text-[#747B70]">
                  Conversations only remember stories and facts you add. You can add more anytime later.
                </p>
              </div>

              <div className="stone-panel space-y-4 p-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="m-title" className="field-label">Memory title</label>
                    <input
                      id="m-title"
                      type="text"
                      value={memTitle}
                      onChange={(e) => setMemTitle(e.target.value)}
                      placeholder="e.g., Sunday mango pickle recipe"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-cat" className="field-label">Type</label>
                    <select
                      id="m-cat"
                      value={memCategory}
                      onChange={(e) => setMemCategory(e.target.value)}
                      className="input-field"
                    >
                      <option value="story">Family story</option>
                      <option value="childhood">Childhood memory</option>
                      <option value="saying">Favorite saying</option>
                      <option value="tradition">Festival or tradition</option>
                      <option value="event">Important date</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="m-date" className="field-label">Date or year (optional)</label>
                  <input
                    id="m-date"
                    type="text"
                    value={memDate}
                    onChange={(e) => setMemDate(e.target.value)}
                    placeholder="e.g., 1984 or Every Ugadi"
                    className="input-field max-w-xs"
                  />
                </div>
                <div>
                  <label htmlFor="m-body" className="field-label">Details</label>
                  <textarea
                    id="m-body"
                    rows={3}
                    value={memContent}
                    onChange={(e) => setMemContent(e.target.value)}
                    placeholder="Write what happened in your own words..."
                    className="input-field min-h-[96px]"
                  />
                </div>
                <button type="button" onClick={handleAddMemory} className="btn-secondary">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add to list
                </button>
              </div>

              {draftMemories.length > 0 && (
                <ul className="space-y-2.5">
                  {draftMemories.map((m, idx) => (
                    <li
                      key={`${m.title}-${idx}`}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[#E4E5DC] bg-[#FFFFFF] p-4"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#28332B]">{m.title}</p>
                        <p className="mt-0.5 text-sm text-[#747B70]">{m.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftMemories((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${m.title}`}
                        className="btn-danger-outline shrink-0"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* STEP 4 — LANGUAGE */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h2 className="font-editorial text-2xl text-[#28332B]">Preferred language</h2>
                <p className="text-sm text-[#747B70]">
                  Choose the language you most often speak together. You can switch anytime during a conversation.
                </p>
              </div>

              <div>
                <label htmlFor="fam-lang" className="field-label">Language</label>
                <select
                  id="fam-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="input-field max-w-md"
                >
                  {ALL_23_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.nativeName})
                      {l.supportsBulbul ? '' : l.supportsCloning ? ' — Voice clone ready, text-assisted' : ' — Written replies only'}
                    </option>
                  ))}
                </select>
              </div>

              {selectedLang && (
                <div className="stone-panel space-y-1 p-4 text-sm">
                  <p className="font-semibold text-[#28332B]">
                    {selectedLang.label} ({selectedLang.nativeName})
                  </p>
                  <p className="text-[#747B70]">
                    {selectedLang.supportsBulbul
                      ? 'Spoken conversations, saved voice playback, and written memories are supported.'
                      : selectedLang.supportsCloning
                        ? 'Personal voice saving is supported; written conversation replies are translation-assisted.'
                        : 'Stories and written replies are supported. Spoken voice replies are not available yet in this language.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 5 — REVIEW & SAVE */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <PersonIdentity name={name || 'New person'} photoUrl={photoPreviewUrl || null} size="lg" />
                <div>
                  <h2 className="font-editorial text-3xl text-[#28332B]">{name || 'Unnamed family member'}</h2>
                  <p className="text-sm text-[#747B70]">
                    {[relationship, getLanguageLabel(preferredLanguage)].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E4E5DC] rounded-xl border border-[#E4E5DC] bg-[#F6F5F0]/60 px-5 text-sm">
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Voice readiness</dt>
                  <dd className="font-medium text-[#28332B]">
                    {voiceMode === 'bulbul_preset'
                      ? 'Ready with narrator voice'
                      : voiceProfile?.status === 'active'
                        ? 'Personal saved voice ready'
                        : sampleFile
                          ? 'Sample saved (finish setup on profile)'
                          : 'Story profile only (add voice anytime)'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Memories ready to save</dt>
                  <dd className="font-medium text-[#28332B]">{draftMemories.length}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-[#747B70]">Type</dt>
                  <dd className="font-medium text-[#28332B]">
                    {isDeceased ? 'Memorial archive profile' : 'Living family member profile'}
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-[#747B70]">
                AI conversations are gentle simulations built strictly from the details and authorized voice samples you provide.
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
                className="btn-primary px-7"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                {saving ? 'Saving...' : 'Save family member'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
