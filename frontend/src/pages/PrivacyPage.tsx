import { useEffect, useState } from 'react'
import { CheckCircle2, Lock, ShieldCheck, Trash2, Upload } from 'lucide-react'
import {
  createVoiceProfile,
  deleteVoiceProfile,
  fetchVoiceProfiles,
  registerVoiceProfile,
} from '../lib/api'
import { SUPPORTED_LANGUAGES, getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConsentModal } from '../components/ConsentModal'
import { ErrorAlert } from '../components/StatusBanner'

interface PrivacyPageProps {
  capabilities: CapabilitiesStatus | null
}

export function PrivacyPage({ capabilities }: PrivacyPageProps) {
  const [profiles, setProfiles] = useState<VoiceProfile[]>([])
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
      setProfiles(await fetchVoiceProfiles())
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
    <div className="space-y-8">
      {/* Calm Stewardship Header */}
      <section className="memoir-sheet border-l-4 border-l-olive p-6 sm:p-8">
        <div className="space-y-2">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.2em] text-olive-dark">
            ✦ Family Trust &amp; Stewardship ✦
          </p>
          <h1 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
            Privacy, Consent &amp; Voice Governance
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-sepia">
            Family voices are sacred. Smritiya AI stores recordings locally, keeps API keys strictly on the backend, never trains models on your audio, and enforces explicit consent and one-click revocation for voice cloning.
          </p>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="memoir-sheet space-y-2 p-5">
          <Lock className="h-5 w-5 text-olive" />
          <h2 className="font-serif text-xl font-semibold text-ink">Private Storage &amp; Key Safety</h2>
          <p className="text-sm leading-relaxed text-sepia">
            Recordings are stored locally in separated <code className="rounded bg-antique/70 px-1.5 py-0.5 text-xs">originals/</code> and <code className="rounded bg-antique/70 px-1.5 py-0.5 text-xs">generated/</code> directories. Sarvam keys never touch browser code.
          </p>
        </div>
        <div className="memoir-sheet space-y-2 p-5">
          <ShieldCheck className="h-5 w-5 text-olive" />
          <h2 className="font-serif text-xl font-semibold text-ink">Explicit Voice Consent</h2>
          <p className="text-sm leading-relaxed text-sepia">
            Content Studio voice cloning is locked until the speaker confirms permission and rights. Generated speech is always labeled AI-Generated Audio.
          </p>
        </div>
        <div className="memoir-sheet space-y-2 p-5">
          <CheckCircle2 className="h-5 w-5 text-gold-dark" />
          <h2 className="font-serif text-xl font-semibold text-ink">Honest Integration Matrix</h2>
          <p className="text-sm leading-relaxed text-sepia">
            Sarvam API key:{' '}
            <strong className="text-espresso">{capabilities?.sarvam_api_configured ? 'Configured' : 'Awaiting .env key'}</strong>.
            No fabricated transcripts, summaries, or cloned voices are ever simulated.
          </p>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleOpenConsent} className="antique-folio space-y-4 p-6 sm:p-7">
          <h2 className="border-b border-warmborder pb-2 font-serif text-2xl font-semibold text-ink">
            Register Consented Family Voice Profile
          </h2>
          <p className="font-sans text-xs text-sepia">
            Provide a clean 10–15 second reference clip (minimum 5 seconds) to enable authorized Content Studio voice cloning.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              placeholder="Family Member (e.g., Thatha)"
              className="input-field"
            />
            <input
              type="text"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="Relationship (e.g., Grandfather)"
              className="input-field"
            />
          </div>

          <select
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

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-warmborder bg-paper p-4 font-sans text-sm transition hover:border-copper">
            <Upload className="h-5 w-5 text-copper" />
            <span className="text-ink">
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

          <button type="submit" disabled={saving} className="btn-secondary w-full">
            {saving ? 'Saving Profile...' : 'Review Consent & Save Voice Profile'}
          </button>
        </form>

        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Authorized Voice Profiles ({profiles.length})
          </h2>

          {loading ? (
            <div className="memoir-sheet space-y-3 p-6">
              <div className="skeleton-warm h-5 w-1/3 rounded" />
              <div className="skeleton-warm h-12 w-full rounded" />
            </div>
          ) : profiles.length === 0 ? (
            <div className="correspondence-paper p-6 text-sm text-sepia">
              No voice cloning profiles created yet. You can still use Standard AI Narration (Bulbul) without cloning any voice.
            </div>
          ) : (
            profiles.map((p) => (
              <div key={p.id} className="memoir-sheet space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-ink">
                      {p.family_member_name}
                    </h3>
                    <p className="font-sans text-xs text-sepia">
                      {[p.relationship, getLanguageLabel(p.language_code)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-sans text-xs font-semibold ${
                      p.status === 'active'
                        ? 'bg-olive-soft text-olive-dark'
                        : p.status === 'failed'
                          ? 'bg-burgundy-soft text-burgundy-dark'
                          : 'border border-warmborder bg-antique/65 text-sepia'
                    }`}
                  >
                    {p.status === 'active'
                      ? 'Active in Sarvam'
                      : p.status === 'failed'
                        ? 'Registration Failed'
                        : 'Consent Saved · Pending Key'}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-sepia">{p.consent_statement}</p>

                {p.error_message && (
                  <p className="rounded-lg border border-warmborder bg-antique/55 px-3 py-2 font-sans text-xs text-sepia">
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
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-burgundy/45 bg-paper px-3 py-1.5 font-sans text-xs font-semibold text-burgundy-dark transition hover:bg-burgundy-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke Consent &amp; Delete
                  </button>
                </div>
              </div>
            ))
          )}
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
