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
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

interface DraftFact {
  title: string
  category: string
  provenance: string
  content: string
}

const STEPS = [
  '1. Person Details',
  '2. Voice Sample',
  '3. Voice Cloning',
  '4. Add Memories',
  '5. Consent & Rights',
  '6. Review & Save',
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

  // Step 2 & 3: Voice sample & real Sarvam cloning
  const [voiceMode, setVoiceMode] = useState<'cloned_voice' | 'bulbul_preset'>('cloned_voice')
  const [sampleFile, setSampleFile] = useState<File | null>(null)
  const [samplePreviewUrl, setSamplePreviewUrl] = useState('')
  const [sampleConsentChecked, setSampleConsentChecked] = useState(false)
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null)
  const [cloningBusy, setCloningBusy] = useState(false)
  const [testPhraseInput, setTestPhraseInput] = useState(
    'Namaste, I am grateful we can preserve these family stories together.',
  )
  const [testingPhrase, setTestingPhrase] = useState(false)

  // Step 4: Initial structured memories
  const [draftFacts, setDraftFacts] = useState<DraftFact[]>([])
  const [factTitle, setFactTitle] = useState('')
  const [factCategory, setFactCategory] = useState('childhood')
  const [factProvenance, setFactProvenance] = useState('family_provided')
  const [factContent, setFactContent] = useState('')

  // Step 5: Documented authorization & governance
  const [authorizerName, setAuthorizerName] = useState('')
  const [authorizerRelation, setAuthorizerRelation] = useState('')
  const [consentScope, setConsentScope] = useState('private_family_companion')
  const [evidenceNote, setEvidenceNote] = useState('')
  const [finalConsentConfirmed, setFinalConsentConfirmed] = useState(false)
  const [accessRule, setAccessRule] = useState('private_owner')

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

  const handleSamplePick = (file: File | null) => {
    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl)
    setSampleFile(file)
    setSamplePreviewUrl(file ? URL.createObjectURL(file) : '')
  }

  const handleCreateSarvamVoice = async () => {
    setError('')
    if (!name.trim()) {
      setError('Enter the person name in Step 1 first.')
      return
    }
    if (!sampleFile) {
      setError('Choose a clean 10–15 second reference recording first.')
      return
    }
    if (!sampleConsentChecked) {
      setError('Confirm explicit permission to upload and clone this voice.')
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
      setError('Enter both a memory title and story content before adding.')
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
      setStep(4)
      setError('Please complete consent & authorization confirmation in Step 5.')
      return
    }
    if (isDeceased && voiceMode === 'cloned_voice' && voiceProfile && !evidenceNote.trim()) {
      setStep(4)
      setError('For deceased family members using a cloned voice, document lawful family authorization details in Step 5.')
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
      setError(err instanceof Error ? err.message : 'Unable to save family companion.')
    } finally {
      setSavingCompanion(false)
    }
  }

  return (
    <div>
      {/* Band 1: Deep Walnut Studio Wizard Header */}
      <section className="band-walnut archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 space-y-5">
          <ArchiveLabel tone="dark">Module II · Guided Voice Companion Builder</ArchiveLabel>
          <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
            Create a Family Voice Companion
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-ivory/90 sm:text-base">
            Preserve someone&apos;s voice and personal memories responsibly inside their own isolated sanctuary—with documented consent, clean voice testing, and clear AI recreation boundaries.
          </p>

          <nav aria-label="Creation steps" className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-3 lg:grid-cols-6">
            {STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setError('')
                  setStep(idx)
                }}
                className={`min-h-[44px] rounded-sm border px-3 py-2 text-left font-sans text-xs font-medium transition ${
                  step === idx
                    ? 'border-brass bg-brass font-semibold text-midnight shadow-soft'
                    : idx < step
                      ? 'border-olive/60 bg-deepforest text-warmwhite'
                      : 'border-brass/30 bg-midnight/60 text-ivory/80 hover:border-brass/60'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </section>

      {/* Band 2: Warm Ivory Step Content */}
      <section className="band-ivory py-12">
        <div className="archive-container max-w-4xl space-y-6">
          <ErrorAlert message={error} />

          {step === 0 && (
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-3xl font-semibold text-ink">Step 1: Person Details</h2>
                <p className="text-xs text-ink-muted">Every profile has its own private memory context and voice settings.</p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="comp-name" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Person&apos;s Name *
                  </label>
                  <input id="comp-name" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Thatha Rao" className="input-field" />
                </div>

                <div>
                  <label htmlFor="comp-rel" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Relationship
                  </label>
                  <input id="comp-rel" type="text" value={relationship} onChange={(e) => setRelationship(e.target.value)} placeholder="e.g., Grandfather, Mother" className="input-field" />
                </div>

                <div>
                  <label htmlFor="comp-lang" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Preferred Language
                  </label>
                  <select id="comp-lang" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} className="input-field">
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>{l.label} ({l.nativeName})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="comp-birth" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Birth Year / Era (Optional)
                  </label>
                  <input id="comp-birth" type="text" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} placeholder="e.g., 1942" className="input-field" />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="comp-bio" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Biography &amp; Warmth (Optional)
                  </label>
                  <textarea id="comp-bio" rows={3} value={biography} onChange={(e) => setBiography(e.target.value)} placeholder="Where they grew up, what they loved, how family remembers their voice..." className="input-field font-body" />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="comp-life" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Key Life Details &amp; Family Context (Optional)
                  </label>
                  <textarea id="comp-life" rows={2} value={lifeNotes} onChange={(e) => setLifeNotes(e.target.value)} placeholder="Careers, hometowns, beloved songs, traditions..." className="input-field font-body" />
                </div>

                <div className="sm:col-span-2">
                  <label className="flex min-w-0 cursor-pointer items-center gap-4 rounded-sm border-2 border-dashed border-inputborder bg-ivory/60 p-4 font-sans text-sm transition hover:border-terracotta-dark">
                    {photoPreviewUrl ? (
                      <img src={photoPreviewUrl} alt="Selected family preview" className="h-14 w-14 rounded-sm object-cover" />
                    ) : (
                      <ImagePlus className="h-6 w-6 shrink-0 text-terracotta-dark" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">
                        {photoFile ? photoFile.name : 'Upload an authentic family photograph (optional, JPG/PNG/WEBP)'}
                      </p>
                      <p className="text-xs text-ink-muted">Only real uploaded photos appear on profiles; we never invent people portraits.</p>
                    </div>
                    <input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" onChange={(e) => handlePhotoPick(e.target.files?.[0] ?? null)} className="sr-only" />
                  </label>
                </div>

                <div className="space-y-3 rounded-sm border border-warmborder bg-linen/55 p-4 text-sm sm:col-span-2">
                  <label className="flex items-start gap-2.5">
                    <input type="checkbox" checked={isDeceased} onChange={(e) => setIsDeceased(e.target.checked)} className="mt-1 h-4 w-4" />
                    <span>
                      <strong>Memorial Companion (Loved one has passed away):</strong> Enables explicit ethical memorial disclosures and requires lawful family/prior authorization notes before cloning.
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5">
                    <input type="checkbox" checked={isLegacySelf} onChange={(e) => setIsLegacySelf(e.target.checked)} className="mt-1 h-4 w-4" />
                    <span>
                      <strong>Self-Authored Digital Legacy:</strong> Creating my own voice &amp; memory archive for future family generations.
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-3xl font-semibold text-ink">Step 2: Voice Mode &amp; Sample Upload</h2>
                <p className="text-xs text-ink-muted">Sarvam Instant Voice Cloning uses a clean 10–15 second single-speaker recording (minimum 5 seconds).</p>
              </div>

              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="sr-only">Voice synthesis method</legend>
                <label className={`flex items-start gap-3 rounded-sm border p-4 cursor-pointer transition ${voiceMode === 'cloned_voice' ? 'border-terracotta-dark bg-brass-soft/55' : 'border-warmborder bg-paper'}`}>
                  <input type="radio" name="wizVoiceMode" checked={voiceMode === 'cloned_voice'} onChange={() => setVoiceMode('cloned_voice')} className="mt-1" />
                  <div>
                    <p className="font-sans font-semibold text-ink">Consented Voice Clone (Sarvam IVC Beta)</p>
                    <p className="mt-0.5 text-xs text-ink-muted">Registers a persistent Sarvam `voice_id` from an authorized reference clip.</p>
                  </div>
                </label>
                <label className={`flex items-start gap-3 rounded-sm border p-4 cursor-pointer transition ${voiceMode === 'bulbul_preset' ? 'border-terracotta-dark bg-brass-soft/55' : 'border-warmborder bg-paper'}`}>
                  <input type="radio" name="wizVoiceMode" checked={voiceMode === 'bulbul_preset'} onChange={() => setVoiceMode('bulbul_preset')} className="mt-1" />
                  <div>
                    <p className="font-sans font-semibold text-ink">Bulbul Preset Narrator (Non-Cloned)</p>
                    <p className="mt-0.5 text-xs text-ink-muted">Uses a clearly labeled standard Sarvam AI narrator without personal voice cloning.</p>
                  </div>
                </label>
              </fieldset>

              {voiceMode === 'cloned_voice' && (
                <div className="space-y-4">
                  <label className="correspondence-paper flex cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed border-inputborder p-8 text-center transition hover:border-terracotta-dark">
                    <FileAudio className="h-7 w-7 text-terracotta-dark" aria-hidden="true" />
                    <div>
                      <p className="font-serif text-2xl font-semibold text-ink">
                        {sampleFile ? sampleFile.name : 'Drop or select reference voice recording'}
                      </p>
                      <p className="font-sans text-xs text-ink-muted">
                        10–15 seconds ideal (5s min) · WAV, MP3, WebM, M4A, OGG, FLAC ·{' '}
                        {sampleFile ? formatBytes(sampleFile.size) : 'Quiet single speaker'}
                      </p>
                    </div>
                    <input type="file" accept="audio/*,.wav,.mp3,.webm,.m4a,.ogg,.flac" onChange={(e) => handleSamplePick(e.target.files?.[0] ?? null)} className="sr-only" />
                  </label>

                  {samplePreviewUrl && (
                    <AudioWaveformPlayer src={samplePreviewUrl} title="Uploaded Voice Sample Preview" />
                  )}

                  <label className="flex items-start gap-2.5 rounded-sm border border-warmborder bg-linen/50 p-4 text-sm">
                    <input type="checkbox" checked={sampleConsentChecked} onChange={(e) => setSampleConsentChecked(e.target.checked)} className="mt-1 h-4 w-4" />
                    <span>
                      I confirm the speaker (or lawful family guardian if deceased) authorized uploading and cloning this recording privately, and I understand generated speech is always an AI recreation.
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-3xl font-semibold text-ink">Step 3: Sarvam Voice Cloning &amp; Test Phrase</h2>
                <p className="text-xs text-ink-muted">Voice cloning calls `POST /voices/create` and tests output with `POST /voices/clone`.</p>
              </div>

              {voiceMode === 'bulbul_preset' ? (
                <div className="rounded-sm border border-warmborder bg-linen/55 p-5 text-sm text-ink">
                  You chose <strong>Bulbul Preset Narrator</strong> (non-cloned AI voice). You can proceed directly to Step 4 to add family memories.
                </div>
              ) : (
                <div className="space-y-5">
                  {!voiceProfile ? (
                    <div className="space-y-4 rounded-sm border border-warmborder bg-linen/55 p-6">
                      <p className="text-sm text-ink">
                        Ready to save consent metadata and register <strong>{sampleFile?.name || 'the voice sample'}</strong> with Sarvam Content Studio (`POST /voices/create`).
                      </p>
                      <button type="button" onClick={() => void handleCreateSarvamVoice()} disabled={cloningBusy} className="btn-primary">
                        {cloningBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                        {cloningBusy ? 'Creating Voice Profile...' : 'Create Voice Profile in Sarvam'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-sm border border-brass/50 bg-ivory p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <ArchiveLabel tone={voiceProfile.status === 'active' ? 'olive' : voiceProfile.status === 'failed' ? 'burgundy' : 'brass'}>
                          {voiceProfile.status === 'active'
                            ? `Active Voice ID: ${voiceProfile.sarvam_voice_id}`
                            : voiceProfile.status === 'failed'
                              ? 'Registration Failed'
                              : 'Consent Saved · Pending SARVAM_API_KEY'}
                        </ArchiveLabel>
                        {voiceProfile.sample_duration_seconds && (
                          <span className="font-sans text-xs tabular-nums text-ink-muted">
                            Duration: {voiceProfile.sample_duration_seconds}s
                          </span>
                        )}
                      </div>

                      {voiceProfile.sample_quality_note && (
                        <p className="text-xs text-ink-muted">{voiceProfile.sample_quality_note}</p>
                      )}
                      {voiceProfile.error_message && (
                        <p className="rounded-sm border border-burgundy/40 bg-burgundy-soft p-3 text-xs text-burgundy-dark">
                          {voiceProfile.error_message}
                        </p>
                      )}

                      {voiceProfile.status !== 'active' && (
                        <button type="button" onClick={() => void handleRetrySarvamRegistration()} disabled={cloningBusy} className="btn-outline text-xs">
                          Retry Sarvam Voice Creation
                        </button>
                      )}

                      <div className="space-y-3 border-t border-warmborder pt-4">
                        <label htmlFor="wiz-test-phrase" className="block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                          Synthesize Test Phrase (`POST /voices/clone`)
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input id="wiz-test-phrase" type="text" value={testPhraseInput} onChange={(e) => setTestPhraseInput(e.target.value)} className="input-field flex-1" />
                          <button type="button" onClick={() => void handleGenerateTestPhrase()} disabled={testingPhrase || voiceProfile.status !== 'active'} className="btn-forest shrink-0">
                            {testingPhrase ? 'Synthesizing...' : 'Generate Test Phrase'}
                          </button>
                        </div>
                        {voiceProfile.test_phrase_audio_url && (
                          <AudioWaveformPlayer
                            src={voiceProfile.test_phrase_audio_url}
                            title="Cloned Voice Test Phrase"
                            isAiGenerated={true}
                            providerLabel="Sarvam IVC Test"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-3xl font-semibold text-ink">Step 4: Add Initial Family Memories</h2>
                <p className="text-xs text-ink-muted">Stored strictly under this person&apos;s isolated archive. Never invented or mixed with other profiles.</p>
              </div>

              <div className="grid gap-3 rounded-sm border border-warmborder bg-linen/50 p-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="fact-title" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Memory Title</label>
                  <input id="fact-title" type="text" value={factTitle} onChange={(e) => setFactTitle(e.target.value)} placeholder="e.g., Sunday Mango Garden" className="input-field" />
                </div>
                <div>
                  <label htmlFor="fact-cat" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Category</label>
                  <select id="fact-cat" value={factCategory} onChange={(e) => setFactCategory(e.target.value)} className="input-field">
                    <option value="childhood">Childhood Experience</option>
                    <option value="story">Personal Story</option>
                    <option value="tradition">Family Tradition / Recipe</option>
                    <option value="lesson">Life Lesson</option>
                    <option value="saying">Favorite Saying</option>
                    <option value="hobby">Hobby / Interest</option>
                    <option value="relationship">Family Relationship</option>
                    <option value="fact">Verified Fact</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="fact-prov" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Information Provenance</label>
                  <select id="fact-prov" value={factProvenance} onChange={(e) => setFactProvenance(e.target.value)} className="input-field">
                    <option value="family_provided">Family-Provided Story</option>
                    <option value="verified_fact">Verified Historical Fact</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="fact-content" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Memory Content</label>
                  <textarea id="fact-content" rows={3} value={factContent} onChange={(e) => setFactContent(e.target.value)} placeholder="Share real facts, details, quotes, or recipes..." className="input-field font-body" />
                </div>
                <div className="sm:col-span-2">
                  <button type="button" onClick={handleAddDraftFact} className="btn-outline">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Queue Memory Entry ({draftFacts.length})
                  </button>
                </div>
              </div>

              {draftFacts.length > 0 && (
                <ul className="space-y-2.5">
                  {draftFacts.map((df, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 rounded-sm border border-warmborder bg-paper p-4">
                      <div>
                        <ArchiveLabel tone="brass">{df.category}</ArchiveLabel>
                        <p className="mt-1 font-serif text-lg font-semibold text-ink">{df.title}</p>
                        <p className="text-xs text-ink-muted">{df.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftFacts((prev) => prev.filter((_, idx) => idx !== i))}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-sm text-ink-muted hover:text-burgundy-dark"
                        aria-label={`Remove ${df.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-3xl font-semibold text-ink">Step 5: Documented Consent &amp; Ethical Governance</h2>
                <p className="text-xs text-ink-muted">Record who authorized this companion profile, usage scope, and access controls.</p>
              </div>

              {isDeceased && (
                <div className="flex items-start gap-3 rounded-sm border border-brass-dark/45 bg-brass-soft p-4 text-xs leading-relaxed text-walnut">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-dark" aria-hidden="true" />
                  <div>
                    <strong>Memorial Companion Safeguard:</strong> Because this companion honors someone who has passed away, generated speech will always carry explicit disclosure that it is an AI memory recreation—never claiming the deceased person is alive or conscious.
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cons-auth-name" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Authorizing Person Name
                  </label>
                  <input id="cons-auth-name" type="text" value={authorizerName} onChange={(e) => setAuthorizerName(e.target.value)} placeholder={name || 'Speaker / Family Representative'} className="input-field" />
                </div>

                <div>
                  <label htmlFor="cons-auth-rel" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Relationship to Speaker
                  </label>
                  <input id="cons-auth-rel" type="text" value={authorizerRelation} onChange={(e) => setAuthorizerRelation(e.target.value)} placeholder="Self / Son / Granddaughter / Estate Holder" className="input-field" />
                </div>

                <div>
                  <label htmlFor="cons-scope" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Intended Usage Scope
                  </label>
                  <select id="cons-scope" value={consentScope} onChange={(e) => setConsentScope(e.target.value)} className="input-field">
                    <option value="private_family_companion">Private family storytelling &amp; calls only</option>
                    <option value="digital_legacy_milestone">Future family milestone keepsake messages</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="cons-access" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Access Control Rule
                  </label>
                  <select id="cons-access" value={accessRule} onChange={(e) => setAccessRule(e.target.value)} className="input-field">
                    <option value="private_owner">Private to family archive owner</option>
                    <option value="authorized_family">Shared with authorized immediate family</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cons-evidence" className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Authorization / Prior Consent Record {isDeceased ? '(Required for Deceased Cloned Voice)' : '(Optional Note)'}
                  </label>
                  <textarea id="cons-evidence" rows={2} value={evidenceNote} onChange={(e) => setEvidenceNote(e.target.value)} placeholder="Document speaker permission, family agreement, or legal authorization details..." className="input-field font-body" />
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-sm border border-warmborder bg-olive-soft/75 p-4 text-sm">
                <input type="checkbox" checked={finalConsentConfirmed} onChange={(e) => setFinalConsentConfirmed(e.target.checked)} className="mt-1 h-4 w-4" />
                <span>
                  Speaker or family permission is approved, private archive privacy is understood, and all generated calls will be clearly marked as AI-generated speech.
                </span>
              </label>
            </div>
          )}

          {step === 5 && (
            <div className="memoir-sheet space-y-6 p-6 sm:p-8">
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-3xl font-semibold text-ink">Step 6: Review &amp; Save Companion</h2>
                <p className="text-xs text-ink-muted">Verify profile summary before adding to your Family Voice Library.</p>
              </div>

              <dl className="divide-y divide-warmborder font-sans text-sm">
                <div className="flex justify-between py-2.5">
                  <dt className="text-ink-muted">Name &amp; Relationship</dt>
                  <dd className="font-semibold text-ink">{name || '—'} {relationship ? `(${relationship})` : ''}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-ink-muted">Preferred Language</dt>
                  <dd className="font-semibold text-ink">{preferredLanguage}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-ink-muted">Voice Mode</dt>
                  <dd className="font-semibold text-ink">{voiceMode === 'cloned_voice' ? (voiceProfile ? `Consented Clone (${voiceProfile.status})` : 'Cloned Voice (No Sample Linked)') : 'Bulbul Preset Narrator'}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-ink-muted">Queued Initial Memories</dt>
                  <dd className="font-semibold text-ink">{draftFacts.length} items</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-ink-muted">Authorization</dt>
                  <dd className="font-semibold text-deepforest">{finalConsentConfirmed ? 'Confirmed' : 'Pending Step 5'}</dd>
                </div>
              </dl>

              <button type="button" onClick={() => void handleSaveCompanion()} disabled={savingCompanion} className="btn-primary w-full">
                {savingCompanion ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                {savingCompanion ? 'Saving Companion Profile...' : 'Save Companion to Family Library'}
              </button>
            </div>
          )}

          {/* Step Navigation Footer */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="btn-outline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Previous Step
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError('')
                  if (step === 0 && !name.trim()) {
                    setError('Please enter a name before continuing.')
                    return
                  }
                  setStep((s) => Math.min(STEPS.length - 1, s + 1))
                }}
                className="btn-forest"
              >
                Continue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-deepforest">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Consent-gated · Strictly isolated memory
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
