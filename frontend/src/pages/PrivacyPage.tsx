import { useEffect, useState } from 'react'
import { Download, ShieldCheck, Trash2, Upload } from 'lucide-react'
import {
  createVoiceProfile,
  deleteCompanion,
  deleteVoiceProfile,
  fetchCompanions,
  fetchPrivacyAudit,
  fetchVoiceProfiles,
  registerVoiceProfile,
} from '../lib/api'
import { SUPPORTED_LANGUAGES, getLanguageLabel } from '../lib/languages'
import type { AuditEvent, CapabilitiesStatus, Companion, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ConsentModal } from '../components/ConsentModal'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

interface PrivacyPageProps {
  capabilities: CapabilitiesStatus | null
}

export function PrivacyPage({ capabilities }: PrivacyPageProps) {
  const [profiles, setProfiles] = useState<VoiceProfile[]>([])
  const [companions, setCompanions] = useState<Companion[]>([])
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [familyName, setFamilyName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [languageCode, setLanguageCode] = useState('te-IN')
  const [sampleFile, setSampleFile] = useState<File | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const [confirmState, setConfirmState] = useState<{
    kind: 'voice' | 'companion'
    voiceProfile?: VoiceProfile
    companion?: Companion
  } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const loadProfiles = async () => {
    setLoading(true)
    try {
      const [profs, comps, audit] = await Promise.all([
        fetchVoiceProfiles(),
        fetchCompanions(true),
        fetchPrivacyAudit().catch(() => []),
      ])
      setProfiles(profs)
      setCompanions(comps)
      setAuditEvents(audit)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load privacy records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadProfiles()
  }, [])

  const handleOpenConsent = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!familyName.trim()) {
      setError('Enter the family member name before uploading a voice sample.')
      return
    }
    if (!sampleFile) {
      setError('Select a 10-15 second voice sample clip first.')
      return
    }
    setConsentOpen(true)
  }

  const handleCreateWithConsent = async (details: {
    speakerName: string
    rightsConfirmed: boolean
  }) => {
    setConsentOpen(false)
    if (!sampleFile) return
    setSaving(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', sampleFile)
      fd.append('family_member_name', familyName.trim())
      fd.append('relationship', relationship.trim())
      fd.append('language_code', languageCode)
      fd.append('consent_granted', 'true')
      fd.append('consent_rights_confirmed', String(details.rightsConfirmed))
      fd.append('consent_speaker_name', details.speakerName)
      fd.append('register_with_sarvam', 'true')

      const created = await createVoiceProfile(fd)
      setProfiles((prev) => [created, ...prev])
      setFamilyName('')
      setRelationship('')
      setSampleFile(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create consented voice profile.')
    } finally {
      setSaving(false)
    }
  }

  const handleRegisterSarvam = async (profileId: string) => {
    setError('')
    try {
      const updated = await registerVoiceProfile(profileId)
      setProfiles((prev) => prev.map((p) => (p.id === profileId ? updated : p)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register voice with Sarvam.')
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmState) return
    setConfirmBusy(true)
    setError('')
    try {
      if (confirmState.kind === 'voice' && confirmState.voiceProfile) {
        const targetId = confirmState.voiceProfile.id
        await deleteVoiceProfile(targetId)
        setProfiles((prev) => prev.filter((p) => p.id !== targetId))
      } else if (confirmState.kind === 'companion' && confirmState.companion) {
        const targetId = confirmState.companion.id
        await deleteCompanion(targetId)
        setCompanions((prev) => prev.filter((x) => x.id !== targetId))
      }
      setConfirmState(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete revocation.')
    } finally {
      setConfirmBusy(false)
    }
  }

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-10">
        <PageHeader
          eyebrow="Custody & Consent"
          title="Privacy & consent"
          description="Your family recordings remain local, API credentials stay on the server, and every voice identity can be reviewed, exported, or revoked anytime."
          actions={
            <a href="/api/privacy/export" className="btn-secondary">
              <Download className="h-4 w-4" aria-hidden="true" />
              Export archive (JSON)
            </a>
          }
        />

        {/* Safeguard Commitments */}
        <div className="grid gap-5 md:grid-cols-3">
          <div className="paper-sheet space-y-1.5 p-5">
            <h2 className="font-editorial text-xl text-[#28332B]">Server-only credentials</h2>
            <p className="font-sans text-xs leading-relaxed text-[#747B70]">
              Sarvam credentials stay strictly inside backend configuration ({capabilities?.sarvam_api_configured ? 'Active' : 'Pending'}). Original and AI-synthesized files stay in separate directories.
            </p>
          </div>
          <div className="paper-sheet space-y-1.5 p-5">
            <h2 className="font-editorial text-xl text-[#28332B]">Explicit voice consent</h2>
            <p className="font-sans text-xs leading-relaxed text-[#747B70]">
              No voice sample is sent to cloning services without documented family authorization and clear AI-generated labeling on playback.
            </p>
          </div>
          <div className="paper-sheet space-y-1.5 p-5">
            <h2 className="font-editorial text-xl text-[#28332B]">Revocable anytime</h2>
            <p className="font-sans text-xs leading-relaxed text-[#747B70]">
              Revoking a voice permanently deletes stored sample clips, derived speech profiles, and logs an entry in the custody ledger below.
            </p>
          </div>
        </div>

        <ErrorAlert message={error} />

        <div className="grid gap-10 lg:grid-cols-12">
          <form onSubmit={handleOpenConsent} className="paper-sheet h-fit space-y-4 p-6 lg:col-span-5">
            <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-2xl font-normal text-[#28332B]">
              Register voice consent
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="priv-name" className="field-label">
                  Family member *
                </label>
                <input
                  id="priv-name"
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="priv-rel" className="field-label">
                  Relationship
                </label>
                <input
                  id="priv-rel"
                  type="text"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label htmlFor="priv-lang" className="field-label">
                Primary language
              </label>
              <select
                id="priv-lang"
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="input-field"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="stone-panel flex cursor-pointer items-center gap-2.5 p-3 font-sans text-xs text-[#28332B]">
              <Upload className="h-4 w-4 text-[#304A39]" aria-hidden="true" />
              <span className="flex-1 truncate">
                {sampleFile ? sampleFile.name : 'Select 10-15s voice clip (WAV, MP3)'}
              </span>
              <input
                type="file"
                accept="audio/*,.wav,.mp3,.m4a,.ogg"
                onChange={(e) => setSampleFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            <button type="submit" disabled={saving} className="btn-primary w-full">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Registering...' : 'Review consent & save'}
            </button>
          </form>

          <div className="space-y-8 lg:col-span-7">
            <section className="space-y-4">
              <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                Authorized voice samples ({profiles.length})
              </h2>

              {loading ? (
                <div className="skeleton-stone h-36" role="status" aria-label="Loading consent ledger" />
              ) : profiles.length === 0 ? (
                <EmptyState
                  title="No voice profiles registered yet"
                  description="Authorized speaking clips appear here alongside revocation controls."
                />
              ) : (
                <div className="space-y-4">
                  {profiles.map((p) => (
                    <div key={p.id} className="paper-sheet space-y-3 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-editorial text-xl text-[#28332B]">
                            {p.family_member_name}
                          </h3>
                          <p className="font-sans text-xs text-[#747B70]">
                            {[p.relationship, getLanguageLabel(p.language_code), `Authorized by ${p.consent_speaker_name}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <ArchiveLabel tone={p.status === 'active' ? 'forest' : 'terracotta'}>
                          {p.status.replace('_', ' ')}
                        </ArchiveLabel>
                      </div>

                      {p.error_message && (
                        <p className="font-sans text-xs text-[#8E3F35]">{p.error_message}</p>
                      )}

                      <AudioWaveformPlayer
                        src={p.reference_audio_url}
                        title="Original uploaded voice sample"
                      />

                      <div className="flex flex-wrap justify-between gap-2 pt-1">
                        {p.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleRegisterSarvam(p.id)}
                            className="btn-secondary px-3 py-1.5 text-xs"
                          >
                            Register with Sarvam
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmState({ kind: 'voice', voiceProfile: p })}
                          className="btn-danger-outline px-3 py-1.5 text-xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Revoke &amp; delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {companions.length > 0 && (
              <section className="space-y-3 border-t border-[#E4E5DC] pt-6">
                <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                  Family profile permissions ({companions.length})
                </h2>
                <div className="paper-sheet divide-y divide-[#E4E5DC]">
                  {companions.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                      <div>
                        <p className="font-sans text-sm font-medium text-[#28332B]">
                          {c.name} {c.relationship ? `(${c.relationship})` : ''}
                        </p>
                        <p className="text-[#747B70]">
                          Authorizer: {c.consent_authorizer_name || c.name} · Access: {c.access_rule.replace('_', ' ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmState({ kind: 'companion', companion: c })}
                        className="btn-danger-outline px-3 py-1 text-xs"
                      >
                        Revoke profile
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-3 border-t border-[#E4E5DC] pt-6">
              <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                Consent &amp; custody trail ({auditEvents.length})
              </h2>
              {auditEvents.length === 0 ? (
                <p className="font-sans text-xs text-[#747B70]">
                  No consent updates, exports, or revocations logged yet.
                </p>
              ) : (
                <ul className="paper-sheet max-h-64 divide-y divide-[#E4E5DC] overflow-y-auto px-5 font-sans text-xs">
                  {auditEvents.map((ev) => (
                    <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span>
                        <strong className="font-medium text-[#28332B]">
                          {ev.event_type.replace(/_/g, ' ')}
                        </strong>{' '}
                        <span className="text-[#747B70]">— {ev.detail}</span>
                      </span>
                      <span className="text-[#747B70]">{new Date(ev.created_at).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>

      <ConsentModal
        open={consentOpen}
        speakerName={familyName}
        onClose={() => setConsentOpen(false)}
        onConfirm={(details) => void handleCreateWithConsent(details)}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title="Confirm revocation"
        description={
          confirmState?.kind === 'voice' && confirmState.voiceProfile
            ? `Revoke consent and permanently delete ${confirmState.voiceProfile.family_member_name}'s reference audio and cloned voice ID?`
            : confirmState?.companion
              ? `Permanently delete "${confirmState.companion.name}" and revoke all access?`
              : ''
        }
        confirmLabel="Revoke permanently"
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => void handleConfirmAction()}
      />
    </div>
  )
}
