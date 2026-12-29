import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Mic,
  PhoneCall,
  Plus,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react'
import {
  attachOptionalVoiceSample,
  createCompanionFact,
  createCompanionFactWithPhoto,
  deleteCompanionFact,
  deleteVoiceProfile,
  fetchCompanion,
  fetchCompanionFacts,
  fetchConversations,
  fetchMemories,
  fetchStandardVoices,
  fetchVoiceProfiles,
  previewStandardVoice,
  registerVoiceProfile,
  synthesizeVoiceTestPhrase,
  updateCompanion,
  updateCompanionFact,
  uploadCompanionPhoto,
} from '../lib/api'
import { playWavThroughAudioContext } from '../lib/realtimeAudio'
import { ALL_23_LANGUAGES, getLanguageLabel } from '../lib/languages'
import type { Companion, CompanionFact, Conversation, Memory, StandardVoiceOption, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ConsentModal } from '../components/ConsentModal'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'

export function CompanionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const [companion, setCompanion] = useState<Companion | null>(null)
  const [facts, setFacts] = useState<CompanionFact[]>([])
  const [audioMemories, setAudioMemories] = useState<Memory[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [voiceNotice, setVoiceNotice] = useState(searchParams.get('voice_notice') || '')
  const [stdVoices, setStdVoices] = useState<StandardVoiceOption[]>([])
  const [stdNote, setStdNote] = useState('')
  const [previewingVoice, setPreviewingVoice] = useState(false)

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
  const [revokeOpen, setRevokeOpen] = useState(false)
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [testPhrase, setTestPhrase] = useState(
    'Hello, I remember sitting outside listening to the evening rain.',
  )
  const [updatingPhoto, setUpdatingPhoto] = useState(false)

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
      setVoiceProfile(vpList.find((v) => v.id === comp.voice_profile_id) || vpList[0] || null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family biography.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadWorkspace()
  }, [id])

  useEffect(() => {
    if (!companion) return
    const controller = new AbortController()
    fetchStandardVoices(
      companion.preferred_language || 'en-IN',
      companion.voice_preference || 'choose',
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) return
        setStdVoices(res.voices || [])
        setStdNote(res.note || '')
      })
      .catch(() => {})
    return () => controller.abort()
  }, [companion?.preferred_language, companion?.voice_preference])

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
    setError('')
    try {
      const updated = await updateCompanionFact(id, fact.id, { is_favorite: !fact.is_favorite })
      setFacts((prev) => prev.map((item) => (item.id === fact.id ? updated : item)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update memory favorite state.')
    }
  }

  const handleDeleteFact = async (factId: string) => {
    if (!id) return
    setError('')
    try {
      await deleteCompanionFact(id, factId)
      setFacts((prev) => prev.filter((item) => item.id !== factId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete memory.')
    }
  }

  const handleConfirmVoiceSample = async (details: {
    speakerName: string
    rightsConfirmed: boolean
  }) => {
    setConsentOpen(false)
    if (!newVoiceSample || !companion) return
    setVoiceBusy(true)
    setError('')
    setVoiceNotice('')
    try {
      const fd = new FormData()
      fd.append('file', newVoiceSample)
      fd.append('consent_granted', 'true')
      fd.append('consent_rights_confirmed', String(details.rightsConfirmed))
      fd.append('consent_authorizer_name', details.speakerName)
      fd.append('language_code', companion.preferred_language)
      fd.append('voice_preference', companion.voice_preference || 'choose')
      if (companion.standard_voice_id || companion.bulbul_speaker) {
        fd.append('standard_voice_id', companion.standard_voice_id || companion.bulbul_speaker)
      }
      const res = await attachOptionalVoiceSample(companion.id, fd)
      setCompanion(res.companion)
      setVoiceNotice(res.message)
      setNewVoiceSample(null)
      const vpList = await fetchVoiceProfiles(companion.id)
      setVoiceProfile(vpList.find((v) => v.id === res.companion.voice_profile_id) || vpList[0] || null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save this voice sample right now.')
    } finally {
      setVoiceBusy(false)
    }
  }

  const handlePreferenceOrVoiceChange = async (patch: Partial<Companion>) => {
    if (!companion) return
    setError('')
    setVoiceNotice('')
    try {
      const updated = await updateCompanion(companion.id, patch)
      setCompanion(updated)
      setVoiceNotice('Voice settings updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update voice settings.')
    }
  }

  const handlePreviewCurrentStdVoice = async (voiceId?: string) => {
    if (!companion) return
    setPreviewingVoice(true)
    setError('')
    setVoiceNotice('')
    try {
      const { buffer } = await previewStandardVoice({
        language_code: companion.preferred_language || 'en-IN',
        voice_preference: companion.voice_preference || 'choose',
        voice_id: voiceId || companion.standard_voice_id || companion.bulbul_speaker || '',
      })
      await playWavThroughAudioContext(buffer)
      setVoiceNotice('Standard voice preview played.')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Audio could not be played. Check your device's sound settings.",
      )
    } finally {
      setPreviewingVoice(false)
    }
  }

  const handleVoiceModeSwitch = async (mode: 'cloned_voice' | 'bulbul_preset') => {
    if (!companion) return
    if (mode === 'cloned_voice' && (!voiceProfile || voiceProfile.status !== 'active' || !voiceProfile.sarvam_voice_id)) {
      setVoiceNotice('Upload a clear 10–15 second voice recording below and confirm permission first to activate a cloned voice.')
      return
    }
    setError('')
    try {
      const updated = await updateCompanion(companion.id, { voice_mode: mode })
      setCompanion(updated)
      setVoiceNotice(
        mode === 'cloned_voice'
          ? 'Switched to cloned voice for conversations.'
          : 'Switched to standard voice for conversations.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch voice mode.')
    }
  }

  const handleUpdatePortraitPhoto = async (file: File | null) => {
    if (!companion || !file) return
    setUpdatingPhoto(true)
    setError('')
    try {
      const updated = await uploadCompanionPhoto(companion.id, file)
      setCompanion(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update portrait photo.')
    } finally {
      setUpdatingPhoto(false)
    }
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

  const handleConfirmRevokeVoice = async () => {
    if (!voiceProfile) return
    setVoiceBusy(true)
    try {
      await deleteVoiceProfile(voiceProfile.id)
      setVoiceProfile(null)
      setCompanion((prev) =>
        prev ? { ...prev, voice_profile_id: null, voice_status: 'none', sarvam_voice_id: '' } : prev,
      )
      setRevokeOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke voice profile.')
    } finally {
      setVoiceBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="archive-wide py-12">
        <div className="paper-sheet space-y-4 p-8" role="status" aria-label="Loading profile">
          <div className="skeleton-stone h-6 w-44" />
          <div className="skeleton-stone h-10 w-2/3" />
        </div>
      </div>
    )
  }

  if (!companion) {
    return (
      <div className="archive-wide space-y-4 py-12">
        <ErrorAlert message={error || 'Profile not found.'} />
        <Link to="/companions" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to People
        </Link>
      </div>
    )
  }

  const visibleFacts =
    factCategoryFilter === 'all'
      ? facts
      : facts.filter((f) => f.category === factCategoryFilter)

  return (
    <div className="pb-20">
      {/* Magazine-Cover Personal Profile Header */}
      <section className="band-forest pb-12 pt-8 sm:pt-10">
        <div className="archive-wide space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/companions"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#F6F5F0]/25 bg-[#FFFFFF]/10 px-4 py-1.5 font-sans text-sm text-[#FFFFFF] transition hover:bg-[#FFFFFF]/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All family
            </Link>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate(`/record?companion=${companion.id}`)}
                className="btn-ghost-light text-sm"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                Record audio story
              </button>
              <Link to={`/call/${companion.id}`} className="btn-coral text-sm">
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                Talk
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-7 sm:flex-row sm:items-center">
            <div className="flex flex-col items-start gap-2.5">
              <PersonIdentity
                name={companion.name}
                photoUrl={companion.photo_url}
                variant="arch"
                tone="peach"
                size="xl"
                className="h-40 w-32 text-5xl"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F6F5F0]/25 bg-[#FFFFFF]/10 px-3 py-1 text-xs font-medium text-[#EEF0E8] hover:bg-[#FFFFFF]/20">
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {updatingPhoto ? 'Uploading...' : companion.photo_url ? 'Change photo' : 'Add photo'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={updatingPhoto}
                  onChange={(e) => {
                    void handleUpdatePortraitPhoto(e.target.files?.[0] || null)
                    e.target.value = ''
                  }}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[#F6F5F0]/25 bg-[#FFFFFF]/10 px-3 py-0.5 text-xs font-semibold text-[#F3DCD0]">
                  {companion.voice_routing_mode === 'CLONED'
                    ? 'Cloned voice ready'
                    : companion.voice_routing_mode === 'STANDARD'
                      ? 'Standard voice ready'
                      : 'Story profile'}
                </span>
                {companion.is_deceased && (
                  <span className="inline-flex items-center rounded-full border border-[#D78F77]/50 bg-[#D78F77]/20 px-3 py-0.5 text-xs font-semibold text-[#F3DCD0]">
                    Memorial keepsake
                  </span>
                )}
              </div>

              <h1 className="font-editorial text-4xl font-normal tracking-tight text-[#FFFFFF] sm:text-6xl">
                {companion.name}
              </h1>

              <p className="font-sans text-sm text-[#B7C3A9]">
                {[
                  companion.relationship,
                  getLanguageLabel(companion.preferred_language),
                  companion.birth_year ? `Born ${companion.birth_year}` : '',
                  `${facts.length} preserved memories`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>

              {companion.biography && (
                <p className="max-w-3xl font-sans text-base leading-relaxed text-[#EEF0E8]/90">
                  {companion.biography}
                </p>
              )}

              {companion.life_notes && (
                <p className="max-w-2xl font-sans text-xs italic text-[#B7C3A9]">
                  Conversation notes: {companion.life_notes}
                </p>
              )}

              <p className="max-w-3xl rounded-2xl border border-[#F6F5F0]/15 bg-[#FFFFFF]/10 px-4 py-2.5 font-sans text-xs text-[#EEF0E8]/85">
                {companion.consent_status === 'granted'
                  ? 'Voice permission confirmed. Generated speech is AI-generated and is not the original recording.'
                  : 'Conversations use a private AI simulation based strictly on saved memories and do not replace the real person.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="archive-wide mt-10 space-y-6">
        {voiceNotice && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B7C3A9] bg-[#EEF0E8] px-5 py-3.5 text-sm text-[#28332B]"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#304A39]" aria-hidden="true" />
              {voiceNotice}
            </span>
            <button
              type="button"
              onClick={() => {
                setVoiceNotice('')
                if (searchParams.has('voice_notice') || searchParams.has('voice_result')) {
                  setSearchParams({}, { replace: true })
                }
              }}
              className="text-xs font-semibold text-[#304A39] hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}
        <ErrorAlert message={error} />

        <div className="grid gap-10 lg:grid-cols-12">
          {/* Biography & Preserved Memories */}
          <div className="space-y-8 lg:col-span-7">
            <section className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                  Stories &amp; personal memories
                </h2>
                <select
                  value={factCategoryFilter}
                  onChange={(e) => setFactCategoryFilter(e.target.value)}
                  aria-label="Filter memories by category"
                  className="input-field w-auto py-1.5 text-xs"
                >
                  <option value="all">All categories</option>
                  <option value="childhood">Childhood</option>
                  <option value="family">Family</option>
                  <option value="story">Story</option>
                  <option value="tradition">Tradition</option>
                  <option value="advice">Life advice</option>
                </select>
              </div>

              <form onSubmit={(e) => void handleAddFact(e)} className="paper-sheet space-y-4 p-5">
                <p className="font-sans text-xs font-medium text-[#28332B]">
                  Add a memory to {companion.name}&apos;s archive
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Memory title"
                    aria-label="Memory title"
                    className="input-field"
                  />
                  <input
                    type="text"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    placeholder="Approximate date (e.g., Summer 1984)"
                    aria-label="Approximate date"
                    className="input-field"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    aria-label="Category"
                    className="input-field"
                  >
                    <option value="story">Personal story</option>
                    <option value="childhood">Childhood</option>
                    <option value="family">Family</option>
                    <option value="tradition">Tradition</option>
                    <option value="advice">Life advice</option>
                  </select>
                  <select
                    value={newProvenance}
                    onChange={(e) => setNewProvenance(e.target.value)}
                    aria-label="Source provenance"
                    className="input-field"
                  >
                    <option value="family_provided">Written family memory</option>
                    <option value="verified_recording">Direct recording quote</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  placeholder="Write the memory or quote clearly so conversations stay grounded in real details..."
                  aria-label="Memory content"
                  className="input-field"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="btn-secondary cursor-pointer text-xs">
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {newPhoto ? newPhoto.name : 'Attach photo (optional)'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setNewPhoto(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>
                  <button type="submit" disabled={savingFact} className="btn-primary text-xs">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingFact ? 'Saving...' : 'Preserve memory'}
                  </button>
                </div>
              </form>

              {visibleFacts.length === 0 ? (
                <div className="stone-panel p-6 font-sans text-sm text-[#747B70]">
                  No written memories preserved here yet. Add one above or record a spoken story.
                </div>
              ) : (
                <div className="paper-sheet divide-y divide-[#E4E5DC]">
                  {visibleFacts.map((fact) => (
                    <article key={fact.id} className="space-y-3 p-5 sm:p-6">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-editorial text-xl text-[#28332B]">{fact.title}</h3>
                            <ArchiveLabel tone={fact.provenance === 'verified_recording' ? 'forest' : 'olive'}>
                              {fact.provenance === 'verified_recording' ? 'Recorded quote' : 'Family note'}
                            </ArchiveLabel>
                          </div>
                          {fact.important_date && (
                            <p className="font-sans text-xs text-[#747B70]">{fact.important_date}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleFactFavorite(fact)}
                            aria-label={fact.is_favorite ? 'Remove favorite' : 'Mark favorite'}
                            className={`rounded-lg p-1.5 ${
                              fact.is_favorite ? 'text-[#A38B62]' : 'text-[#747B70] hover:text-[#28332B]'
                            }`}
                          >
                            <Star
                              className="h-4 w-4"
                              fill={fact.is_favorite ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteFact(fact.id)}
                            aria-label={`Delete ${fact.title}`}
                            className="rounded-lg p-1.5 text-[#747B70] hover:text-[#8E3F35]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <p className="font-sans text-sm leading-relaxed text-[#28332B]">{fact.content}</p>
                      {fact.media_url && (
                        <img
                          src={fact.media_url}
                          alt={fact.title}
                          className="max-h-72 w-full rounded-lg border border-[#E4E5DC] object-cover"
                        />
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Recorded audio stories */}
            {audioMemories.length > 0 && (
              <>
                <EditorialDivider />
                <section className="space-y-4">
                  <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                    Original audio recordings
                  </h2>
                  <div className="space-y-4">
                    {audioMemories.map((mem) => (
                      <div key={mem.id} className="paper-sheet space-y-3 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            to={`/memories/${mem.id}`}
                            className="font-editorial text-xl text-[#28332B] hover:text-[#304A39]"
                          >
                            {mem.title}
                          </Link>
                          <Link
                            to={`/voice-bridge/${mem.id}`}
                            className="font-sans text-xs font-medium text-[#304A39] hover:underline"
                          >
                            Open voice bridge
                          </Link>
                        </div>
                        <AudioWaveformPlayer
                          src={mem.original_audio_url}
                          title="Original family recording"
                          providerLabel={getLanguageLabel(mem.detected_language || mem.spoken_language)}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>

          {/* Right column: Voice & Conversations */}
          <aside className="space-y-6 lg:col-span-5">
            <section className="paper-sheet space-y-5 p-6">
              <h2 className="border-b border-[#E4E5DC] pb-3 font-editorial text-2xl font-normal text-[#28332B]">
                Voice identity
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleVoiceModeSwitch('cloned_voice')}
                  className={`rounded-full border px-3 py-2 font-sans text-xs transition ${
                    companion.voice_mode === 'cloned_voice'
                      ? 'border-[#304A39] bg-[#304A39] font-semibold text-[#FFFFFF]'
                      : 'border-[#E4E5DC] bg-[#FFFFFF] text-[#747B70] hover:text-[#28332B]'
                  }`}
                >
                  Cloned voice
                </button>
                <button
                  type="button"
                  onClick={() => void handleVoiceModeSwitch('bulbul_preset')}
                  className={`rounded-full border px-3 py-2 font-sans text-xs transition ${
                    companion.voice_mode === 'bulbul_preset'
                      ? 'border-[#304A39] bg-[#304A39] font-semibold text-[#FFFFFF]'
                      : 'border-[#E4E5DC] bg-[#FFFFFF] text-[#747B70] hover:text-[#28332B]'
                  }`}
                >
                  Standard voice
                </button>
              </div>

              {/* Language & Standard Voice Controls (always accessible) */}
              <div className="stone-panel space-y-3 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold text-[#28332B]">
                    <span>Language</span>
                    <select
                      value={companion.preferred_language}
                      onChange={(e) => void handlePreferenceOrVoiceChange({ preferred_language: e.target.value })}
                      className="input-field py-2 text-xs"
                    >
                      {ALL_23_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {getLanguageLabel(l.code)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-[#28332B]">
                    <span>Voice preference</span>
                    <select
                      value={companion.voice_preference || 'choose'}
                      onChange={(e) =>
                        void handlePreferenceOrVoiceChange({
                          voice_preference: e.target.value as 'feminine' | 'masculine' | 'choose',
                        })
                      }
                      className="input-field py-2 text-xs"
                    >
                      <option value="feminine">Feminine-sounding</option>
                      <option value="masculine">Masculine-sounding</option>
                      <option value="choose">Let me choose</option>
                    </select>
                  </label>
                </div>

                {stdNote && <p className="text-[11px] text-[#8E4C35]">{stdNote}</p>}

                {stdVoices.length > 0 && (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="min-w-[160px] flex-1 space-y-1 text-xs font-semibold text-[#28332B]">
                      <span>Standard voice</span>
                      <select
                        value={companion.standard_voice_id || companion.bulbul_speaker || stdVoices[0]?.voice_id}
                        onChange={(e) =>
                          void handlePreferenceOrVoiceChange({
                            standard_voice_id: e.target.value,
                            bulbul_speaker: e.target.value,
                          })
                        }
                        className="input-field py-2 text-xs"
                      >
                        {stdVoices.map((v) => (
                          <option key={v.voice_id} value={v.voice_id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={previewingVoice}
                      onClick={() => void handlePreviewCurrentStdVoice()}
                      className="btn-quiet px-3.5 py-2 text-xs"
                    >
                      {previewingVoice ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Preview
                    </button>
                  </div>
                )}
              </div>

              {voiceProfile ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ArchiveLabel tone={voiceProfile.status === 'active' ? 'forest' : 'peach'}>
                      {voiceProfile.status === 'active'
                        ? 'Cloned voice ready'
                        : voiceProfile.status === 'short_sample'
                          ? 'Sample saved (too short to clone)'
                          : 'Using standard voice'}
                    </ArchiveLabel>
                    <div className="flex flex-wrap gap-2">
                      {voiceProfile.status !== 'active' && (
                        <button
                          type="button"
                          disabled={voiceBusy}
                          onClick={async () => {
                            setVoiceBusy(true)
                            setError('')
                            setVoiceNotice('')
                            try {
                              const updated = await registerVoiceProfile(voiceProfile.id)
                              setVoiceProfile(updated)
                              setCompanion((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      voice_profile_id: updated.id,
                                      voice_status: updated.status,
                                      voice_mode: updated.status === 'active' ? 'cloned_voice' : 'bulbul_preset',
                                      voice_routing_mode: updated.status === 'active' ? 'CLONED' : 'STANDARD',
                                      voice_creation_status: updated.status === 'active' ? 'cloned_ready' : prev.voice_creation_status,
                                      last_voice_error: '',
                                      sarvam_voice_id: updated.sarvam_voice_id,
                                    }
                                  : prev,
                              )
                              setVoiceNotice('Cloned voice ready. Conversations will now use this cloned voice.')
                            } catch (err) {
                              setVoiceNotice(
                                err instanceof Error
                                  ? err.message
                                  : 'Your sample could not be cloned yet. Continuing with the standard voice.',
                              )
                            } finally {
                              setVoiceBusy(false)
                            }
                          }}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          Try cloning again
                        </button>
                      )}
                      <label className="btn-quiet cursor-pointer px-3 py-1.5 text-xs">
                        Replace sample
                        <input
                          type="file"
                          accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm,.flac,.aac"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null
                            if (f) {
                              setNewVoiceSample(f)
                              setConsentOpen(true)
                            }
                            e.target.value = ''
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  {voiceProfile.error_message && (
                    <p className="rounded-xl border border-[#D78F77]/45 bg-[#F3DCD0]/50 px-3 py-2 font-sans text-xs text-[#8E4C35]">
                      {voiceProfile.error_message}
                    </p>
                  )}

                  <AudioWaveformPlayer
                    src={voiceProfile.reference_audio_url}
                    title="Saved voice sample"
                    providerLabel={voiceProfile.reference_filename}
                  />

                  {voiceProfile.status === 'active' && (
                    <div className="stone-panel space-y-3 p-4">
                      <label htmlFor="detail-test-phrase" className="field-label">
                        Test cloned voice
                      </label>
                      <input
                        id="detail-test-phrase"
                        type="text"
                        value={testPhrase}
                        onChange={(e) => setTestPhrase(e.target.value)}
                        className="input-field"
                      />
                      <button
                        type="button"
                        disabled={voiceBusy || !testPhrase.trim()}
                        onClick={() => void handleSynthesizeTest()}
                        className="btn-secondary w-full text-xs"
                      >
                        {voiceBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : null}
                        Test cloned voice
                      </button>

                      {voiceProfile.test_phrase_audio_url && (
                        <AudioWaveformPlayer
                          src={voiceProfile.test_phrase_audio_url}
                          title="AI-generated voice preview"
                          isAiGenerated
                          providerLabel="Cloned voice preview"
                        />
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setRevokeOpen(true)}
                    className="btn-danger-outline w-full text-xs"
                  >
                    Remove saved voice sample
                  </button>
                </div>
              ) : (
                <div className="stone-panel space-y-3 p-4">
                  <p className="font-sans text-xs leading-relaxed text-[#747B70]">
                    Optional: upload a clear <strong>10–15 second</strong> voice recording (at least 5 seconds of natural speech) and confirm permission to clone this person&apos;s voice. Short clips are still saved and fall back to a standard voice.
                  </p>
                  <label className="btn-secondary w-full cursor-pointer text-xs">
                    Add voice sample (optional)
                    <input
                      type="file"
                      accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm,.flac,.aac"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null
                        if (f) {
                          setNewVoiceSample(f)
                          setConsentOpen(true)
                        }
                        e.target.value = ''
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}
            </section>

            <section className="paper-sheet space-y-4 p-6">
              <div className="flex items-baseline justify-between border-b border-[#E4E5DC] pb-3">
                <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                  Recent conversations
                </h2>
                <Link
                  to="/conversations"
                  className="font-sans text-xs font-medium text-[#304A39] hover:underline"
                >
                  All sessions
                </Link>
              </div>
              {conversations.length === 0 ? (
                <p className="font-sans text-xs text-[#747B70]">
                  No conversations recorded with {companion.name} yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#E4E5DC]">
                  {conversations.slice(0, 5).map((conv) => (
                    <li key={conv.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div>
                        <p className="font-sans text-xs font-medium text-[#28332B]">
                          {new Date(conv.started_at).toLocaleDateString()}
                        </p>
                        <p className="font-sans text-[11px] text-[#747B70]">
                          {conv.turn_count} turns · {getLanguageLabel(conv.language_code)}
                        </p>
                      </div>
                      <Link
                        to={`/conversations?selected=${conv.id}`}
                        className="font-sans text-xs font-medium text-[#304A39] hover:underline"
                      >
                        Read
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </div>

      <ConsentModal
        open={consentOpen}
        speakerName={companion.name}
        onClose={() => {
          setConsentOpen(false)
          setNewVoiceSample(null)
        }}
        onConfirm={(details) => void handleConfirmVoiceSample(details)}
      />

      <ConfirmDialog
        open={revokeOpen}
        title="Revoke voice consent"
        description={`Revoke voice consent and permanently delete ${companion.name}'s cloned voice profile from Sarvam and local storage?`}
        confirmLabel="Revoke voice"
        busy={voiceBusy}
        onCancel={() => setRevokeOpen(false)}
        onConfirm={() => void handleConfirmRevokeVoice()}
      />
    </div>
  )
}
