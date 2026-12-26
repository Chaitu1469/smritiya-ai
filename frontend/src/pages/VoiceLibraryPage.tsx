import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Pencil,
  PhoneCall,
  PlusCircle,
  RefreshCw,
  Trash2,
  UserCheck,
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
} from '../lib/api'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { Companion, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'
import { VoiceAvatar } from '../components/VoiceAvatar'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function VoiceLibraryPage() {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [profiles, setProfiles] = useState<VoiceProfile[]>([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  // Inline Edit Modal State
  const [editingId, setEditingId] = useState('')
  const [editName, setEditName] = useState('')
  const [editRelationship, setEditRelationship] = useState('')
  const [editLanguage, setEditLanguage] = useState('te-IN')
  const [editBiography, setEditBiography] = useState('')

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
      setError(err instanceof Error ? err.message : 'Unable to load voice library.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData(showArchived)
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
      setEditingId('')
      await loadData(showArchived)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update companion profile.')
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

  const handleRevokeVoice = async (vp: VoiceProfile) => {
    if (!window.confirm(`Revoke voice consent and permanently delete ${vp.family_member_name}'s reference voice sample?`)) return
    await deleteVoiceProfile(vp.id)
    await loadData(showArchived)
  }

  const handleDeleteCompanion = async (c: Companion) => {
    if (!window.confirm(`Delete "${c.name}" and all isolated memories and conversations permanently?`)) return
    await deleteCompanion(c.id)
    await loadData(showArchived)
  }

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2.5">
            <ArchiveLabel tone="accent">Voice Registry · Multi-Person Profiles</ArchiveLabel>
            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              Voice Library
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
              Manage individual family voice companions, monitor Sarvam Instant Voice Cloning status, test saved voices, edit metadata, or archive profiles.
            </p>
          </div>
          <Link to="/companions/new" className="btn-primary">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Create Voice Companion
          </Link>
        </div>
      </section>

      <section className="border-b border-[#243047] bg-[#0D1220] py-3.5">
        <div className="studio-container flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
            Showing {filteredCompanions.length} of {companions.length} profiles
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-sans text-xs text-[#9AA7BA]">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
              />
              Show Archived
            </label>
            <div className="flex items-center gap-2">
              <label htmlFor="vl-status-filter" className="font-sans text-xs font-medium text-[#9AA7BA]">
                Voice Status:
              </label>
              <select
                id="vl-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field min-h-[38px] w-auto py-1 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="active">Cloned Voice Ready (Active)</option>
                <option value="pending_registration">Consent Saved · Register Pending</option>
                <option value="failed">Registration Failed</option>
                <option value="bulbul_preset">Bulbul Preset Narrator</option>
                {showArchived && <option value="archived">Archived Only</option>}
              </select>
            </div>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-6">
        <ErrorAlert message={error} onRetry={() => void loadData(showArchived)} />

        {loading ? (
          <div className="surface-card p-8" role="status">
            <div className="skeleton-dark h-6 w-1/3 rounded" />
          </div>
        ) : filteredCompanions.length === 0 ? (
          <div className="surface-card p-9 text-center space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
              No matching voice profiles yet
            </h2>
            <p className="mx-auto max-w-xl text-sm text-[#9AA7BA]">
              Create an authorized profile with a clean reference recording or select a clearly labeled Bulbul preset voice.
            </p>
            <Link to="/companions/new" className="btn-primary">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create Voice Companion
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {filteredCompanions.map((comp) => {
              const vp = comp.voice_profile_id ? profileById.get(comp.voice_profile_id) : undefined
              const isEditing = editingId === comp.id

              return (
                <article key={comp.id} className="surface-card flex flex-col justify-between p-6 space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-start gap-4 border-b border-[#243047] pb-4">
                      <VoiceAvatar id={comp.id} name={comp.name} photoUrl={comp.photo_url} size="lg" />

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          <ArchiveLabel
                            tone={
                              comp.voice_status === 'active'
                                ? 'emerald'
                                : comp.voice_status === 'failed'
                                  ? 'danger'
                                  : 'accent'
                            }
                          >
                            {comp.voice_mode === 'bulbul_preset'
                              ? 'Bulbul Preset Narrator'
                              : comp.voice_status === 'active'
                                ? 'Cloned Voice Ready'
                                : comp.voice_status === 'failed'
                                  ? 'Clone Failed'
                                  : comp.voice_profile_id
                                    ? 'Consent Verified · Unregistered'
                                    : 'Draft Profile'}
                          </ArchiveLabel>
                          {comp.is_deceased && <ArchiveLabel tone="muted">Memorial</ArchiveLabel>}
                          {comp.is_archived && <ArchiveLabel tone="danger">Archived</ArchiveLabel>}
                        </div>

                        <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">{comp.name}</h2>
                        <p className="font-sans text-xs text-[#9AA7BA]">
                          {[comp.relationship, getLanguageLabel(comp.preferred_language), `${comp.memory_count} memories`]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="inline-flex items-center gap-1.5 font-sans text-[11px] text-[#4DD4A5]">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {comp.consent_authorized_at
                            ? `Authorized by ${comp.consent_authorizer_name || comp.name}`
                            : 'Consent not yet verified'}
                        </p>
                      </div>
                    </div>

                    {isEditing && (
                      <form
                        onSubmit={(e) => void handleSaveEdit(e, comp.id)}
                        className="space-y-3 rounded-lg border border-[#8B7CFF]/45 bg-[#0D1220] p-4"
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-mono-data text-xs uppercase tracking-[0.12em] text-[#8B7CFF]">
                            Edit Companion Profile
                          </p>
                          <button
                            type="button"
                            onClick={() => setEditingId('')}
                            className="text-[#9AA7BA] hover:text-[#F4F6FC]"
                            aria-label="Cancel editing"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Display name"
                            required
                            className="input-field min-h-[38px] py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={editRelationship}
                            onChange={(e) => setEditRelationship(e.target.value)}
                            placeholder="Relationship"
                            className="input-field min-h-[38px] py-1.5 text-xs"
                          />
                        </div>
                        <select
                          value={editLanguage}
                          onChange={(e) => setEditLanguage(e.target.value)}
                          className="input-field min-h-[38px] py-1.5 text-xs"
                        >
                          {SUPPORTED_LANGUAGES.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.label} ({l.nativeName})
                            </option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={editBiography}
                          onChange={(e) => setEditBiography(e.target.value)}
                          placeholder="Biography"
                          className="input-field min-h-[64px] py-1.5 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditingId('')} className="btn-outline px-3 py-1.5 text-xs">
                            Cancel
                          </button>
                          <button type="submit" disabled={busyId === comp.id} className="btn-primary px-3 py-1.5 text-xs">
                            Save Changes
                          </button>
                        </div>
                      </form>
                    )}

                    {vp && (
                      <div className="space-y-3 rounded-xl border border-[#243047] bg-[#0D1220] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-xs">
                          <span className="text-[#9AA7BA]">
                            Sample ({vp.sample_duration_seconds ? `${vp.sample_duration_seconds}s` : vp.reference_filename})
                          </span>
                          {vp.sarvam_voice_id && (
                            <span className="inline-flex items-center gap-1 text-[#4DD4A5]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ID {vp.sarvam_voice_id.slice(0, 10)}…
                            </span>
                          )}
                        </div>
                        <AudioWaveformPlayer
                          src={vp.reference_audio_url}
                          title={`Original Sample (${vp.reference_filename})`}
                          isAiGenerated={false}
                        />
                        {vp.test_phrase_audio_url && (
                          <AudioWaveformPlayer
                            src={vp.test_phrase_audio_url}
                            title="AI Cloned Voice Test Phrase"
                            isAiGenerated={true}
                            providerLabel="Sarvam Instant Voice Cloning"
                          />
                        )}
                        {vp.error_message && (
                          <p className="font-sans text-xs text-[#FF9BA2]">{vp.error_message}</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {vp.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleRetryRegister(vp.id)}
                              disabled={busyId === vp.id}
                              className="btn-outline px-3 py-1.5 text-xs"
                            >
                              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                              {vp.status === 'failed' ? 'Retry Cloning' : 'Register with Sarvam'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleTestPhrase(comp, vp)}
                            disabled={vp.status !== 'active' || busyId === vp.id}
                            className="btn-outline px-3 py-1.5 text-xs"
                          >
                            <Volume2 className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                            Test Voice
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRevokeVoice(vp)}
                            className="btn-danger px-3 py-1.5 text-xs"
                          >
                            Revoke Voice
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#243047] pt-3">
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/call/${comp.id}`} className="btn-voice px-3.5 text-xs">
                        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                        Start Conversation
                      </Link>
                      <Link to={`/companions/${comp.id}`} className="btn-outline px-3.5 text-xs">
                        Open
                      </Link>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(comp)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:border-[#8B7CFF]/60 hover:text-[#F4F6FC]"
                        aria-label={`Edit ${comp.name}`}
                        title="Edit profile"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === comp.id}
                        onClick={() => void handleToggleArchive(comp)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:border-[#46D9C6]/60 hover:text-[#A5F3E5]"
                        aria-label={comp.is_archived ? `Restore ${comp.name}` : `Archive ${comp.name}`}
                        title={comp.is_archived ? 'Restore profile' : 'Archive profile'}
                      >
                        {comp.is_archived ? (
                          <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Archive className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCompanion(comp)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:border-[#FF6B75]/60 hover:text-[#FF9BA2]"
                        aria-label={`Delete companion ${comp.name}`}
                        title="Delete permanently"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
