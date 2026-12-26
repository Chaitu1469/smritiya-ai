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
        fetchCompanions(),
        fetchPrivacyAudit().catch(() => []),
      ])
      setProfiles(profs)
      setCompanions(comps)
      setAuditEvents(audit)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load voice profiles.')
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
      setError('Select a 10–15 second voice sample clip first.')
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
      setError(
        err instanceof Error ? err.message : 'Failed to register voice with Sarvam Content Studio.',
      )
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
    <div>
      {/* Band 1: Calm Dark Walnut Stewardship Masthead + Live Ledger Summary */}
      <section className="band-walnut archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <ArchiveLabel tone="dark">Family Trust &amp; Stewardship Ledger</ArchiveLabel>
            <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
              Privacy, Consent &amp; Voice Governance
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">
              Family voices are sacred. Smritiya AI stores recordings locally, keeps Sarvam API keys strictly on the backend, never trains models on your audio, and enforces explicit consent plus instant revocation for voice cloning.
            </p>
          </div>

          <aside
            className="rounded-md border border-brass/40 bg-midnight/85 p-5 shadow-exhibition lg:col-span-5"
            aria-label="Live stewardship posture"
          >
            <p className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-soft">
              Archive Custody Posture
            </p>
            <dl className="divide-y divide-brass/20 font-sans text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-ivory/80">Companion Profiles</dt>
                <dd className="font-semibold tabular-nums text-warmwhite">{companions.length}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-ivory/80">Registered Voice Profiles</dt>
                <dd className="font-semibold tabular-nums text-warmwhite">{profiles.length}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-ivory/80">Original vs. AI Directory Split</dt>
                <dd className="font-semibold text-warmwhite">originals/ · generated/</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-ivory/80">Sarvam Key Isolation</dt>
                <dd className="font-semibold text-brass-soft">
                  {capabilities?.sarvam_api_configured ? 'Backend Active' : 'Awaiting .env key'}
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-brass/20 pt-3">
              <a href="/api/privacy/export" className="btn-brass w-full text-xs">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export All User Archive Data (JSON)
              </a>
            </div>
          </aside>
        </div>
      </section>

      {/* Band 2: Three Editorial Governance Pillars on Linen */}
      <section className="band-linen py-10">
        <div className="archive-container grid gap-6 md:grid-cols-3">
          <div className="border-l-2 border-deepforest/70 pl-5 space-y-2">
            <div className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-deepforest">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>01 · Private Storage</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              Private Storage &amp; Key Safety
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Recordings stay local inside separated <code className="rounded-sm bg-paper px-1.5 py-0.5 text-xs text-walnut">originals/</code> and{' '}
              <code className="rounded-sm bg-paper px-1.5 py-0.5 text-xs text-walnut">generated/</code> directories. Sarvam credentials never touch browser code.
            </p>
          </div>

          <div className="border-l-2 border-brass-dark/70 pl-5 space-y-2">
            <div className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-walnut">
              <ShieldCheck className="h-4 w-4 text-deepforest" aria-hidden="true" />
              <span>02 · Consent Gate</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              Explicit Voice Consent
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Content Studio voice cloning stays locked until the speaker confirms permission and rights. Generated speech is separated and labeled AI-Generated Audio.
            </p>
          </div>

          <div className="border-l-2 border-terracotta-dark/70 pl-5 space-y-2">
            <div className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-terracotta-dark">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>03 · Honesty Pledge</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-ink">
              Honest Integration Matrix
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Sarvam API key:{' '}
              <strong className="text-walnut">
                {capabilities?.sarvam_api_configured ? 'Configured' : 'Awaiting .env key'}
              </strong>
              . No fabricated transcripts, summaries, or cloned voices are ever simulated.
            </p>
          </div>
        </div>
      </section>

      {/* Band 3: Consented Voice Profile Registration & Registry */}
      <section className="band-ivory py-12">
        <div className="archive-container grid gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleOpenConsent}
            className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4 lg:col-span-5 sm:p-7"
          >
            <div className="border-b border-warmborder pb-3">
              <h2 className="font-serif text-2xl font-semibold text-ink">
                Register Consented Family Voice Profile
              </h2>
              <p className="mt-0.5 font-sans text-xs text-ink-muted">
                Provide a clean 10–15 second reference clip (minimum 5 seconds) to enable authorized Content Studio voice cloning.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="priv-member"
                  className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
                >
                  Family Member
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
                <label
                  htmlFor="priv-relationship"
                  className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
                >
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
              <label
                htmlFor="priv-language"
                className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
              >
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

            <label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-sm border-2 border-dashed border-inputborder bg-paper p-4 font-sans text-sm transition focus-within:ring-2 focus-within:ring-terracotta-dark hover:border-terracotta-dark">
              <Upload className="h-5 w-5 shrink-0 text-terracotta-dark" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-ink">
                {sampleFile ? sampleFile.name : 'Choose 10–15s WAV/MP3 reference clip...'}
              </span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setSampleFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>

            <ErrorAlert message={error} />

            <button type="submit" disabled={saving} className="btn-forest w-full">
              {saving ? 'Saving Profile...' : 'Review Consent & Save Voice Profile'}
            </button>
          </form>

          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-serif text-3xl font-semibold text-ink">
              Authorized Voice Profiles ({profiles.length})
            </h2>

            {loading ? (
              <div className="memoir-sheet space-y-3 p-6" role="status" aria-label="Loading voice profiles">
                <div className="skeleton-warm h-5 w-1/3 rounded-sm" />
                <div className="skeleton-warm h-12 w-full rounded-sm" />
              </div>
            ) : profiles.length === 0 ? (
              <div className="correspondence-paper p-8 text-sm text-ink-muted">
                No voice cloning profiles created yet. You can still use Standard AI Narration (Bulbul) without cloning any voice.
              </div>
            ) : (
              profiles.map((p) => (
                <div key={p.id} className="memoir-sheet space-y-3.5 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-warmborder pb-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-serif text-2xl font-semibold text-ink">
                        {p.family_member_name}
                      </h3>
                      <p className="break-words font-sans text-xs text-ink-muted">
                        {[p.relationship, getLanguageLabel(p.language_code)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <ArchiveLabel
                      tone={
                        p.status === 'active'
                          ? 'olive'
                          : p.status === 'failed'
                            ? 'burgundy'
                            : 'brass'
                      }
                    >
                      {p.status === 'active'
                        ? 'Active in Sarvam'
                        : p.status === 'failed'
                          ? 'Registration Failed'
                          : 'Consent Saved · Pending Key'}
                    </ArchiveLabel>
                  </div>

                  <p className="text-xs leading-relaxed text-ink-muted">{p.consent_statement}</p>

                  {p.error_message && (
                    <p className="rounded-sm border border-warmborder bg-linen px-3 py-2 font-sans text-xs text-ink-muted">
                      {p.error_message}
                    </p>
                  )}

                  <AudioWaveformPlayer
                    src={p.reference_audio_url}
                    title="Consented Reference Sample"
                  />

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
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-burgundy/50 bg-paper px-3.5 py-2 font-sans text-xs font-semibold text-burgundy-dark transition hover:bg-burgundy-soft"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Revoke Consent &amp; Delete
                    </button>
                  </div>
                </div>
              ))
            )}

            {companions.length > 0 && (
              <div className="space-y-3 border-t border-warmborder pt-6">
                <h3 className="font-serif text-2xl font-semibold text-ink">
                  Companion Consent &amp; Access Ledger ({companions.length})
                </h3>
                {companions.map((c) => (
                  <div key={c.id} className="memoir-sheet flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                    <div>
                      <p className="font-serif text-lg font-semibold text-ink">
                        {c.name} ({c.relationship || 'Family'})
                      </p>
                      <p className="text-ink-muted">
                        Authorizer: <strong>{c.consent_authorizer_name || c.name}</strong> · Access: {c.access_rule} ·{' '}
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
                      className="btn-outline border-burgundy/45 px-3 py-1.5 text-xs text-burgundy-dark"
                    >
                      Revoke Profile
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 border-t border-warmborder pt-6">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                <h3 className="font-serif text-2xl font-semibold text-ink">
                  Consent &amp; Deletion Audit Trail ({auditEvents.length})
                </h3>
              </div>
              {auditEvents.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No consent changes, data exports, or deletions logged yet.
                </p>
              ) : (
                <ul className="memoir-sheet max-h-64 divide-y divide-warmborder overflow-y-auto px-4 text-xs">
                  {auditEvents.map((ev) => (
                    <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-semibold uppercase tracking-wider text-terracotta-dark">
                          {ev.event_type.replace(/_/g, ' ')}
                        </span>{' '}
                        <span className="text-ink">— {ev.detail}</span>
                      </div>
                      <span className="tabular-nums text-ink-muted">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      <ConsentModal
        open={consentOpen}
        speakerName={familyName}
        onClose={() => setConsentOpen(false)}
        onConfirm={(details) => void handleCreateWithConsent(details)}
      />
    </div>
  )
}
