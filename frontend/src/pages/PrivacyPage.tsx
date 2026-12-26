import { useEffect, useState } from 'react'
import { CheckCircle2, Download, History, Lock, ShieldCheck, Trash2, Upload } from 'lucide-react'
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
import { ConsentModal } from '../components/ConsentModal'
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
      setError(err instanceof Error ? err.message : 'Unable to load privacy & consent ledger.')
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
      setError(err instanceof Error ? err.message : 'Failed to register voice with Sarvam Content Studio.')
    }
  }

  const handleRevoke = async (profile: VoiceProfile) => {
    if (
      !window.confirm(
        `Revoke consent and permanently delete ${profile.family_member_name}'s voice sample and Sarvam voice ID?`,
      )
    ) {
      return
    }
    setError('')
    try {
      await deleteVoiceProfile(profile.id)
      setProfiles((prev) => prev.filter((p) => p.id !== profile.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke voice profile.')
    }
  }

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-10 pt-8 sm:pb-12 sm:pt-10">
        <div className="studio-container grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <ArchiveLabel tone="emerald">Trust &amp; Governance Ledger</ArchiveLabel>
            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              Privacy, Consent &amp; Voice Governance
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
              Family voice assets remain local inside isolated directories, API keys never touch frontend code, no audio is used for third-party model training, and every voice identity is strictly revocable.
            </p>
          </div>

          <aside
            className="surface-elevated p-5 lg:col-span-5"
            aria-label="Custody posture"
          >
            <p className="mb-3 font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#46D9C6]">
              Archive Custody Summary
            </p>
            <dl className="divide-y divide-[#243047] text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9AA7BA]">Companion Profiles</dt>
                <dd className="font-mono-data font-semibold text-[#F4F6FC]">{companions.length}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9AA7BA]">Voice Profiles</dt>
                <dd className="font-mono-data font-semibold text-[#F4F6FC]">{profiles.length}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9AA7BA]">Original / AI Split</dt>
                <dd className="font-mono-data font-semibold text-[#F4F6FC]">originals/ · generated/</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#9AA7BA]">Sarvam Key Isolation</dt>
                <dd className="font-mono-data font-semibold text-[#4DD4A5]">
                  {capabilities?.sarvam_api_configured ? 'Backend Active' : 'Awaiting backend/.env'}
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-[#243047] pt-3">
              <a href="/api/privacy/export" className="btn-voice w-full text-xs">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export User Data Archive (JSON)
              </a>
            </div>
          </aside>
        </div>
      </section>

      <section className="border-b border-[#243047] bg-[#0D1220] py-8">
        <div className="studio-container grid gap-6 md:grid-cols-3">
          <div className="surface-card p-5 space-y-2">
            <div className="flex items-center gap-2 font-mono-data text-xs uppercase tracking-[0.14em] text-[#4DD4A5]">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>01 · Key &amp; Disk Custody</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[#F4F6FC]">Backend-Only Credentials</h2>
            <p className="text-xs leading-relaxed text-[#9AA7BA]">
              Sarvam credentials stay strictly inside <code className="text-[#A5F3E5]">backend/.env</code>. Original and AI-synthesized audio stay physically isolated.
            </p>
          </div>

          <div className="surface-card p-5 space-y-2">
            <div className="flex items-center gap-2 font-mono-data text-xs uppercase tracking-[0.14em] text-[#8B7CFF]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>02 · Consent Gate</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[#F4F6FC]">Explicit Authorization</h2>
            <p className="text-xs leading-relaxed text-[#9AA7BA]">
              Voice cloning cannot execute without documented speaker or family authorization and clear AI-Generated labeling.
            </p>
          </div>

          <div className="surface-card p-5 space-y-2">
            <div className="flex items-center gap-2 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>03 · Zero Fabrication</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[#F4F6FC]">Grounded Responses Only</h2>
            <p className="text-xs leading-relaxed text-[#9AA7BA]">
              No fabricated transcripts, fake cloned voices, or hallucinated memories are ever presented.
            </p>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 grid gap-8 lg:grid-cols-12">
        <form onSubmit={handleOpenConsent} className="surface-card space-y-4 p-6 lg:col-span-5 sm:p-7">
          <div className="border-b border-[#243047] pb-3">
            <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
              Register Consented Voice Profile
            </h2>
            <p className="mt-0.5 text-xs text-[#9AA7BA]">
              Upload a clean 10-15 second sample (minimum 5s) with explicit authorization.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="priv-member" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Speaker Name
              </label>
              <input
                id="priv-member"
                type="text"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="e.g., Thatha"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="priv-relationship" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Relationship
              </label>
              <input
                id="priv-relationship"
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="e.g., Grandfather"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor="priv-language" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
              Spoken Language
            </label>
            <select
              id="priv-language"
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value)}
              className="input-field"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>

          <label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-[#243047] bg-[#0D1220] p-4 text-sm transition hover:border-[#8B7CFF]">
            <Upload className="h-5 w-5 shrink-0 text-[#46D9C6]" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-[#9AA7BA]">
              {sampleFile ? sampleFile.name : 'Choose 10-15s WAV/MP3 reference clip...'}
            </span>
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => setSampleFile(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
          </label>

          <ErrorAlert message={error} />

          <button type="submit" disabled={saving} className="btn-primary w-full">
            {saving ? 'Saving Profile...' : 'Review Consent & Save Profile'}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-7">
          <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
            Authorized Voice Profiles ({profiles.length})
          </h2>

          {loading ? (
            <div className="surface-card space-y-3 p-6" role="status" aria-label="Loading voice profiles">
              <div className="skeleton-dark h-5 w-1/3 rounded" />
              <div className="skeleton-dark h-12 w-full rounded" />
            </div>
          ) : profiles.length === 0 ? (
            <div className="surface-card p-8 text-sm text-[#9AA7BA]">
              No voice cloning profiles registered yet. Standard AI Narration (Bulbul) remains available separately without cloning any personal voice.
            </div>
          ) : (
            profiles.map((p) => (
              <div key={p.id} className="surface-card space-y-3.5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#243047] pb-3">
                  <div className="min-w-0">
                    <h3 className="break-words font-display text-xl font-semibold text-[#F4F6FC]">
                      {p.family_member_name}
                    </h3>
                    <p className="break-words font-sans text-xs text-[#9AA7BA]">
                      {[p.relationship, getLanguageLabel(p.language_code)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <ArchiveLabel
                    tone={p.status === 'active' ? 'emerald' : p.status === 'failed' ? 'danger' : 'accent'}
                  >
                    {p.status === 'active'
                      ? 'Active in Sarvam'
                      : p.status === 'failed'
                        ? 'Registration Failed'
                        : 'Consent Verified · Unregistered'}
                  </ArchiveLabel>
                </div>

                <p className="text-xs leading-relaxed text-[#9AA7BA]">{p.consent_statement}</p>

                {p.error_message && (
                  <p className="rounded-lg border border-[#FF6B75]/40 bg-[#FF6B75]/10 px-3 py-2 text-xs text-[#FF9BA2]">
                    {p.error_message}
                  </p>
                )}

                <AudioWaveformPlayer src={p.reference_audio_url} title="Consented Reference Sample" />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {p.status !== 'active' && (
                    <button
                      type="button"
                      onClick={() => void handleRegisterSarvam(p.id)}
                      className="btn-outline px-3 py-1.5 text-xs"
                    >
                      Register with Content Studio
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRevoke(p)}
                    className="btn-danger px-3.5 py-2 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke Consent &amp; Delete
                  </button>
                </div>
              </div>
            ))
          )}

          {companions.length > 0 && (
            <div className="space-y-3 border-t border-[#243047] pt-6">
              <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">
                Companion Access Ledger ({companions.length})
              </h3>
              {companions.map((c) => (
                <div key={c.id} className="surface-card flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                  <div>
                    <p className="font-display text-base font-semibold text-[#F4F6FC]">
                      {c.name} ({c.relationship || 'Family'})
                    </p>
                    <p className="text-[#9AA7BA]">
                      Authorizer: <strong className="text-[#F4F6FC]">{c.consent_authorizer_name || c.name}</strong> · Access: {c.access_rule} ·{' '}
                      {c.is_deceased ? 'Memorial Safeguard Active' : 'Living Profile'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`Delete companion "${c.name}" and revoke all access?`)) return
                      await deleteCompanion(c.id)
                      setCompanions((prev) => prev.filter((x) => x.id !== c.id))
                    }}
                    className="btn-danger px-3 py-1.5 text-xs"
                  >
                    Revoke Profile
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3 border-t border-[#243047] pt-6">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#8B7CFF]" aria-hidden="true" />
              <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">
                Consent &amp; Deletion Audit Trail ({auditEvents.length})
              </h3>
            </div>
            {auditEvents.length === 0 ? (
              <p className="text-xs text-[#9AA7BA]">No consent changes, exports, or deletions logged yet.</p>
            ) : (
              <ul className="surface-card max-h-64 divide-y divide-[#243047] overflow-y-auto px-4 text-xs">
                {auditEvents.map((ev) => (
                  <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-mono-data font-medium uppercase tracking-wider text-[#46D9C6]">
                        {ev.event_type.replace(/_/g, ' ')}
                      </span>{' '}
                      <span className="text-[#9AA7BA]">— {ev.detail}</span>
                    </div>
                    <span className="font-mono-data text-[#64748B]">
                      {new Date(ev.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConsentModal
        open={consentOpen}
        speakerName={familyName}
        onClose={() => setConsentOpen(false)}
        onConfirm={(details) => void handleCreateWithConsent(details)}
      />
    </div>
  )
}
