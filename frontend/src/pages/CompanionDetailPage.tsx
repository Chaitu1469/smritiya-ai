import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  History,
  ImagePlus,
  Loader2,
  Mic,
  PhoneCall,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react'
import {
  createCompanionFact,
  createCompanionFactWithPhoto,
  createVoiceProfile,
  deleteCompanionFact,
  deleteVoiceProfile,
  fetchCompanion,
  fetchCompanionFacts,
  fetchConversations,
  fetchMemories,
  fetchVoiceProfiles,
  registerVoiceProfile,
  synthesizeVoiceTestPhrase,
  updateCompanion,
  updateCompanionFact,
} from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { Companion, CompanionFact, Conversation, Memory, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConsentModal } from '../components/ConsentModal'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function CompanionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [companion, setCompanion] = useState<Companion | null>(null)
  const [facts, setFacts] = useState<CompanionFact[]>([])
  const [audioMemories, setAudioMemories] = useState<Memory[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [factCategoryFilter, setFactCategoryFilter] = useState('all')
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState('story')
  const [newProvenance, setNewProvenance] = useState('family_provided')
  const [newDate, setNewDate] = useState('')
  const [newContent, setNewContent] = useState('')
  const [newPhoto, setNewPhoto] = useState<File | null>(null)
  const [savingFact, setSavingFact] = useState(false)

  const [newVoiceSample, setNewVoiceSample] = useState<File | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [testPhrase, setTestPhrase] = useState(
    'Hello beta, I remember sitting on our porch listening to the evening rain.',
  )

  const loadWorkspace = async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const [comp, fList, mList, cList, vpList] = await Promise.all([
        fetchCompanion(id),
        fetchCompanionFacts(id),
        fetchMemories({ companion_id: id }),
        fetchConversations({ companion_id: id }),
        fetchVoiceProfiles(id),
      ])
      setCompanion(comp)
      setFacts(fList)
      setAudioMemories(mList)
      setConversations(cList)
      setVoiceProfile(
        vpList.find((v) => v.id === comp.voice_profile_id) || vpList[0] || null,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load companion sanctuary.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadWorkspace()
  }, [id])

  const handleAddFact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id) return
    setError('')
    if (!newTitle.trim() || !newContent.trim()) {
      setError('Enter both memory title and content.')
      return
    }
    setSavingFact(true)
    try {
      let created: CompanionFact
      if (newPhoto) {
        const fd = new FormData()
        fd.append('title', newTitle.trim())
        fd.append('content', newContent.trim())
        fd.append('category', newCategory)
        fd.append('provenance', newProvenance)
        fd.append('language_code', companion?.preferred_language || 'en-IN')
        fd.append('important_date', newDate.trim())
        fd.append('photo', newPhoto)
        created = await createCompanionFactWithPhoto(id, fd)
      } else {
        created = await createCompanionFact(id, {
          title: newTitle.trim(),
          category: newCategory,
          provenance: newProvenance,
          content: newContent.trim(),
          language_code: companion?.preferred_language || 'en-IN',
          important_date: newDate.trim(),
        })
      }
      setFacts((prev) => [created, ...prev])
      setNewTitle('')
      setNewContent('')
      setNewDate('')
      setNewPhoto(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save memory.')
    } finally {
      setSavingFact(false)
    }
  }

  const handleToggleFactFavorite = async (fact: CompanionFact) => {
    if (!id) return
    const updated = await updateCompanionFact(id, fact.id, { is_favorite: !fact.is_favorite })
    setFacts((prev) => prev.map((item) => (item.id === fact.id ? updated : item)))
  }

  const handleDeleteFact = async (factId: string) => {
    if (!id) return
    await deleteCompanionFact(id, factId)
    setFacts((prev) => prev.filter((item) => item.id !== factId))
  }

  const handleConfirmVoiceSample = async (details: {
    speakerName: string
    rightsConfirmed: boolean
  }) => {
    setConsentOpen(false)
    if (!newVoiceSample || !companion) return
    setVoiceBusy(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', newVoiceSample)
      fd.append('companion_id', companion.id)
      fd.append('family_member_name', companion.name)
      fd.append('relationship', companion.relationship)
      fd.append('language_code', companion.preferred_language)
      fd.append('consent_granted', 'true')
      fd.append('consent_rights_confirmed', String(details.rightsConfirmed))
      fd.append('consent_speaker_name', details.speakerName)
      fd.append('register_with_sarvam', 'true')
      const created = await createVoiceProfile(fd)
      setVoiceProfile(created)
      setCompanion((prev) =>
        prev
          ? {
              ...prev,
              voice_profile_id: created.id,
              voice_mode: 'cloned_voice',
              voice_status: created.status,
              sarvam_voice_id: created.sarvam_voice_id,
            }
          : prev,
      )
      setNewVoiceSample(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice cloning registration failed.')
    } finally {
      setVoiceBusy(false)
    }
  }

  const handleVoiceModeSwitch = async (mode: 'cloned_voice' | 'bulbul_preset') => {
    if (!companion) return
    const updated = await updateCompanion(companion.id, { voice_mode: mode })
    setCompanion(updated)
  }

  const handleSynthesizeTest = async () => {
    if (!voiceProfile) return
    setVoiceBusy(true)
    setError('')
    try {
      const updated = await synthesizeVoiceTestPhrase(voiceProfile.id, {
        text: testPhrase.trim(),
        language_code: companion?.preferred_language || voiceProfile.language_code,
      })
      setVoiceProfile(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test phrase synthesis failed.')
    } finally {
      setVoiceBusy(false)
    }
  }

  const handleRevokeVoice = async () => {
    if (!voiceProfile) return
    if (!window.confirm('Revoke voice consent and delete cloned voice from Sarvam permanently?')) return
    await deleteVoiceProfile(voiceProfile.id)
    setVoiceProfile(null)
    setCompanion((prev) =>
      prev ? { ...prev, voice_profile_id: null, voice_status: 'none', sarvam_voice_id: '' } : prev,
    )
  }

  if (loading) {
    return (
      <section className="band-ivory py-12">
        <div className="archive-container">
          <div className="memoir-sheet space-y-4 p-8" role="status" aria-label="Loading profile">
            <div className="skeleton-warm h-6 w-44 rounded-sm" />
            <div className="skeleton-warm h-10 w-2/3 rounded-sm" />
          </div>
        </div>
      </section>
    )
  }

  if (!companion) {
    return (
      <section className="band-ivory py-12">
        <div className="archive-container space-y-4">
          <ErrorAlert message={error || 'Companion not found.'} />
          <Link to="/" className="btn-outline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Family Library
          </Link>
        </div>
      </section>
    )
  }

  const visibleFacts =
    factCategoryFilter === 'all'
      ? facts
      : facts.filter((f) => f.category === factCategoryFilter)

  return (
    <div>
      {/* Band 1: Deep Forest Companion Monograph Masthead */}
      <section className="band-forest archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link to="/" className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-xs font-medium uppercase tracking-[0.16em] text-brass-soft hover:text-warmwhite">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Family Voice Library
            </Link>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate(`/record?companion=${companion.id}`)}
                className="btn-outline-light"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                Record Audio Story
              </button>
              <Link to={`/call/${companion.id}`} className="btn-brass">
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                Start Live Voice Call
              </Link>
            </div>
          </div>

          <div className="grid items-center gap-6 border-t border-brass/25 pt-5 lg:grid-cols-12">
            <div className="flex items-start gap-5 lg:col-span-8">
              {companion.photo_url ? (
                <img
                  src={companion.photo_url}
                  alt={`${companion.name} portrait`}
                  className="h-24 w-24 shrink-0 rounded-sm border border-brass/50 object-cover shadow-exhibition sm:h-28 sm:w-28"
                />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-sm border border-brass/50 bg-walnut font-serif text-3xl font-semibold text-brass-soft">
                  {companion.name.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <ArchiveLabel tone="dark">
                    AI-Generated Memory Companion · Private Sanctuary
                  </ArchiveLabel>
                  {companion.is_deceased && (
                    <ArchiveLabel tone="burgundy">Memorial Keepsake</ArchiveLabel>
                  )}
                </div>
                <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
                  {companion.name}
                </h1>
                <p className="font-sans text-xs text-ivory/85">
                  {[
                    companion.relationship,
                    getLanguageLabel(companion.preferred_language),
                    companion.birth_year ? `Born ${companion.birth_year}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {companion.biography && (
                  <p className="max-w-2xl text-sm leading-relaxed text-ivory/90">
                    {companion.biography}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-md border border-brass/35 bg-midnight/85 p-4 text-xs text-ivory lg:col-span-4">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-brass-soft">
                Ethical Memory Grounding
              </p>
              <p className="mt-1.5 leading-relaxed text-ivory/85">
                {companion.is_deceased
                  ? `${companion.name} has passed away. Conversations draw strictly from preserved records below and never claim consciousness or real-world presence.`
                  : `Replies use only ${companion.name}'s isolated memories without mixing other family profiles.`}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Isolated Memory Collection + Voice Profile Governance */}
      <section className="band-ivory py-12">
        <div className="archive-container space-y-8">
          <ErrorAlert message={error} />

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left: Isolated Companion Memory Vault & Facts */}
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-warmborder pb-3">
                <div>
                  <h2 className="font-serif text-3xl font-semibold text-ink">
                    Preserved Memories ({facts.length})
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Isolated knowledge base strictly belonging to {companion.name}.
                  </p>
                </div>
                <select
                  value={factCategoryFilter}
                  onChange={(e) => setFactCategoryFilter(e.target.value)}
                  className="input-field w-auto py-2 text-xs"
                  aria-label="Filter companion memories by category"
                >
                  <option value="all">All Categories</option>
                  <option value="childhood">Childhood</option>
                  <option value="story">Stories</option>
                  <option value="tradition">Traditions &amp; Recipes</option>
                  <option value="lesson">Life Lessons</option>
                  <option value="saying">Favorite Sayings</option>
                  <option value="photograph">Photographs</option>
                  <option value="fact">Verified Facts</option>
                </select>
              </div>

              {visibleFacts.length === 0 ? (
                <div className="correspondence-paper p-7 text-center text-sm text-ink-muted">
                  No written memories stored for {companion.name} under this filter yet. Add childhood stories, sayings, or photos below.
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleFacts.map((f) => (
                    <article key={f.id} className="memoir-sheet space-y-3 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder/75 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ArchiveLabel tone="brass">{f.category}</ArchiveLabel>
                          <ArchiveLabel tone={f.provenance === 'verified_fact' ? 'olive' : f.provenance === 'conversation_note' ? 'burgundy' : 'paper'}>
                            {f.provenance.replace('_', ' ')}
                          </ArchiveLabel>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleFactFavorite(f)}
                            className={`flex h-9 w-9 items-center justify-center rounded-sm border ${f.is_favorite ? 'border-brass bg-brass-soft text-brass-dark' : 'border-inputborder bg-paper text-ink-muted'}`}
                            aria-label="Toggle favorite memory"
                          >
                            <Star className={`h-4 w-4 ${f.is_favorite ? 'fill-current' : ''}`} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteFact(f.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted hover:text-burgundy-dark"
                            aria-label={`Delete ${f.title}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {f.media_url && (
                        <img
                          src={f.media_url}
                          alt={f.title}
                          className="max-h-64 w-full rounded-sm border border-warmborder object-cover"
                        />
                      )}

                      <div>
                        <h3 className="font-serif text-2xl font-semibold text-ink">{f.title}</h3>
                        {f.important_date && (
                          <p className="font-sans text-xs text-ink-muted">{f.important_date}</p>
                        )}
                        <p className="mt-2 whitespace-pre-wrap font-body text-sm leading-relaxed text-ink">
                          {f.content}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {/* Add Memory Form */}
              <form onSubmit={handleAddFact} className="rounded-md border border-warmborder bg-linen p-6 space-y-4">
                <h3 className="font-serif text-2xl font-semibold text-ink">
                  Add Story, Fact, or Photograph to {companion.name}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cd-f-title" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Title</label>
                    <input id="cd-f-title" type="text" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g., Monsoon Train Tea" className="input-field" />
                  </div>
                  <div>
                    <label htmlFor="cd-f-cat" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Category</label>
                    <select id="cd-f-cat" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="input-field">
                      <option value="story">Personal Story</option>
                      <option value="childhood">Childhood</option>
                      <option value="tradition">Tradition / Recipe</option>
                      <option value="lesson">Life Lesson</option>
                      <option value="saying">Favorite Saying</option>
                      <option value="hobby">Hobby</option>
                      <option value="photograph">Family Photograph</option>
                      <option value="fact">Verified Fact</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cd-f-prov" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Provenance</label>
                    <select id="cd-f-prov" value={newProvenance} onChange={(e) => setNewProvenance(e.target.value)} className="input-field">
                      <option value="family_provided">Family-Provided Written Memory</option>
                      <option value="verified_fact">Verified Historical Fact</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cd-f-date" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Year / Date (Optional)</label>
                    <input id="cd-f-date" type="text" value={newDate} onChange={(e) => setNewDate(e.target.value)} placeholder="e.g., 1968" className="input-field" />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="cd-f-body" className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Memory Details</label>
                    <textarea id="cd-f-body" rows={3} value={newContent} onChange={(e) => setNewContent(e.target.value)} placeholder="Write faithful details from this person's life..." className="input-field font-body" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-sm border border-dashed border-inputborder bg-paper p-3 text-xs">
                      <ImagePlus className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                      <span className="truncate">{newPhoto ? newPhoto.name : 'Attach authentic family photograph (optional)'}</span>
                      <input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" onChange={(e) => setNewPhoto(e.target.files?.[0] ?? null)} className="sr-only" />
                    </label>
                  </div>
                </div>
                <button type="submit" disabled={savingFact} className="btn-primary">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {savingFact ? 'Saving...' : 'Save to Companion Archive'}
                </button>
              </form>

              {/* Original Linked Audio Stories */}
              {audioMemories.length > 0 && (
                <div className="space-y-3 pt-4">
                  <h3 className="font-serif text-2xl font-semibold text-ink">
                    Original Spoken Recordings ({audioMemories.length})
                  </h3>
                  {audioMemories.map((m) => (
                    <div key={m.id} className="memoir-sheet flex items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-serif text-xl font-semibold text-ink">{m.title}</p>
                        <p className="text-xs text-ink-muted">
                          {getLanguageLabel(m.detected_language || m.spoken_language)} · {m.transcription_status}
                        </p>
                      </div>
                      <Link to={`/memories/${m.id}`} className="btn-outline text-xs">
                        Open Story
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Persistent Voice Cloning & Conversation History */}
            <aside className="space-y-6 lg:col-span-5" aria-label="Voice profile and conversation settings">
              <div className="memoir-sheet space-y-4 p-6">
                <div className="border-b border-warmborder pb-3">
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Voice Identity &amp; Synthesis
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Cloned voices use your saved `voice_id` cleanly; Bulbul presets stay strictly separated.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVoiceModeSwitch('cloned_voice')}
                    className={`min-h-[44px] rounded-sm border px-3 py-2 font-sans text-xs font-medium ${companion.voice_mode === 'cloned_voice' ? 'border-terracotta-dark bg-brass-soft font-semibold text-walnut' : 'border-inputborder bg-paper text-ink-muted'}`}
                  >
                    Cloned Voice (IVC)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVoiceModeSwitch('bulbul_preset')}
                    className={`min-h-[44px] rounded-sm border px-3 py-2 font-sans text-xs font-medium ${companion.voice_mode === 'bulbul_preset' ? 'border-terracotta-dark bg-brass-soft font-semibold text-walnut' : 'border-inputborder bg-paper text-ink-muted'}`}
                  >
                    Bulbul AI Preset
                  </button>
                </div>

                {voiceProfile ? (
                  <div className="space-y-4 rounded-sm border border-warmborder bg-ivory/75 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ArchiveLabel tone={voiceProfile.status === 'active' ? 'olive' : voiceProfile.status === 'failed' ? 'burgundy' : 'brass'}>
                        {voiceProfile.status === 'active'
                          ? `Voice ID Ready (${voiceProfile.sarvam_voice_id.slice(0, 14)}...)`
                          : voiceProfile.status === 'failed'
                            ? 'Registration Failed'
                            : 'Consent Saved · Pending Key'}
                      </ArchiveLabel>
                      {voiceProfile.status !== 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            setVoiceBusy(true)
                            try {
                              setVoiceProfile(await registerVoiceProfile(voiceProfile.id))
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Sarvam registration failed.')
                            } finally {
                              setVoiceBusy(false)
                            }
                          }}
                          className="btn-outline px-3 py-1.5 text-xs"
                        >
                          Register in Sarvam
                        </button>
                      )}
                    </div>

                    {voiceProfile.error_message && (
                      <p className="rounded-sm border border-burgundy/40 bg-burgundy-soft p-2.5 text-xs text-burgundy-dark">
                        {voiceProfile.error_message}
                      </p>
                    )}

                    <AudioWaveformPlayer src={voiceProfile.reference_audio_url} title="Authorized Reference Clip" />

                    <div className="space-y-2 border-t border-warmborder pt-3">
                      <label htmlFor="cd-test-phrase" className="block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                        Test Cloned Voice Phrase
                      </label>
                      <input id="cd-test-phrase" type="text" value={testPhrase} onChange={(e) => setTestPhrase(e.target.value)} className="input-field text-xs" />
                      <button
                        type="button"
                        onClick={() => void handleSynthesizeTest()}
                        disabled={voiceBusy || voiceProfile.status !== 'active'}
                        className="btn-forest w-full text-xs"
                      >
                        {voiceBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5 text-brass" aria-hidden="true" />}
                        Generate Cloned Test Speech
                      </button>
                      {voiceProfile.test_phrase_audio_url && (
                        <AudioWaveformPlayer
                          src={voiceProfile.test_phrase_audio_url}
                          title="Cloned Test Output"
                          isAiGenerated={true}
                          providerLabel="Content Studio IVC"
                        />
                      )}
                    </div>

                    <button type="button" onClick={() => void handleRevokeVoice()} className="btn-outline w-full border-burgundy/45 text-xs text-burgundy-dark hover:bg-burgundy-soft">
                      Revoke Consent &amp; Delete Voice Clone
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-sm border border-warmborder bg-linen/50 p-4 text-xs">
                    <p className="font-semibold text-ink">Attach 10–15s Authorized Voice Sample</p>
                    <label className="flex cursor-pointer items-center gap-2 rounded-sm border border-dashed border-inputborder bg-paper p-3">
                      <span className="truncate flex-1">{newVoiceSample ? newVoiceSample.name : 'Choose clean reference audio...'}</span>
                      <input type="file" accept="audio/*" onChange={(e) => setNewVoiceSample(e.target.files?.[0] ?? null)} className="sr-only" />
                    </label>
                    {newVoiceSample && (
                      <button type="button" onClick={() => setConsentOpen(true)} className="btn-forest w-full text-xs">
                        <ShieldCheck className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                        Confirm Consent &amp; Register Clone
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="memoir-sheet space-y-3 p-6">
                <div className="flex items-center justify-between border-b border-warmborder pb-2.5">
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Call History ({conversations.length})
                  </h2>
                  <Link to="/conversations" className="text-xs font-semibold text-terracotta-dark hover:underline">
                    View All →
                  </Link>
                </div>
                {conversations.length === 0 ? (
                  <p className="text-xs text-ink-muted">No conversations recorded for {companion.name} yet.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {conversations.slice(0, 5).map((conv) => (
                      <li key={conv.id} className="flex items-center justify-between gap-2 rounded-sm border border-warmborder bg-ivory/65 p-3 text-xs">
                        <div>
                          <p className="font-semibold text-ink">{new Date(conv.started_at).toLocaleString()}</p>
                          <p className="text-ink-muted">{conv.turn_count} turns · {Math.round(conv.duration_seconds)}s</p>
                        </div>
                        <Link to={`/conversations?selected=${conv.id}`} className="btn-outline px-2.5 py-1 text-xs">
                          <History className="h-3.5 w-3.5" aria-hidden="true" />
                          Open
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>

      <ConsentModal
        open={consentOpen}
        speakerName={companion.name}
        onClose={() => setConsentOpen(false)}
        onConfirm={(details) => void handleConfirmVoiceSample(details)}
      />
    </div>
  )
}
