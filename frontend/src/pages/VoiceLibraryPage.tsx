import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  PhoneCall,
  PlusCircle,
  RefreshCw,
  Trash2,
  UserCheck,
  Volume2,
} from 'lucide-react'
import {
  deleteCompanion,
  deleteVoiceProfile,
  fetchCompanions,
  fetchVoiceProfiles,
  registerVoiceProfile,
  synthesizeVoiceTestPhrase,
} from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { Companion, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function VoiceLibraryPage() {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [profiles, setProfiles] = useState<VoiceProfile[]>([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, profs] = await Promise.all([fetchCompanions(), fetchVoiceProfiles()])
      setCompanions(comps)
      setProfiles(profs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family voice library.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const profileById = new Map(profiles.map((p) => [p.id, p]))

  const filteredCompanions = companions.filter((c) => {
    if (statusFilter === 'all') return true
    if (statusFilter === 'bulbul_preset') return c.voice_mode === 'bulbul_preset'
    return c.voice_status === statusFilter
  })

  const handleRetryRegister = async (vpId: string) => {
    setBusyId(vpId)
    setError('')
    try {
      const updated = await registerVoiceProfile(vpId)
      setProfiles((prev) => prev.map((p) => (p.id === vpId ? updated : p)))
      await loadData()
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
        text: `Namaste, this is a consented voice test preserved in ${comp.name}'s family sanctuary.`,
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
    if (!window.confirm(`Revoke voice consent and delete ${vp.family_member_name}'s voice sample permanently?`)) return
    await deleteVoiceProfile(vp.id)
    await loadData()
  }

  const handleDeleteCompanion = async (c: Companion) => {
    if (!window.confirm(`Delete "${c.name}" and all isolated memories permanently?`)) return
    await deleteCompanion(c.id)
    await loadData()
  }

  return (
    <div>
      <section className="band-midnight archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-3">
            <ArchiveLabel tone="dark">Module I &amp; II · Multi-Person Voice Registry</ArchiveLabel>
            <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
              Family Voice Library
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">
              Inspect every companion profile, check voice-cloning lifecycle status (Draft, Sample Validated, Consent Verified, Active, or Failed), test saved voices, or manage permissions.
            </p>
          </div>
          <Link to="/companions/new" className="btn-brass">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Create Family Voice Profile
          </Link>
        </div>
      </section>

      <section className="band-linen py-4">
        <div className="archive-container flex flex-wrap items-center justify-between gap-3">
          <p className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Showing {filteredCompanions.length} of {companions.length} companions
          </p>
          <div className="flex items-center gap-2">
            <label htmlFor="vl-status-filter" className="font-sans text-xs font-semibold text-ink-muted">
              Voice Lifecycle Filter:
            </label>
            <select
              id="vl-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-auto py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="active">Cloned Voice Ready (Active)</option>
              <option value="pending_registration">Consent Saved · Key Pending</option>
              <option value="failed">Registration Failed</option>
              <option value="bulbul_preset">Bulbul Preset Narrator</option>
            </select>
          </div>
        </div>
      </section>

      <section className="band-ivory py-12">
        <div className="archive-container space-y-6">
          <ErrorAlert message={error} onRetry={() => void loadData()} />

          {loading ? (
            <div className="memoir-sheet p-8" role="status">
              <div className="skeleton-warm h-6 w-1/3 rounded-sm" />
            </div>
          ) : filteredCompanions.length === 0 ? (
            <div className="correspondence-paper p-9 text-center space-y-4">
              <h2 className="font-serif text-3xl font-semibold text-ink">
                Your family memory archive starts here.
              </h2>
              <p className="mx-auto max-w-xl text-sm text-ink-muted">
                No family voice companions match this filter yet. Create an authorized profile with a clean 10–15 second reference clip or select a clearly labeled Bulbul narrator.
              </p>
              <Link to="/companions/new" className="btn-primary">
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Create First Voice Companion
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {filteredCompanions.map((comp) => {
                const vp = comp.voice_profile_id ? profileById.get(comp.voice_profile_id) : undefined
                return (
                  <article key={comp.id} className="memoir-sheet flex flex-col justify-between p-6 space-y-5">
                    <div className="flex items-start gap-4 border-b border-warmborder pb-4">
                      {comp.photo_url ? (
                        <img
                          src={comp.photo_url}
                          alt={`${comp.name} portrait`}
                          className="h-20 w-20 shrink-0 rounded-sm border border-warmborder object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-sm border border-brass/50 bg-walnut font-serif text-2xl font-semibold text-brass-soft">
                          {comp.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          <ArchiveLabel
                            tone={
                              comp.voice_status === 'active'
                                ? 'olive'
                                : comp.voice_status === 'failed'
                                  ? 'burgundy'
                                  : 'brass'
                            }
                          >
                            {comp.voice_mode === 'bulbul_preset'
                              ? 'Bulbul Preset Narrator'
                              : comp.voice_status === 'active'
                                ? 'Cloned Voice Ready'
                                : comp.voice_status === 'failed'
                                  ? 'Clone Failed'
                                  : comp.voice_profile_id
                                    ? 'Consent Saved · Awaiting Key'
                                    : 'Draft Profile'}
                          </ArchiveLabel>
                          {comp.is_deceased && <ArchiveLabel tone="dark">Memorial Keepsake</ArchiveLabel>}
                        </div>
                        <h2 className="font-serif text-2xl font-semibold text-ink">{comp.name}</h2>
                        <p className="font-sans text-xs text-ink-muted">
                          {[comp.relationship, getLanguageLabel(comp.preferred_language), `${comp.memory_count} memories`]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="font-sans text-[11px] text-deepforest inline-flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {comp.consent_authorized_at
                            ? `Authorized by ${comp.consent_authorizer_name || comp.name}`
                            : 'Consent not yet verified'}
                        </p>
                      </div>
                    </div>

                    {vp && (
                      <div className="space-y-3 rounded-sm border border-warmborder bg-ivory/75 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-xs">
                          <span className="font-semibold text-walnut">
                            Reference Clip ({vp.sample_duration_seconds ? `${vp.sample_duration_seconds}s` : vp.reference_filename})
                          </span>
                          {vp.sarvam_voice_id && (
                            <span className="inline-flex items-center gap-1 text-deepforest font-semibold">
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
                            providerLabel="Sarvam Content Studio IVC"
                          />
                        )}
                        {vp.error_message && (
                          <p className="font-sans text-xs text-burgundy-dark">{vp.error_message}</p>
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
                              {vp.status === 'failed' ? 'Retry Registration' : 'Register with Sarvam'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleTestPhrase(comp, vp)}
                            disabled={vp.status !== 'active' || busyId === vp.id}
                            className="btn-outline px-3 py-1.5 text-xs"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Test Saved Voice
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRevokeVoice(vp)}
                            className="btn-outline px-3 py-1.5 text-xs hover:border-burgundy hover:text-burgundy-dark"
                          >
                            Revoke Voice
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-warmborder pt-3">
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/call/${comp.id}`} className="btn-forest px-4 text-xs">
                          <PhoneCall className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                          Start Call
                        </Link>
                        <Link to={`/companions/${comp.id}`} className="btn-outline px-4 text-xs">
                          Open Sanctuary
                        </Link>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCompanion(comp)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted hover:border-burgundy hover:text-burgundy-dark"
                        aria-label={`Delete companion ${comp.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
