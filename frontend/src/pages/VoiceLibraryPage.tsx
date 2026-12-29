import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  Pencil,
  PhoneCall,
  RefreshCw,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import {
  deleteCompanion,
  deleteVoiceProfile,
  fetchCompanions,
  fetchVoiceProfiles,
  registerVoiceProfile,
  synthesizeVoiceTestPhrase,
  updateCompanion,
  uploadCompanionPhoto,
} from '../lib/api'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { Companion, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function VoiceLibraryPage() {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [profiles, setProfiles] = useState<VoiceProfile[]>([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const [editingId, setEditingId] = useState('')
  const [editName, setEditName] = useState('')
  const [editRelationship, setEditRelationship] = useState('')
  const [editLanguage, setEditLanguage] = useState('te-IN')
  const [editBiography, setEditBiography] = useState('')
  const [editPhoto, setEditPhoto] = useState<File | null>(null)

  const [confirmState, setConfirmState] = useState<{
    kind: 'companion' | 'voice'
    companion?: Companion
    voiceProfile?: VoiceProfile
  } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const loadData = async (includeArchived = showArchived) => {
    setLoading(true)
    setError('')
    try {
      const [comps, profs] = await Promise.all([
        fetchCompanions(includeArchived),
        fetchVoiceProfiles(),
      ])
      setCompanions(comps)
      setProfiles(profs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family people directory.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    Promise.all([fetchCompanions(showArchived, controller.signal), fetchVoiceProfiles()])
      .then(([comps, profs]) => {
        if (controller.signal.aborted) return
        setCompanions(comps)
        setProfiles(profs)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Unable to load family people directory.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [showArchived])

  const profileById = new Map(profiles.map((p) => [p.id, p]))

  const filteredCompanions = companions.filter((c) => {
    if (statusFilter === 'all') return true
    if (statusFilter === 'bulbul_preset') return c.voice_mode === 'bulbul_preset'
    if (statusFilter === 'archived') return Boolean(c.is_archived)
    return c.voice_status === statusFilter
  })

  const handleStartEdit = (c: Companion) => {
    setEditingId(c.id)
    setEditName(c.name)
    setEditRelationship(c.relationship)
    setEditLanguage(c.preferred_language)
    setEditBiography(c.biography)
    setEditPhoto(null)
    setError('')
  }

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault()
    setBusyId(id)
    setError('')
    try {
      await updateCompanion(id, {
        name: editName.trim(),
        relationship: editRelationship.trim(),
        preferred_language: editLanguage,
        biography: editBiography.trim(),
      })
      if (editPhoto) {
        await uploadCompanionPhoto(id, editPhoto)
      }
      setEditingId('')
      setEditPhoto(null)
      await loadData(showArchived)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update family profile.')
    } finally {
      setBusyId('')
    }
  }

  const handleToggleArchive = async (c: Companion) => {
    setBusyId(c.id)
    setError('')
    try {
      await updateCompanion(c.id, { is_archived: !c.is_archived })
      await loadData(showArchived)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update archive status.')
    } finally {
      setBusyId('')
    }
  }

  const handleRetryRegister = async (vpId: string) => {
    setBusyId(vpId)
    setError('')
    try {
      const updated = await registerVoiceProfile(vpId)
      setProfiles((prev) => prev.map((p) => (p.id === vpId ? updated : p)))
      await loadData(showArchived)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice registration failed.')
    } finally {
      setBusyId('')
    }
  }

  const handleTestPhrase = async (comp: Companion, vp: VoiceProfile) => {
    setBusyId(vp.id)
    setError('')
    try {
      const updated = await synthesizeVoiceTestPhrase(vp.id, {
        text: `Hello, this is a verified voice synthesis check in ${comp.name}'s private profile.`,
        language_code: comp.preferred_language || vp.language_code,
      })
      setProfiles((prev) => prev.map((p) => (p.id === vp.id ? updated : p)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate test speech.')
    } finally {
      setBusyId('')
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmState) return
    setConfirmBusy(true)
    setError('')
    try {
      if (confirmState.kind === 'voice' && confirmState.voiceProfile) {
        await deleteVoiceProfile(confirmState.voiceProfile.id)
      } else if (confirmState.kind === 'companion' && confirmState.companion) {
        await deleteCompanion(confirmState.companion.id)
      }
      setConfirmState(null)
      await loadData(showArchived)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setConfirmBusy(false)
    }
  }

  return (
    <div className="pb-20">
      <section className="band-forest pb-12 pt-10 sm:pt-12">
        <div className="archive-wide">
          <PageHeader
            tone="forest"
            eyebrow="Your circle"
            title="Family members"
            description="Personal stories, authorized voice profiles, and quiet conversation rooms for each member of your family."
            actions={
              <Link to="/companions/new" className="btn-coral whitespace-nowrap">
                Add a family member
              </Link>
            }
          />
        </div>
      </section>

      <div className="archive-wide mt-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E5DC] pb-4">
          <p className="font-sans text-sm text-[#747B70]">
            Showing {filteredCompanions.length} of {companions.length} family profiles
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-sans text-sm text-[#747B70]">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Show archived
            </label>
            <div className="flex items-center gap-2">
              <label htmlFor="vl-status-filter" className="font-sans text-xs font-semibold text-[#747B70]">
                Voice status
              </label>
              <select
                id="vl-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field min-h-[40px] w-auto py-1.5 text-xs"
              >
                <option value="all">All</option>
                <option value="active">Ready to talk</option>
                <option value="pending_registration">Voice setup pending</option>
                <option value="failed">Needs retry</option>
                <option value="bulbul_preset">Narrator voice</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
        </div>

        <ErrorAlert message={error} />

        {loading ? (
          <div className="grid gap-6 md:grid-cols-2" role="status" aria-label="Loading people">
            <div className="skeleton-stone h-48" />
            <div className="skeleton-stone h-48" />
          </div>
        ) : filteredCompanions.length === 0 ? (
          <EmptyState
            title="No matching family profiles"
            description="Add a family member with authorized voice consent to build their biography, memory collection, and voice space."
            action={
              <Link to="/companions/new" className="btn-primary">
                Add a family member
              </Link>
            }
          />
        ) : (
          <div className="space-y-6">
            {filteredCompanions.map((comp) => {
              const vp = comp.voice_profile_id ? profileById.get(comp.voice_profile_id) : undefined
              const isEditing = editingId === comp.id

              return (
                <article key={comp.id} className="paper-sheet p-6 sm:p-8">
                  {isEditing ? (
                    <form onSubmit={(e) => void handleSaveEdit(e, comp.id)} className="space-y-4">
                      <div className="flex items-center justify-between border-b border-[#E4E5DC] pb-3">
                        <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                          Edit {comp.name}&apos;s details
                        </h2>
                        <button
                          type="button"
                          onClick={() => setEditingId('')}
                          aria-label="Cancel editing"
                          className="btn-quiet"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          Cancel
                        </button>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-3">
                        <div>
                          <label className="field-label" htmlFor={`edit-name-${comp.id}`}>
                            Name
                          </label>
                          <input
                            id={`edit-name-${comp.id}`}
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="input-field"
                            required
                          />
                        </div>
                        <div>
                          <label className="field-label" htmlFor={`edit-rel-${comp.id}`}>
                            Relationship
                          </label>
                          <input
                            id={`edit-rel-${comp.id}`}
                            type="text"
                            value={editRelationship}
                            onChange={(e) => setEditRelationship(e.target.value)}
                            className="input-field"
                          />
                        </div>
                        <div>
                          <label className="field-label" htmlFor={`edit-lang-${comp.id}`}>
                            Primary language
                          </label>
                          <select
                            id={`edit-lang-${comp.id}`}
                            value={editLanguage}
                            onChange={(e) => setEditLanguage(e.target.value)}
                            className="input-field"
                          >
                            {SUPPORTED_LANGUAGES.map((l) => (
                              <option key={l.code} value={l.code}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="field-label" htmlFor={`edit-bio-${comp.id}`}>
                          Biography
                        </label>
                        <textarea
                          id={`edit-bio-${comp.id}`}
                          rows={2}
                          value={editBiography}
                          onChange={(e) => setEditBiography(e.target.value)}
                          className="input-field"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="btn-secondary cursor-pointer text-xs">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          {editPhoto ? editPhoto.name : 'Upload new portrait photo (optional)'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => setEditPhoto(e.target.files?.[0] || null)}
                            className="sr-only"
                          />
                        </label>
                        <button type="submit" disabled={busyId === comp.id} className="btn-primary">
                          Save changes
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-6">
                      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-4">
                          <PersonIdentity
                            name={comp.name}
                            photoUrl={comp.photo_url}
                            variant="arch"
                            tone="sage"
                            size="xl"
                            className="h-32 w-24 text-3xl"
                          />
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-editorial text-3xl font-normal text-[#28332B]">
                                <Link to={`/companions/${comp.id}`} className="hover:text-[#304A39]">
                                  {comp.name}
                                </Link>
                              </h2>
                              {comp.is_archived && <ArchiveLabel tone="muted">Archived</ArchiveLabel>}
                              {comp.is_deceased && <ArchiveLabel tone="terracotta">Memorial</ArchiveLabel>}
                            </div>
                            <p className="font-sans text-xs text-[#747B70]">
                              {[
                                comp.relationship,
                                getLanguageLabel(comp.preferred_language),
                                comp.birth_year ? `Born ${comp.birth_year}` : '',
                                `${comp.memory_count} preserved memories`,
                                `${comp.conversation_count} conversations`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <ArchiveLabel
                                tone={
                                  comp.voice_mode === 'bulbul_preset'
                                    ? 'muted'
                                    : comp.voice_status === 'active'
                                      ? 'forest'
                                      : comp.voice_status === 'failed'
                                        ? 'terracotta'
                                        : 'olive'
                                }
                              >
                                {comp.voice_mode === 'bulbul_preset'
                                  ? comp.bulbul_speaker
                                    ? `Narrator voice (${comp.bulbul_speaker})`
                                    : 'Narrator voice ready'
                                  : comp.voice_status === 'active'
                                    ? 'Cloned voice ready'
                                    : comp.voice_status === 'failed'
                                      ? 'Registration failed'
                                      : comp.voice_profile_id
                                        ? 'Consent verified'
                                        : 'No voice sample'}
                              </ArchiveLabel>
                              {comp.consent_authorizer_name && (
                                <span className="font-sans text-xs text-[#747B70]">
                                  Authorized by {comp.consent_authorizer_name}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Link to={`/call/${comp.id}`} className="btn-primary text-xs">
                            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                            Start conversation
                          </Link>
                          <Link to={`/companions/${comp.id}`} className="btn-secondary text-xs">
                            Open biography
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(comp)}
                            className="btn-secondary text-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busyId === comp.id}
                            onClick={() => void handleToggleArchive(comp)}
                            className="btn-secondary text-xs"
                          >
                            {comp.is_archived ? (
                              <>
                                <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                                Restore
                              </>
                            ) : (
                              <>
                                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                Archive
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {comp.biography && (
                        <p className="max-w-3xl font-sans text-sm leading-relaxed text-[#747B70]">
                          {comp.biography}
                        </p>
                      )}

                      {vp && (
                        <div className="stone-panel space-y-4 p-4 sm:p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-sans text-xs font-medium text-[#28332B]">
                              Authorized voice profile · Status: {vp.status.replace('_', ' ')}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {vp.status !== 'active' && (
                                <button
                                  type="button"
                                  disabled={busyId === vp.id}
                                  onClick={() => void handleRetryRegister(vp.id)}
                                  className="btn-secondary px-3 py-1.5 text-xs"
                                >
                                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                                  Register cloned voice
                                </button>
                              )}
                              {vp.status === 'active' && (
                                <button
                                  type="button"
                                  disabled={busyId === vp.id}
                                  onClick={() => void handleTestPhrase(comp, vp)}
                                  className="btn-secondary px-3 py-1.5 text-xs"
                                >
                                  <Volume2 className="h-3 w-3" aria-hidden="true" />
                                  Test saved voice
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmState({ kind: 'voice', voiceProfile: vp })}
                                className="btn-danger-outline px-3 py-1.5 text-xs"
                              >
                                Revoke voice consent
                              </button>
                            </div>
                          </div>

                          {vp.error_message && (
                            <p className="font-sans text-xs text-[#8E3F35]">{vp.error_message}</p>
                          )}

                          <div className="grid gap-4 lg:grid-cols-2">
                            <AudioWaveformPlayer
                              src={vp.reference_audio_url}
                              title="Original uploaded voice sample"
                              providerLabel={vp.reference_filename}
                            />
                            {vp.test_phrase_audio_url && (
                              <AudioWaveformPlayer
                                src={vp.test_phrase_audio_url}
                                title="AI-synthesized voice preview"
                                isAiGenerated
                                providerLabel="Sarvam cloned voice preview"
                              />
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E5DC] pt-3">
                        <span className="font-sans text-xs text-[#747B70]">
                          Last conversation: {comp.last_conversation_at ? new Date(comp.last_conversation_at).toLocaleDateString() : 'None recorded yet'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setConfirmState({ kind: 'companion', companion: comp })}
                          className="btn-danger-outline px-3 py-1.5 text-xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete profile
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'voice'
            ? 'Revoke voice consent'
            : confirmState?.companion
              ? `Delete ${confirmState.companion.name}`
              : 'Confirm deletion'
        }
        description={
          confirmState?.kind === 'voice' && confirmState.voiceProfile
            ? `Permanently delete ${confirmState.voiceProfile.family_member_name}'s reference voice sample and revoke voice synthesis consent?`
            : confirmState?.companion
              ? `Delete "${confirmState.companion.name}" and all isolated memories and conversations permanently?`
              : ''
        }
        confirmLabel={confirmState?.kind === 'voice' ? 'Revoke voice' : 'Delete profile'}
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => void handleConfirmAction()}
      />
    </div>
  )
}
