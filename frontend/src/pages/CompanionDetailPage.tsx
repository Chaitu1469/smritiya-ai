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
import { VoiceAvatar } from '../components/VoiceAvatar'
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
    'Hello, I remember sitting outside listening to the evening rain.',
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
      setError(err instanceof Error ? err.message : 'Unable to load companion workspace.')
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
      <div className="studio-container py-12">
        <div className="surface-card space-y-4 p-8" role="status" aria-label="Loading profile">
          <div className="skeleton-dark h-6 w-44 rounded" />
          <div className="skeleton-dark h-10 w-2/3 rounded" />
        </div>
      </div>
    )
  }

  if (!companion) {
    return (
      <div className="studio-container space-y-4 py-12">
        <ErrorAlert message={error || 'Companion not found.'} />
        <Link to="/companions" className="btn-outline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Voice Library
        </Link>
      </div>
    )
  }

  const visibleFacts =
    factCategoryFilter === 'all'
      ? facts
      : facts.filter((f) => f.category === factCategoryFilter)

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="studio-container space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link to="/companions" className="inline-flex min-h-[42px] items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6] hover:text-[#A5F3E5]">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voice Library
            </Link>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate(`/record?companion=${companion.id}`)}
                className="btn-outline"
              >
                <Mic className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                Record Audio Story
              </button>
              <Link to={`/call/${companion.id}`} className="btn-voice">
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                Start Live Voice Call
              </Link>
            </div>
          </div>

          <div className="grid items-center gap-6 border-t border-[#243047] pt-5 lg:grid-cols-12">
            <div className="flex items-start gap-5 lg:col-span-8">
              <VoiceAvatar id={companion.id} name={companion.name} photoUrl={companion.photo_url} size="xl" />

              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <ArchiveLabel tone="accent">
                    AI Voice Companion · Isolated Context
                  </ArchiveLabel>
                  {companion.is_deceased && (
                    <ArchiveLabel tone="danger">Memorial Safeguard</ArchiveLabel>
                  )}
                </div>
                <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
                  {companion.name}
                </h1>
                <p className="font-mono-data text-xs text-[#9AA7BA]">
                  {[
                    companion.relationship,
                    getLanguageLabel(companion.preferred_language),
                    companion.birth_year ? `Born ${companion.birth_year}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {companion.biography && (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
                    {companion.biography}
                  </p>
                )}
              </div>
            </div>

            <div className="surface-card p-4 text-xs lg:col-span-4">
              <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#46D9C6]">
                Memory Grounding Guard
              </p>
              <p className="mt-1.5 leading-relaxed text-[#9AA7BA]">
                {companion.is_deceased
                  ? `${companion.name} has passed away. Conversations draw strictly from verified records below and clearly disclose AI simulation.`
                  : `Replies use only ${companion.name}'s isolated records without mixing other profiles.`}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-8">
        <ErrorAlert message={error} />

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Isolated Memories */}
          <div className="space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#243047] pb-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
                  Preserved Memories ({facts.length})
                </h2>
                <p className="text-xs text-[#9AA7BA]">
                  Isolated knowledge base belonging strictly to {companion.name}.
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
              <div className="surface-card p-7 text-center text-sm text-[#9AA7BA]">
                No written memories stored under this filter yet. Add childhood stories, sayings, or authentic photos below.
              </div>
            ) : (
              <div className="space-y-4">
                {visibleFacts.map((f) => (
                  <article key={f.id} className="surface-card space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243047] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <ArchiveLabel tone="accent">{f.category}</ArchiveLabel>
                        <ArchiveLabel tone={f.provenance === 'verified_fact' ? 'emerald' : f.provenance === 'conversation_note' ? 'danger' : 'muted'}>
                          {f.provenance.replace('_', ' ')}
                        </ArchiveLabel>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleFactFavorite(f)}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg border ${f.is_favorite ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#C4BCFF]' : 'border-[#243047] bg-[#0D1220] text-[#9AA7BA]'}`}
                          aria-label="Toggle favorite memory"
                        >
                          <Star className={`h-4 w-4 ${f.is_favorite ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFact(f.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:border-[#FF6B75]/60 hover:text-[#FF9BA2]"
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
                        className="max-h-64 w-full rounded-lg border border-[#243047] object-cover"
                      />
                    )}

                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">{f.title}</h3>
                      {f.important_date && (
                        <p className="font-mono-data text-xs text-[#9AA7BA]">{f.important_date}</p>
                      )}
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#9AA7BA]">
                        {f.content}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <form onSubmit={handleAddFact} className="surface-card space-y-4 p-6">
              <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">
                Add Memory Record to {companion.name}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="cd-f-title" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Title</label>
                  <input id="cd-f-title" type="text" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g., Monsoon Train Tea" className="input-field" />
                </div>
                <div>
                  <label htmlFor="cd-f-cat" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Category</label>
                  <select id="cd-f-cat" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="input-field">
                    <option value="story">Personal Story</option>
                    <option value="childhood">Childhood</option>
                    <option value="tradition">Tradition / Recipe</option>
                    <option value="lesson">Life Lesson</option>
                    <option value="saying">Favorite Saying</option>
                    <option value="hobby">Hobby</option>
                    <option value="photograph">Authentic Photograph</option>
                    <option value="fact">Verified Fact</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cd-f-prov" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Provenance</label>
                  <select id="cd-f-prov" value={newProvenance} onChange={(e) => setNewProvenance(e.target.value)} className="input-field">
                    <option value="family_provided">Family-Provided Written Memory</option>
                    <option value="verified_fact">Verified Historical Fact</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cd-f-date" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Year / Date</label>
                  <input id="cd-f-date" type="text" value={newDate} onChange={(e) => setNewDate(e.target.value)} placeholder="e.g., 1968" className="input-field" />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="cd-f-body" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Details</label>
                  <textarea id="cd-f-body" rows={3} value={newContent} onChange={(e) => setNewContent(e.target.value)} placeholder="Write faithful details from this person's life..." className="input-field" />
                </div>
                <div className="sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashed border-[#243047] bg-[#0D1220] p-3 text-xs text-[#9AA7BA]">
                    <ImagePlus className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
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

            {audioMemories.length > 0 && (
              <div className="space-y-3 pt-4">
                <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">
                  Original Spoken Recordings ({audioMemories.length})
                </h3>
                {audioMemories.map((m) => (
                  <div key={m.id} className="surface-card flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-display text-base font-semibold text-[#F4F6FC]">{m.title}</p>
                      <p className="font-mono-data text-xs text-[#9AA7BA]">
                        {getLanguageLabel(m.detected_language || m.spoken_language)} · {m.transcription_status}
                      </p>
                    </div>
                    <Link to={`/memories/${m.id}`} className="btn-outline text-xs">
                      Open Record
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Voice Cloning & Session History */}
          <aside className="space-y-6 lg:col-span-5" aria-label="Voice profile and conversation settings">
            <div className="surface-card space-y-4 p-6">
              <div className="border-b border-[#243047] pb-3">
                <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                  Voice Identity &amp; Synthesis
                </h2>
                <p className="text-xs text-[#9AA7BA]">
                  Cloned voices reuse the verified <code className="text-[#A5F3E5]">voice_id</code> cleanly; Bulbul presets stay strictly separate.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleVoiceModeSwitch('cloned_voice')}
                  className={`min-h-[42px] rounded-lg border px-3 py-2 text-xs font-medium ${companion.voice_mode === 'cloned_voice' ? 'border-[#8B7CFF] bg-[#182235] text-[#C4BCFF]' : 'border-[#243047] bg-[#0D1220] text-[#9AA7BA]'}`}
                >
                  Cloned Voice (IVC)
                </button>
                <button
                  type="button"
                  onClick={() => void handleVoiceModeSwitch('bulbul_preset')}
                  className={`min-h-[42px] rounded-lg border px-3 py-2 text-xs font-medium ${companion.voice_mode === 'bulbul_preset' ? 'border-[#46D9C6] bg-[#182235] text-[#A5F3E5]' : 'border-[#243047] bg-[#0D1220] text-[#9AA7BA]'}`}
                >
                  Bulbul AI Preset
                </button>
              </div>

              {voiceProfile ? (
                <div className="space-y-4 rounded-xl border border-[#243047] bg-[#0D1220] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ArchiveLabel tone={voiceProfile.status === 'active' ? 'emerald' : voiceProfile.status === 'failed' ? 'danger' : 'accent'}>
                      {voiceProfile.status === 'active'
                        ? `Voice ID Ready (${voiceProfile.sarvam_voice_id.slice(0, 14)}...)`
                        : voiceProfile.status === 'failed'
                          ? 'Registration Failed'
                          : 'Consent Verified · Unregistered'}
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
                    <p className="rounded-lg border border-[#FF6B75]/40 bg-[#FF6B75]/10 p-2.5 text-xs text-[#FF9BA2]">
                      {voiceProfile.error_message}
                    </p>
                  )}

                  <AudioWaveformPlayer src={voiceProfile.reference_audio_url} title="Authorized Reference Clip" />

                  <div className="space-y-2 border-t border-[#243047] pt-3">
                    <label htmlFor="cd-test-phrase" className="block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                      Test Cloned Voice Phrase
                    </label>
                    <input id="cd-test-phrase" type="text" value={testPhrase} onChange={(e) => setTestPhrase(e.target.value)} className="input-field text-xs" />
                    <button
                      type="button"
                      onClick={() => void handleSynthesizeTest()}
                      disabled={voiceBusy || voiceProfile.status !== 'active'}
                      className="btn-voice w-full text-xs"
                    >
                      {voiceBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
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

                  <button type="button" onClick={() => void handleRevokeVoice()} className="btn-danger w-full text-xs">
                    Revoke Consent &amp; Delete Voice Clone
                  </button>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-[#243047] bg-[#0D1220] p-4 text-xs text-[#9AA7BA]">
                  <p className="font-semibold text-[#F4F6FC]">Attach 10-15s Authorized Voice Sample</p>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#243047] bg-[#121A29] p-3">
                    <span className="flex-1 truncate">{newVoiceSample ? newVoiceSample.name : 'Choose clean reference audio...'}</span>
                    <input type="file" accept="audio/*" onChange={(e) => setNewVoiceSample(e.target.files?.[0] ?? null)} className="sr-only" />
                  </label>
                  {newVoiceSample && (
                    <button type="button" onClick={() => setConsentOpen(true)} className="btn-voice w-full text-xs">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirm Consent &amp; Register Clone
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="surface-card space-y-3 p-6">
              <div className="flex items-center justify-between border-b border-[#243047] pb-2.5">
                <h2 className="font-display text-lg font-semibold text-[#F4F6FC]">
                  Call History ({conversations.length})
                </h2>
                <Link to="/conversations" className="font-mono-data text-xs text-[#8B7CFF] hover:text-[#A5F3E5]">
                  View All →
                </Link>
              </div>
              {conversations.length === 0 ? (
                <p className="text-xs text-[#9AA7BA]">No conversations recorded for {companion.name} yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {conversations.slice(0, 5).map((conv) => (
                    <li key={conv.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#243047] bg-[#0D1220] p-3 text-xs">
                      <div>
                        <p className="font-medium text-[#F4F6FC]">{new Date(conv.started_at).toLocaleString()}</p>
                        <p className="font-mono-data text-[#9AA7BA]">{conv.turn_count} turns · {Math.round(conv.duration_seconds)}s</p>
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

      <ConsentModal
        open={consentOpen}
        speakerName={companion.name}
        onClose={() => setConsentOpen(false)}
        onConfirm={(details) => void handleConfirmVoiceSample(details)}
      />
    </div>
  )
}
