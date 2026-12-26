import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileAudio,
  ImagePlus,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import {
  createCompanion,
  createCompanionFact,
  createVoiceProfile,
  registerVoiceProfile,
  synthesizeVoiceTestPhrase,
} from '../lib/api'
import { formatBytes } from '../lib/audioRecorder'
import { SUPPORTED_LANGUAGES } from '../lib/languages'
import type { VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'
import { VoiceAvatar } from '../components/VoiceAvatar'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

interface DraftFact {
  title: string
  category: string
  provenance: string
  content: string
}

interface QualityMetrics {
  durationSec: number
  sampleRate: number
  channels: number
  rms: number
  peak: number
  sizeOk: boolean
  durationOk: boolean
  clarityOk: boolean
  status: 'pass' | 'warning' | 'unreadable'
  note: string
}

const STEPS = [
  '1. Person details',
  '2. Voice sample',
  '3. Audio validation',
  '4. Consent check',
  '5. Sarvam cloning',
  '6. Voice preview',
  '7. Memory setup',
  '8. Save companion',
]

export function CreateCompanionPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')

  // Step 1: Person details
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [preferredLanguage, setPreferredLanguage] = useState('te-IN')
  const [birthYear, setBirthYear] = useState('')
  const [biography, setBiography] = useState('')
  const [lifeNotes, setLifeNotes] = useState('')
  const [isDeceased, setIsDeceased] = useState(false)
  const [isLegacySelf, setIsLegacySelf] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')

  // Step 2 & 3: Voice sample & genuine audio quality check
  const [voiceMode, setVoiceMode] = useState<'cloned_voice' | 'bulbul_preset'>('cloned_voice')
  const [sampleFile, setSampleFile] = useState<File | null>(null)
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('')
  const [quality, setQuality] = useState<QualityMetrics | null>(null)
  const [validatingAudio, setValidatingAudio] = useState(false)

  // Step 4: Consent verification
  const [sampleConsentChecked, setSampleConsentChecked] = useState(false)
  const [authorizerName, setAuthorizerName] = useState('')
  const [authorizerRelation, setAuthorizerRelation] = useState('')
  const [consentScope, setConsentScope] = useState('private_family_companion')
  const [evidenceNote, setEvidenceNote] = useState('')
  const [finalConsentConfirmed, setFinalConsentConfirmed] = useState(false)
  const [accessRule, setAccessRule] = useState('private_owner')

  // Step 5 & 6: Real Sarvam cloning & test preview
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null)
  const [cloningBusy, setCloningBusy] = useState(false)
  const [testPhraseInput, setTestPhraseInput] = useState(
    'Hello, I am glad we can preserve these family stories cleanly.',
  )
  const [testingPhrase, setTestingPhrase] = useState(false)

  // Step 7: Memory setup
  const [draftFacts, setDraftFacts] = useState<DraftFact[]>([])
  const [factTitle, setFactTitle] = useState('')
  const [factCategory, setFactCategory] = useState('childhood')
  const [factProvenance, setFactProvenance] = useState('family_provided')
  const [factContent, setFactContent] = useState('')

  // Step 8: Save
  const [savingCompanion, setSavingCompanion] = useState(false)

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
      if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl)
    }
  }, [photoPreviewUrl, samplePreviewUrl])

  const handlePhotoPick = (file: File | null) => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(file)
    setPhotoPreviewUrl(file ? URL.createObjectURL(file) : '')
  }

  const inspectAudioQuality = async (file: File) => {
    setValidatingAudio(true)
    try {
      const sizeOk = file.size > 0 && file.size <= 25 * 1024 * 1024
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) {
        setQuality({
          durationSec: 0,
          sampleRate: 0,
          channels: 1,
          rms: 0,
          peak: 0,
          sizeOk,
          durationOk: true,
          clarityOk: true,
          status: 'warning',
          note: 'File size checked; browser AudioContext unavailable for waveform decode. Backend validation runs on upload.',
        })
        return
      }
      const ctx = new AudioCtx()
      const buf = await file.arrayBuffer()
      const decoded = await ctx.decodeAudioData(buf)
      const data = decoded.getChannelData(0)
      let sumSq = 0
      let peak = 0
      const stepN = Math.max(1, Math.floor(data.length / 8000))
      let count = 0
      for (let i = 0; i < data.length; i += stepN) {
        const v = Math.abs(data[i])
        sumSq += v * v
        if (v > peak) peak = v
        count++
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0
      const durationSec = decoded.duration
      const durationOk = durationSec >= 5 && durationSec <= 120
      const clarityOk = rms >= 0.004 && peak < 0.995
      await ctx.close()

      const note = !durationOk
        ? `Clip is ${durationSec.toFixed(1)}s. Clean 10-15s recordings yield the best voice cloning consistency.`
        : !clarityOk
          ? rms < 0.004
            ? 'Signal level is very quiet. Upload a clearer speaking recording.'
            : 'Signal shows peak clipping; a clean unclipped recording is recommended.'
          : `Validated ${durationSec.toFixed(1)}s audio at ${decoded.sampleRate} Hz.`

      setQuality({
        durationSec,
        sampleRate: decoded.sampleRate,
        channels: decoded.numberOfChannels,
        rms,
        peak,
        sizeOk,
        durationOk,
        clarityOk,
        status: sizeOk && durationOk && clarityOk ? 'pass' : 'warning',
        note,
      })
    } catch {
      setQuality({
        durationSec: 0,
        sampleRate: 0,
        channels: 1,
        rms: 0,
        peak: 0,
        sizeOk: file.size > 0 && file.size <= 25 * 1024 * 1024,
        durationOk: false,
        clarityOk: false,
        status: 'unreadable',
        note: 'Could not decode audio headers in browser. Ensure file is a valid WAV, MP3, M4A, or OGG.',
      })
    } finally {
      setValidatingAudio(false)
    }
  }

  const handleSamplePick = (file: File | null) => {
    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl)
    setSampleFile(file)
    setSamplePreviewUrl(file ? URL.createObjectURL(file) : '')
    setQuality(null)
    if (file) {
      void inspectAudioQuality(file)
    }
  }

  const handleCreateSarvamVoice = async () => {
    setError('')
    if (!name.trim()) {
      setError('Enter the person name in Step 1 first.')
      setStep(0)
      return
    }
    if (!sampleFile) {
      setError('Upload a reference voice recording in Step 2 first.')
      setStep(1)
      return
    }
    if (!sampleConsentChecked || !finalConsentConfirmed) {
      setError('Complete consent verification in Step 4 before sending voice data to Sarvam.')
      setStep(3)
      return
    }

    setCloningBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', sampleFile)
      fd.append('family_member_name', name.trim())
      fd.append('relationship', relationship.trim())
      fd.append('language_code', preferredLanguage)
      fd.append('consent_granted', 'true')
      fd.append('consent_rights_confirmed', 'true')
      fd.append('consent_speaker_name', authorizerName.trim() || name.trim())
      fd.append('register_with_sarvam', 'true')
      const created = await createVoiceProfile(fd)
      setVoiceProfile(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create Sarvam voice profile.')
    } finally {
      setCloningBusy(false)
    }
  }

  const handleRetrySarvamRegistration = async () => {
    if (!voiceProfile) return
    setCloningBusy(true)
    setError('')
    try {
      const updated = await registerVoiceProfile(voiceProfile.id)
      setVoiceProfile(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice cloning registration failed.')
    } finally {
      setCloningBusy(false)
    }
  }

  const handleGenerateTestPhrase = async () => {
    if (!voiceProfile) return
    setTestingPhrase(true)
    setError('')
    try {
      const updated = await synthesizeVoiceTestPhrase(voiceProfile.id, {
        text: testPhraseInput.trim(),
        language_code: preferredLanguage,
      })
      setVoiceProfile(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to synthesize cloned test phrase.')
    } finally {
      setTestingPhrase(false)
    }
  }

  const handleAddDraftFact = () => {
    setError('')
    if (!factTitle.trim() || !factContent.trim()) {
      setError('Enter both a memory title and content before adding.')
      return
    }
    setDraftFacts((prev) => [
      ...prev,
      {
        title: factTitle.trim(),
        category: factCategory,
        provenance: factProvenance,
        content: factContent.trim(),
      },
    ])
    setFactTitle('')
    setFactContent('')
  }

  const handleSaveCompanion = async () => {
    setError('')
    if (!name.trim()) {
      setStep(0)
      setError('Companion name is required.')
      return
    }
    if (!finalConsentConfirmed) {
      setStep(3)
      setError('Please complete consent verification in Step 4.')
      return
    }
    if (isDeceased && voiceMode === 'cloned_voice' && voiceProfile && !evidenceNote.trim()) {
      setStep(3)
      setError('For deceased family members using a cloned voice, document authorization details in Step 4.')
      return
    }

    setSavingCompanion(true)
    try {
      const fd = new FormData()
      fd.append('name', name.trim())
      fd.append('relationship', relationship.trim())
      fd.append('preferred_language', preferredLanguage)
      fd.append('biography', biography.trim())
      fd.append('birth_year', birthYear.trim())
      fd.append('life_notes', lifeNotes.trim())
      fd.append('is_deceased', String(isDeceased))
      fd.append('is_legacy_self', String(isLegacySelf))
      fd.append('voice_mode', voiceMode)
      if (voiceProfile) {
        fd.append('voice_profile_id', voiceProfile.id)
      }
      fd.append('consent_authorizer_name', authorizerName.trim() || name.trim())
      fd.append('consent_authorizer_relation', authorizerRelation.trim() || (isLegacySelf ? 'Self' : 'Family'))
      fd.append('consent_scope', consentScope)
      fd.append('consent_evidence_note', evidenceNote.trim())
      fd.append('access_rule', accessRule)
      fd.append('consent_confirmed', String(finalConsentConfirmed))
      if (photoFile) {
        fd.append('photo', photoFile)
      }

      const companion = await createCompanion(fd)

      for (const df of draftFacts) {
        await createCompanionFact(companion.id, {
          title: df.title,
          category: df.category,
          provenance: df.provenance,
          content: df.content,
          language_code: preferredLanguage,
        })
      }

      navigate(`/companions/${companion.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save companion.')
    } finally {
      setSavingCompanion(false)
    }
  }

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container space-y-5">
          <ArchiveLabel tone="accent">8-Step Guided Builder</ArchiveLabel>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              Create Voice Companion
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#9AA7BA]">
              Build a dedicated, consent-verified voice identity with real audio validation, Sarvam cloning verification, and isolated memory grounding.
            </p>
          </div>

          <nav aria-label="Creation steps" className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4 lg:grid-cols-8">
            {STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setError('')
                  setStep(idx)
                }}
                aria-current={step === idx ? 'step' : undefined}
                className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-left font-mono-data text-[11px] font-medium transition ${
                  step === idx
                    ? 'border-[#46D9C6] bg-[#182235] text-[#A5F3E5]'
                    : idx < step
                      ? 'border-[#4DD4A5]/45 bg-[#121A29] text-[#4DD4A5]'
                      : 'border-[#243047] bg-[#0D1220] text-[#64748B] hover:border-[#8B7CFF]/50 hover:text-[#9AA7BA]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </section>

      <div className="studio-container mt-8 max-w-4xl space-y-6">
        <ErrorAlert message={error} />

        {/* STEP 0: Person details */}
        {step === 0 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 1 · Person Details &amp; Identity
            </h2>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="c-name" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Full Name *
                </label>
                <input
                  id="c-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Thatha Narayana Rao"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="c-rel" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Relationship
                </label>
                <input
                  id="c-rel"
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g., Grandfather, Mother, Uncle"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="c-lang" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Preferred Spoken Language
                </label>
                <select
                  id="c-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="input-field"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="c-birth" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Birth Year / Generation (Optional)
                </label>
                <input
                  id="c-birth"
                  type="text"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  placeholder="e.g., 1945"
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label htmlFor="c-bio" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Biography &amp; Key Facts
              </label>
              <textarea
                id="c-bio"
                rows={3}
                value={biography}
                onChange={(e) => setBiography(e.target.value)}
                placeholder="Write only factual details shared by them or family (hometown, career, values)..."
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="c-notes" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Personality &amp; Conversation Style Notes
              </label>
              <textarea
                id="c-notes"
                rows={2}
                value={lifeNotes}
                onChange={(e) => setLifeNotes(e.target.value)}
                placeholder="e.g., Gentle storyteller, fond of proverbs and gardening..."
                className="input-field"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5 text-sm">
                <input type="checkbox" checked={isDeceased} onChange={(e) => setIsDeceased(e.target.checked)} className="mt-1" />
                <span>
                  <strong className="block text-[#F4F6FC]">Deceased Loved One Memorial</strong>
                  <span className="text-xs text-[#9AA7BA]">Requires lawful authorization and strict grounded memory guard.</span>
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5 text-sm">
                <input type="checkbox" checked={isLegacySelf} onChange={(e) => setIsLegacySelf(e.target.checked)} className="mt-1" />
                <span>
                  <strong className="block text-[#F4F6FC]">Living Family / Future Legacy Profile</strong>
                  <span className="text-xs text-[#9AA7BA]">Preserve stories and personal wisdom for relatives across distance.</span>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#243047] bg-[#0D1220] p-4">
              <VoiceAvatar id={name || 'new'} name={name || 'Companion'} photoUrl={photoPreviewUrl || null} size="lg" />
              <div className="space-y-1.5">
                <label className="btn-outline cursor-pointer text-xs">
                  <ImagePlus className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                  {photoFile ? `Change Photo (${photoFile.name})` : 'Upload Genuine Photo (Optional)'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handlePhotoPick(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
                <p className="text-xs text-[#64748B]">
                  When omitted, a unique abstract acoustic wave emblem represents this profile.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="button" onClick={() => setStep(1)} className="btn-primary">
                Next: Voice Sample <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: Voice sample upload */}
        {step === 1 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 2 · Voice Mode &amp; Sample Upload
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setVoiceMode('cloned_voice')}
                className={`rounded-xl border p-4 text-left transition ${
                  voiceMode === 'cloned_voice'
                    ? 'border-[#8B7CFF] bg-[#182235]'
                    : 'border-[#243047] bg-[#0D1220] hover:border-[#8B7CFF]/45'
                }`}
              >
                <ArchiveLabel tone="accent">Sarvam Instant Voice Cloning</ArchiveLabel>
                <p className="mt-2 font-display text-base font-semibold text-[#F4F6FC]">
                  Authorized Cloned Voice (Recommended)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#9AA7BA]">
                  Upload an authorized 10-15s clip. Reusable sarvam_voice_id created after quality check &amp; consent.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setVoiceMode('bulbul_preset')}
                className={`rounded-xl border p-4 text-left transition ${
                  voiceMode === 'bulbul_preset'
                    ? 'border-[#46D9C6] bg-[#182235]'
                    : 'border-[#243047] bg-[#0D1220] hover:border-[#46D9C6]/45'
                }`}
              >
                <ArchiveLabel tone="muted">Preset Alternative (Non-Cloned)</ArchiveLabel>
                <p className="mt-2 font-display text-base font-semibold text-[#F4F6FC]">
                  Bulbul AI Narrator Voice
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#9AA7BA]">
                  Use a separately labeled Bulbul preset speaker when no reference voice sample is uploaded.
                </p>
              </button>
            </div>

            {voiceMode === 'cloned_voice' && (
              <div className="space-y-4 rounded-xl border border-[#243047] bg-[#0D1220] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono-data text-xs uppercase tracking-[0.12em] text-[#46D9C6]">
                    Reference Voice Clip (WAV / MP3 / M4A / OGG · 10-15s Optimal)
                  </p>
                  {sampleFile && (
                    <span className="font-mono-data text-xs text-[#9AA7BA]">
                      {sampleFile.name} ({formatBytes(sampleFile.size)})
                    </span>
                  )}
                </div>

                <label className="btn-outline cursor-pointer text-xs">
                  <FileAudio className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                  {sampleFile ? 'Replace Audio Clip' : 'Select Voice Sample File'}
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleSamplePick(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>

                {samplePreviewUrl && (
                  <AudioWaveformPlayer
                    src={samplePreviewUrl}
                    title={`Reference Recording (${sampleFile?.name || 'sample'})`}
                    isAiGenerated={false}
                  />
                )}
              </div>
            )}

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(0)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={() => setStep(2)} className="btn-primary">
                Next: Audio Validation <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Audio quality validation */}
        {step === 2 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 3 · Audio Quality Validation
            </h2>

            {voiceMode === 'bulbul_preset' ? (
              <div className="rounded-xl border border-[#243047] bg-[#0D1220] p-5 text-sm text-[#9AA7BA]">
                Preset Narrator mode does not require a personal reference voice clip. You can proceed straight to Consent &amp; Authorization.
              </div>
            ) : !sampleFile ? (
              <div className="rounded-xl border border-[#FF6B75]/40 bg-[#FF6B75]/10 p-5 text-sm text-[#FF9BA2]">
                No reference recording uploaded yet. Return to Step 2 to pick an audio sample before validation.
              </div>
            ) : validatingAudio ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#243047] bg-[#0D1220] p-5 text-sm text-[#9AA7BA]">
                <Loader2 className="h-4 w-4 animate-spin text-[#46D9C6]" /> Analyzing audio headers &amp; amplitude levels...
              </div>
            ) : quality ? (
              <div className="space-y-4 rounded-xl border border-[#243047] bg-[#0D1220] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ArchiveLabel
                    tone={
                      quality.status === 'pass'
                        ? 'emerald'
                        : quality.status === 'warning'
                          ? 'accent'
                          : 'danger'
                    }
                  >
                    {quality.status === 'pass'
                      ? 'Quality Validation Passed'
                      : quality.status === 'warning'
                        ? 'Accepted with Advisory'
                        : 'Decode Warning'}
                  </ArchiveLabel>
                  <span className="font-mono-data text-xs text-[#9AA7BA]">{sampleFile.name}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-data text-xs">
                  <div className="rounded-lg border border-[#243047] bg-[#121A29] p-3">
                    <p className="text-[#64748B]">Duration</p>
                    <p className="mt-1 text-sm font-semibold text-[#F4F6FC]">
                      {quality.durationSec > 0 ? `${quality.durationSec.toFixed(1)}s` : 'Pending server check'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243047] bg-[#121A29] p-3">
                    <p className="text-[#64748B]">Sample Rate</p>
                    <p className="mt-1 text-sm font-semibold text-[#F4F6FC]">
                      {quality.sampleRate > 0 ? `${quality.sampleRate} Hz` : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243047] bg-[#121A29] p-3">
                    <p className="text-[#64748B]">File Size</p>
                    <p className="mt-1 text-sm font-semibold text-[#4DD4A5]">{formatBytes(sampleFile.size)}</p>
                  </div>
                  <div className="rounded-lg border border-[#243047] bg-[#121A29] p-3">
                    <p className="text-[#64748B]">RMS Signal</p>
                    <p className="mt-1 text-sm font-semibold text-[#46D9C6]">
                      {quality.rms > 0 ? `${(quality.rms * 100).toFixed(1)}%` : '—'}
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#9AA7BA]">{quality.note}</p>
              </div>
            ) : null}

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(1)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={() => setStep(3)} className="btn-primary">
                Next: Consent Verification <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Consent verification */}
        {step === 3 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 4 · Consent &amp; Authorization Verification
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Authorizer Name *
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={authorizerName}
                  onChange={(e) => setAuthorizerName(e.target.value)}
                  placeholder="Your name or the consenting family member"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="auth-rel" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Authorizer Role
                </label>
                <input
                  id="auth-rel"
                  type="text"
                  value={authorizerRelation}
                  onChange={(e) => setAuthorizerRelation(e.target.value)}
                  placeholder="e.g., Grandson, Daughter, Self"
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="auth-scope" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Authorized Scope
                </label>
                <select
                  id="auth-scope"
                  value={consentScope}
                  onChange={(e) => setConsentScope(e.target.value)}
                  className="input-field"
                >
                  <option value="private_family_companion">Private Family Companionship Only</option>
                  <option value="immediate_family_memorial">Immediate Family Memorial</option>
                  <option value="personal_legacy_vault">Personal Future Family Keepsake</option>
                </select>
              </div>

              <div>
                <label htmlFor="auth-access" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Access Rule
                </label>
                <select
                  id="auth-access"
                  value={accessRule}
                  onChange={(e) => setAccessRule(e.target.value)}
                  className="input-field"
                >
                  <option value="private_owner">Private Owner Only</option>
                  <option value="approved_family">Verified Family Contributors</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="auth-ev" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Authorization Note {isDeceased ? '* (Required for deceased memorial voice clone)' : '(Optional)'}
              </label>
              <textarea
                id="auth-ev"
                rows={2}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="Document permission date, verbal/written family consent, or prior recording authorization..."
                className="input-field"
              />
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-[#243047] bg-[#0D1220] p-4 text-sm">
              <input
                type="checkbox"
                checked={sampleConsentChecked}
                onChange={(e) => setSampleConsentChecked(e.target.checked)}
                className="mt-1"
              />
              <span className="text-[#9AA7BA]">
                I confirm I hold explicit permission or lawful family authorization for <strong className="text-[#F4F6FC]">{name || 'this family member'}</strong>&apos;s voice sample and data.
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-lg border border-[#4DD4A5]/35 bg-[#4DD4A5]/5 p-4 text-sm">
              <input
                type="checkbox"
                checked={finalConsentConfirmed}
                onChange={(e) => setFinalConsentConfirmed(e.target.checked)}
                className="mt-1"
              />
              <span className="text-[#9AA7BA]">
                I understand <strong className="text-[#F4F6FC]">AI companions are simulated representations</strong>, generated audio is explicitly marked AI-synthesized, and voice profiles can be revoked anytime.
              </span>
            </label>

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(2)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={() => setStep(4)} className="btn-primary">
                Next: Sarvam Voice Cloning <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Real Sarvam voice cloning */}
        {step === 4 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 5 · Sarvam Instant Voice Cloning
            </h2>

            {voiceMode === 'bulbul_preset' ? (
              <div className="rounded-xl border border-[#46D9C6]/35 bg-[#0D1220] p-5 text-sm text-[#9AA7BA]">
                Using clearly labeled <strong className="text-[#F4F6FC]">Bulbul AI Narrator</strong> preset. No personal voice clone will be created on Sarvam servers.
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-[#243047] bg-[#0D1220] p-5">
                {!voiceProfile ? (
                  <div className="space-y-3">
                    <p className="text-sm leading-relaxed text-[#9AA7BA]">
                      Click below to validate consent and register the reference recording through Sarvam&apos;s <code className="font-mono-data text-[#A5F3E5]">POST /voices/create</code> endpoint. A saved <code className="font-mono-data text-[#A5F3E5]">sarvam_voice_id</code> is created only on genuine API success.
                    </p>
                    <button
                      type="button"
                      disabled={cloningBusy || !sampleFile}
                      onClick={() => void handleCreateSarvamVoice()}
                      className="btn-voice"
                    >
                      {cloningBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      Register Cloned Voice with Sarvam
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <ArchiveLabel
                        tone={
                          voiceProfile.status === 'active'
                            ? 'emerald'
                            : voiceProfile.status === 'failed'
                              ? 'danger'
                              : 'accent'
                        }
                      >
                        Status: {voiceProfile.status}
                      </ArchiveLabel>
                      {voiceProfile.sarvam_voice_id && (
                        <ArchiveLabel tone="voice">
                          voice_id: {voiceProfile.sarvam_voice_id.slice(0, 14)}…
                        </ArchiveLabel>
                      )}
                    </div>

                    {voiceProfile.error_message && (
                      <div className="flex items-start gap-2 rounded-lg border border-[#FF6B75]/45 bg-[#FF6B75]/10 p-3 text-xs text-[#FF9BA2]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{voiceProfile.error_message}</span>
                      </div>
                    )}

                    {voiceProfile.status !== 'active' && (
                      <button
                        type="button"
                        disabled={cloningBusy}
                        onClick={() => void handleRetrySarvamRegistration()}
                        className="btn-outline text-xs"
                      >
                        Retry Sarvam Voice Cloning
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(3)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={() => setStep(5)} className="btn-primary">
                Next: Voice Preview <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: Voice preview */}
        {step === 5 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 6 · Authorized Voice Preview
            </h2>

            {voiceProfile?.status === 'active' ? (
              <div className="space-y-4 rounded-xl border border-[#4DD4A5]/35 bg-[#0D1220] p-5">
                <p className="inline-flex items-center gap-2 text-sm font-medium text-[#4DD4A5]">
                  <CheckCircle2 className="h-4 w-4" /> Verified Sarvam voice ID ready. Test synthesis with a short phrase:
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={testPhraseInput}
                    onChange={(e) => setTestPhraseInput(e.target.value)}
                    className="input-field flex-1 text-xs"
                    aria-label="Test phrase"
                  />
                  <button
                    type="button"
                    disabled={testingPhrase || !testPhraseInput.trim()}
                    onClick={() => void handleGenerateTestPhrase()}
                    className="btn-voice text-xs"
                  >
                    {testingPhrase ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Generate Preview'}
                  </button>
                </div>

                {voiceProfile.test_phrase_audio_url && (
                  <AudioWaveformPlayer
                    src={voiceProfile.test_phrase_audio_url}
                    title="AI Cloned Voice Preview"
                    isAiGenerated={true}
                    providerLabel="Sarvam Instant Voice Cloning"
                  />
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#243047] bg-[#0D1220] p-5 text-sm text-[#9AA7BA]">
                {voiceMode === 'bulbul_preset'
                  ? 'Bulbul AI Narrator preview happens directly during Live Call playback.'
                  : 'Cloned voice preview is available once Step 5 returns an active voice_id from Sarvam.'}
              </div>
            )}

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(4)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={() => setStep(6)} className="btn-primary">
                Next: Memory Setup <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: Memory setup */}
        {step === 6 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 7 · Memory Setup (Isolated Profile Context)
            </h2>

            <div className="grid gap-3 rounded-xl border border-[#243047] bg-[#0D1220] p-4 sm:grid-cols-2">
              <input
                type="text"
                value={factTitle}
                onChange={(e) => setFactTitle(e.target.value)}
                placeholder="Memory title (e.g., Monsoon evenings in Warangal)"
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-2">
                <select value={factCategory} onChange={(e) => setFactCategory(e.target.value)} className="input-field text-xs">
                  <option value="childhood">Childhood</option>
                  <option value="story">Personal Story</option>
                  <option value="tradition">Family Tradition</option>
                  <option value="lesson">Life Advice</option>
                  <option value="saying">Favorite Saying</option>
                  <option value="event">Key Milestone</option>
                </select>
                <select value={factProvenance} onChange={(e) => setFactProvenance(e.target.value)} className="input-field text-xs">
                  <option value="family_provided">Family Provided</option>
                  <option value="original_recording_derived">From Real Audio</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={factContent}
                onChange={(e) => setFactContent(e.target.value)}
                placeholder="Write only real verified details from their life..."
                className="input-field sm:col-span-2"
              />
              <div className="flex justify-end sm:col-span-2">
                <button type="button" onClick={handleAddDraftFact} className="btn-outline text-xs">
                  <Plus className="h-3.5 w-3.5" /> Add Memory Record
                </button>
              </div>
            </div>

            {draftFacts.length > 0 && (
              <ul className="space-y-2.5">
                {draftFacts.map((df, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#243047] bg-[#0D1220] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-2">
                        <ArchiveLabel tone="accent">{df.category}</ArchiveLabel>
                        <ArchiveLabel tone="emerald">{df.provenance}</ArchiveLabel>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#F4F6FC]">{df.title}</h3>
                      <p className="text-xs text-[#9AA7BA]">{df.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftFacts((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-[#9AA7BA] hover:text-[#FF9BA2]"
                      aria-label={`Remove ${df.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-between">
              <button type="button" onClick={() => setStep(5)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button type="button" onClick={() => setStep(7)} className="btn-primary">
                Next: Save Companion <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 7: Save companion */}
        {step === 7 && (
          <div className="surface-card space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#243047] pb-3 font-display text-2xl font-semibold text-[#F4F6FC]">
              Step 8 · Review &amp; Save Companion
            </h2>

            <div className="rounded-xl border border-[#243047] bg-[#0D1220] p-5 space-y-2 text-sm text-[#9AA7BA]">
              <p><strong className="text-[#F4F6FC]">Companion:</strong> {name || '—'} ({relationship || 'Family Member'})</p>
              <p><strong className="text-[#F4F6FC]">Language:</strong> {preferredLanguage}</p>
              <p><strong className="text-[#F4F6FC]">Voice Mode:</strong> {voiceMode} ({voiceProfile?.status || 'none'})</p>
              <p><strong className="text-[#F4F6FC]">Memory Records Queued:</strong> {draftFacts.length}</p>
              <p><strong className="text-[#F4F6FC]">Authorizer:</strong> {authorizerName || name || '—'} · Consent Confirmed</p>
            </div>

            <div className="flex flex-wrap justify-between gap-3 pt-2">
              <button type="button" onClick={() => setStep(6)} className="btn-outline">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button
                type="button"
                disabled={savingCompanion}
                onClick={() => void handleSaveCompanion()}
                className="btn-voice"
              >
                {savingCompanion ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving Profile...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" /> Create Companion Workspace
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
