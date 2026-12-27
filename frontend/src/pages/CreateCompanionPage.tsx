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
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { PageHeader } from '../components/PageHeader'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert } from '../components/StatusBanner'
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

  const [voiceMode, setVoiceMode] = useState<'cloned_voice' | 'bulbul_preset'>('cloned_voice')
  const [sampleFile, setSampleFile] = useState<File | null>(null)
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('')
  const [quality, setQuality] = useState<QualityMetrics | null>(null)
  const [validatingAudio, setValidatingAudio] = useState(false)

  const [sampleConsentChecked, setSampleConsentChecked] = useState(false)
  const [authorizerName, setAuthorizerName] = useState('')
  const [authorizerRelation, setAuthorizerRelation] = useState('')
  const [consentScope, setConsentScope] = useState('private_family_companion')
  const [evidenceNote, setEvidenceNote] = useState('')
  const [finalConsentConfirmed, setFinalConsentConfirmed] = useState(false)
  const [accessRule, setAccessRule] = useState('private_owner')

  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null)
  const [cloningBusy, setCloningBusy] = useState(false)
  const [testPhraseInput, setTestPhraseInput] = useState(
    'Hello, I am glad we can preserve these family stories cleanly.',
  )
  const [testingPhrase, setTestingPhrase] = useState(false)

  const [draftFacts, setDraftFacts] = useState<DraftFact[]>([])
  const [factTitle, setFactTitle] = useState('')
  const [factCategory, setFactCategory] = useState('childhood')
  const [factProvenance, setFactProvenance] = useState('family_provided')
  const [factContent, setFactContent] = useState('')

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
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-shell space-y-8">
        <PageHeader
          eyebrow="New Family Profile"
          title="Add a family member"
          description="Set up an isolated family biography, verify voice consent, validate a reference voice sample, and prepare memories."
        />

        <nav aria-label="Creation steps" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setError('')
                setStep(idx)
              }}
              aria-current={step === idx ? 'step' : undefined}
              className={`min-h-[42px] rounded-lg border px-2.5 py-2 text-left font-sans text-xs transition ${
                step === idx
                  ? 'border-[#35483A] bg-[#35483A] font-medium text-[#FAF9F5]'
                  : idx < step
                    ? 'border-[#A4AD96] bg-[#FAF9F5] text-[#292D28]'
                    : 'border-[#D9D5CA] bg-[#EAE6DC]/60 text-[#77786E] hover:bg-[#FAF9F5] hover:text-[#292D28]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <ErrorAlert message={error} />

        {/* Step 1: Person details */}
        {step === 0 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              1. Person details
            </h2>

            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <PersonIdentity name={name || 'Family Member'} photoUrl={photoPreviewUrl || null} size="xl" />
              <div className="space-y-2">
                <label htmlFor="comp-photo" className="field-label">
                  Personal photograph (optional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="btn-secondary cursor-pointer text-xs">
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    Choose photograph
                    <input
                      id="comp-photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handlePhotoPick(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>
                  {photoFile && (
                    <span className="font-sans text-xs text-[#77786E]">{photoFile.name}</span>
                  )}
                </div>
                <p className="font-sans text-xs text-[#77786E]">
                  Use a real photograph you own. Otherwise, a quiet typographic monogram is shown.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="comp-name" className="field-label">
                  Full or family name *
                </label>
                <input
                  id="comp-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Thatha Narayana"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="comp-rel" className="field-label">
                  Relationship
                </label>
                <input
                  id="comp-rel"
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g., Maternal Grandfather"
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="comp-lang" className="field-label">
                  Primary language
                </label>
                <select
                  id="comp-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="input-field"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="comp-birth" className="field-label">
                  Birth year (optional)
                </label>
                <input
                  id="comp-birth"
                  type="text"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  placeholder="e.g., 1942"
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label htmlFor="comp-bio" className="field-label">
                Biography &amp; life background
              </label>
              <textarea
                id="comp-bio"
                rows={3}
                value={biography}
                onChange={(e) => setBiography(e.target.value)}
                placeholder="Where they grew up, work, cherished routines, and warm memories..."
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="comp-notes" className="field-label">
                Tone &amp; conversation notes
              </label>
              <input
                id="comp-notes"
                type="text"
                value={lifeNotes}
                onChange={(e) => setLifeNotes(e.target.value)}
                placeholder="e.g., Gentle, enjoys reminiscing about village harvests"
                className="input-field"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="stone-panel flex items-start gap-2.5 p-3.5 text-sm text-[#292D28]">
                <input
                  type="checkbox"
                  checked={isDeceased}
                  onChange={(e) => setIsDeceased(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Memorial archive for someone who has passed away{' '}
                  <span className="block font-sans text-xs text-[#77786E]">
                    Requires explicit family authorization documentation
                  </span>
                </span>
              </label>
              <label className="stone-panel flex items-start gap-2.5 p-3.5 text-sm text-[#292D28]">
                <input
                  type="checkbox"
                  checked={isLegacySelf}
                  onChange={(e) => setIsLegacySelf(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Recording for my own future family archive{' '}
                  <span className="block font-sans text-xs text-[#77786E]">
                    Preserves personal messages and stories for loved ones
                  </span>
                </span>
              </label>
            </div>

            <div className="flex justify-end border-t border-[#D9D5CA] pt-4">
              <button
                type="button"
                onClick={() => {
                  if (!name.trim()) {
                    setError('Please enter the person name to continue.')
                    return
                  }
                  setError('')
                  setStep(1)
                }}
                className="btn-primary"
              >
                Next: Voice sample
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Voice sample */}
        {step === 1 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              2. Voice sample &amp; mode
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setVoiceMode('cloned_voice')}
                className={`rounded-lg border p-4 text-left transition ${
                  voiceMode === 'cloned_voice'
                    ? 'border-[#35483A] bg-[#35483A]/5'
                    : 'border-[#D9D5CA] bg-[#FAF9F5] hover:bg-[#EAE6DC]/40'
                }`}
              >
                <p className="font-sans text-sm font-semibold text-[#292D28]">
                  Sarvam Instant Voice Cloning
                </p>
                <p className="mt-1 font-sans text-xs leading-relaxed text-[#77786E]">
                  Upload a clean 10-15 second authorized speaking sample to create a reusable cloned voice profile.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setVoiceMode('bulbul_preset')}
                className={`rounded-lg border p-4 text-left transition ${
                  voiceMode === 'bulbul_preset'
                    ? 'border-[#35483A] bg-[#35483A]/5'
                    : 'border-[#D9D5CA] bg-[#FAF9F5] hover:bg-[#EAE6DC]/40'
                }`}
              >
                <p className="font-sans text-sm font-semibold text-[#292D28]">
                  Bulbul preset narrator
                </p>
                <p className="mt-1 font-sans text-xs leading-relaxed text-[#77786E]">
                  No personal voice sample needed. Uses an explicitly labeled AI narrator for Indian languages.
                </p>
              </button>
            </div>

            {voiceMode === 'cloned_voice' && (
              <div className="stone-panel space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-sans text-sm font-medium text-[#292D28]">
                      Reference voice sample (WAV, MP3, M4A, OGG)
                    </p>
                    <p className="font-sans text-xs text-[#77786E]">
                      Clear solo speech with minimal background room noise works best.
                    </p>
                  </div>
                  <label className="btn-secondary cursor-pointer text-xs">
                    <FileAudio className="h-4 w-4" aria-hidden="true" />
                    Select audio file
                    <input
                      type="file"
                      accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm"
                      onChange={(e) => handleSamplePick(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>
                </div>

                {samplePreviewUrl && (
                  <AudioWaveformPlayer
                    src={samplePreviewUrl}
                    title={sampleFile?.name || 'Uploaded voice sample'}
                    providerLabel={sampleFile ? formatBytes(sampleFile.size) : undefined}
                  />
                )}
              </div>
            )}

            <div className="flex justify-between border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(0)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button type="button" onClick={() => setStep(2)} className="btn-primary">
                Next: Audio validation
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Audio validation */}
        {step === 2 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              3. Audio validation
            </h2>

            {voiceMode === 'bulbul_preset' ? (
              <div className="stone-panel p-5 font-sans text-sm text-[#77786E]">
                Bulbul narrator mode does not require a personal voice sample. Proceed to Consent verification.
              </div>
            ) : !sampleFile ? (
              <div className="rounded-lg border border-[#A66D53]/45 bg-[#A66D53]/10 p-5 font-sans text-sm text-[#7D4730]">
                No reference recording selected yet. Return to Step 2 to pick an audio sample.
              </div>
            ) : validatingAudio ? (
              <div className="stone-panel flex items-center gap-2 p-5 font-sans text-sm text-[#77786E]">
                <Loader2 className="h-4 w-4 animate-spin text-[#35483A]" aria-hidden="true" />
                Decoding audio headers and checking amplitude levels...
              </div>
            ) : quality ? (
              <div className="stone-panel space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ArchiveLabel
                    tone={
                      quality.status === 'pass'
                        ? 'forest'
                        : quality.status === 'warning'
                          ? 'olive'
                          : 'terracotta'
                    }
                  >
                    {quality.status === 'pass'
                      ? 'Quality validation passed'
                      : quality.status === 'warning'
                        ? 'Accepted with advisory'
                        : 'Decode warning'}
                  </ArchiveLabel>
                  <span className="font-sans text-xs text-[#77786E]">{sampleFile.name}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-sans text-xs">
                  <div className="paper-sheet p-3">
                    <p className="text-[#77786E]">Duration</p>
                    <p className="mt-1 text-sm font-medium tabular-nums text-[#292D28]">
                      {quality.durationSec > 0 ? `${quality.durationSec.toFixed(1)}s` : 'Server check'}
                    </p>
                  </div>
                  <div className="paper-sheet p-3">
                    <p className="text-[#77786E]">Sample rate</p>
                    <p className="mt-1 text-sm font-medium tabular-nums text-[#292D28]">
                      {quality.sampleRate > 0 ? `${quality.sampleRate} Hz` : '—'}
                    </p>
                  </div>
                  <div className="paper-sheet p-3">
                    <p className="text-[#77786E]">File size</p>
                    <p className="mt-1 text-sm font-medium tabular-nums text-[#292D28]">
                      {formatBytes(sampleFile.size)}
                    </p>
                  </div>
                  <div className="paper-sheet p-3">
                    <p className="text-[#77786E]">RMS signal</p>
                    <p className="mt-1 text-sm font-medium tabular-nums text-[#292D28]">
                      {quality.rms > 0 ? `${(quality.rms * 100).toFixed(1)}%` : '—'}
                    </p>
                  </div>
                </div>

                <p className="font-sans text-xs leading-relaxed text-[#77786E]">{quality.note}</p>
              </div>
            ) : null}

            <div className="flex justify-between border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(1)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button type="button" onClick={() => setStep(3)} className="btn-primary">
                Next: Consent verification
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Consent check */}
        {step === 3 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              4. Consent &amp; authorization
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="auth-name" className="field-label">
                  Authorizer name *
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
                <label htmlFor="auth-rel" className="field-label">
                  Authorizer role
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
                <label htmlFor="auth-scope" className="field-label">
                  Authorized scope
                </label>
                <select
                  id="auth-scope"
                  value={consentScope}
                  onChange={(e) => setConsentScope(e.target.value)}
                  className="input-field"
                >
                  <option value="private_family_companion">Private family companionship only</option>
                  <option value="immediate_family_memorial">Immediate family memorial</option>
                  <option value="personal_legacy_vault">Personal future family keepsake</option>
                </select>
              </div>

              <div>
                <label htmlFor="auth-access" className="field-label">
                  Access rule
                </label>
                <select
                  id="auth-access"
                  value={accessRule}
                  onChange={(e) => setAccessRule(e.target.value)}
                  className="input-field"
                >
                  <option value="private_owner">Private owner only</option>
                  <option value="approved_family">Verified family contributors</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="auth-ev" className="field-label">
                Authorization note {isDeceased ? '* (Required for memorial voice clone)' : '(Optional)'}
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

            <label className="stone-panel flex items-start gap-3 p-4 font-sans text-sm text-[#292D28]">
              <input
                type="checkbox"
                checked={sampleConsentChecked}
                onChange={(e) => setSampleConsentChecked(e.target.checked)}
                className="mt-1"
              />
              <span>
                I confirm I hold explicit permission or lawful family authorization for{' '}
                <strong>{name || 'this family member'}</strong>&apos;s voice sample and archival records.
              </span>
            </label>

            <label className="stone-panel flex items-start gap-3 p-4 font-sans text-sm text-[#292D28]">
              <input
                type="checkbox"
                checked={finalConsentConfirmed}
                onChange={(e) => setFinalConsentConfirmed(e.target.checked)}
                className="mt-1"
              />
              <span>
                I understand that <strong>AI companions are generated simulations</strong>, all synthesized speech is clearly disclosed, and voice profiles can be revoked anytime.
              </span>
            </label>

            <div className="flex justify-between border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(2)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button type="button" onClick={() => setStep(4)} className="btn-primary">
                Next: Sarvam voice cloning
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 5: Sarvam cloning */}
        {step === 4 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              5. Sarvam Instant Voice Cloning
            </h2>

            {voiceMode === 'bulbul_preset' ? (
              <div className="stone-panel p-5 font-sans text-sm text-[#77786E]">
                Using explicitly labeled <strong className="text-[#292D28]">Bulbul AI narrator</strong> preset. No cloned voice profile will be registered.
              </div>
            ) : (
              <div className="stone-panel space-y-4 p-5">
                {!voiceProfile ? (
                  <div className="space-y-4">
                    <p className="font-sans text-sm leading-relaxed text-[#77786E]">
                      Register this authorized voice sample with Sarvam Instant Voice Cloning. A voice profile ID is saved only after verified API confirmation.
                    </p>
                    <button
                      type="button"
                      disabled={cloningBusy || !sampleFile}
                      onClick={() => void handleCreateSarvamVoice()}
                      className="btn-primary"
                    >
                      {cloningBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : null}
                      Register cloned voice with Sarvam
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <ArchiveLabel
                        tone={
                          voiceProfile.status === 'active'
                            ? 'forest'
                            : voiceProfile.status === 'failed'
                              ? 'terracotta'
                              : 'olive'
                        }
                      >
                        Status: {voiceProfile.status.replace('_', ' ')}
                      </ArchiveLabel>
                      {voiceProfile.sarvam_voice_id && (
                        <ArchiveLabel tone="stone">
                          Voice ID: {voiceProfile.sarvam_voice_id.slice(0, 14)}
                        </ArchiveLabel>
                      )}
                    </div>

                    {voiceProfile.error_message && (
                      <div className="flex items-start gap-2 rounded-lg border border-[#A66D53]/45 bg-[#A66D53]/10 p-3 font-sans text-xs text-[#7D4730]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{voiceProfile.error_message}</span>
                      </div>
                    )}

                    {voiceProfile.status !== 'active' && (
                      <button
                        type="button"
                        disabled={cloningBusy}
                        onClick={() => void handleRetrySarvamRegistration()}
                        className="btn-secondary text-xs"
                      >
                        Retry Sarvam voice cloning
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(3)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button type="button" onClick={() => setStep(5)} className="btn-primary">
                Next: Voice preview
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 6: Voice preview */}
        {step === 5 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              6. Voice preview
            </h2>

            {voiceProfile?.status === 'active' ? (
              <div className="stone-panel space-y-4 p-5">
                <label htmlFor="test-phrase" className="field-label">
                  Preview sentence ({getLanguageLabel(preferredLanguage)})
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="test-phrase"
                    type="text"
                    value={testPhraseInput}
                    onChange={(e) => setTestPhraseInput(e.target.value)}
                    className="input-field flex-1"
                  />
                  <button
                    type="button"
                    disabled={testingPhrase || !testPhraseInput.trim()}
                    onClick={() => void handleGenerateTestPhrase()}
                    className="btn-primary shrink-0"
                  >
                    {testingPhrase ? 'Synthesizing...' : 'Generate preview'}
                  </button>
                </div>

                {voiceProfile.test_phrase_audio_url && (
                  <AudioWaveformPlayer
                    src={voiceProfile.test_phrase_audio_url}
                    title="AI-synthesized voice preview"
                    isAiGenerated
                    providerLabel="Sarvam cloned voice"
                  />
                )}
              </div>
            ) : (
              <div className="stone-panel p-5 font-sans text-sm text-[#77786E]">
                {voiceMode === 'bulbul_preset'
                  ? 'Bulbul preset narrator will speak during live conversations.'
                  : 'Cloned voice preview becomes available after Step 5 confirms an active voice registration.'}
              </div>
            )}

            <div className="flex justify-between border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(4)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button type="button" onClick={() => setStep(6)} className="btn-primary">
                Next: Memory setup
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 7: Memory setup */}
        {step === 6 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              7. Initial family memories (optional)
            </h2>

            <div className="stone-panel space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={factTitle}
                  onChange={(e) => setFactTitle(e.target.value)}
                  placeholder="Memory title"
                  aria-label="Memory title"
                  className="input-field"
                />
                <select
                  value={factCategory}
                  onChange={(e) => setFactCategory(e.target.value)}
                  aria-label="Memory category"
                  className="input-field"
                >
                  <option value="childhood">Childhood</option>
                  <option value="family">Family &amp; home</option>
                  <option value="story">Personal story</option>
                  <option value="tradition">Traditions</option>
                  <option value="advice">Life advice</option>
                </select>
                <select
                  value={factProvenance}
                  onChange={(e) => setFactProvenance(e.target.value)}
                  aria-label="Source provenance"
                  className="input-field"
                >
                  <option value="family_provided">Family written note</option>
                  <option value="verified_recording">Recorded first-hand quote</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={factContent}
                onChange={(e) => setFactContent(e.target.value)}
                placeholder="Write a real story, place, recipe, or habit for grounded conversations..."
                aria-label="Memory details"
                className="input-field"
              />
              <button type="button" onClick={handleAddDraftFact} className="btn-secondary text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add memory note
              </button>
            </div>

            {draftFacts.length > 0 && (
              <ul className="divide-y divide-[#D9D5CA] border-t border-[#D9D5CA]">
                {draftFacts.map((df, i) => (
                  <li key={`${df.title}-${i}`} className="flex items-start justify-between gap-4 py-3">
                    <div>
                      <p className="font-sans text-sm font-medium text-[#292D28]">{df.title}</p>
                      <p className="mt-0.5 font-sans text-xs text-[#77786E]">{df.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftFacts((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label={`Remove ${df.title}`}
                      className="text-[#77786E] hover:text-[#8E3F35]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-between border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(5)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button type="button" onClick={() => setStep(7)} className="btn-primary">
                Next: Review &amp; save
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Step 8: Save companion */}
        {step === 7 && (
          <div className="paper-sheet space-y-6 p-6 sm:p-8">
            <h2 className="border-b border-[#D9D5CA] pb-3 font-editorial text-2xl font-normal text-[#292D28]">
              8. Review and save companion
            </h2>

            <div className="stone-panel space-y-4 p-5 font-sans text-sm">
              <div className="flex items-center gap-4">
                <PersonIdentity name={name || 'Family Member'} photoUrl={photoPreviewUrl || null} size="md" />
                <div>
                  <p className="font-editorial text-2xl text-[#292D28]">{name || 'Unnamed profile'}</p>
                  <p className="text-xs text-[#77786E]">
                    {[relationship, getLanguageLabel(preferredLanguage)].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 border-t border-[#D9D5CA] pt-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[#77786E]">Voice setup</span>
                  <p className="mt-0.5 font-medium text-[#292D28]">
                    {voiceMode === 'bulbul_preset'
                      ? 'Bulbul AI narrator'
                      : voiceProfile?.status === 'active'
                        ? 'Sarvam cloned voice ready'
                        : voiceProfile
                          ? `Registered (${voiceProfile.status})`
                          : 'No cloned voice uploaded yet'}
                  </p>
                </div>
                <div>
                  <span className="text-[#77786E]">Consent status</span>
                  <p className="mt-0.5 font-medium text-[#292D28]">
                    {finalConsentConfirmed ? 'Confirmed' : 'Pending verification in Step 4'}
                  </p>
                </div>
                <div>
                  <span className="text-[#77786E]">Initial memory notes</span>
                  <p className="mt-0.5 font-medium text-[#292D28]">{draftFacts.length} notes queued</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-3 border-t border-[#D9D5CA] pt-4">
              <button type="button" onClick={() => setStep(6)} className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                disabled={savingCompanion}
                onClick={() => void handleSaveCompanion()}
                className="btn-primary"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {savingCompanion ? 'Saving profile...' : 'Save family companion'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
