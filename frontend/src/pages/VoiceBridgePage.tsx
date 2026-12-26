import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Languages, Loader2, ShieldCheck, Trash2, Upload } from 'lucide-react'
import {
  createVoiceBridgeOutput,
  createVoiceProfile,
  deleteVoiceBridgeOutput,
  fetchMemory,
  fetchVoiceBridgeOutputs,
  fetchVoiceProfiles,
} from '../lib/api'
import { SUPPORTED_LANGUAGES, getLanguageLabel } from '../lib/languages'
import type { Memory, VoiceBridgeOutput, VoiceProfile } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConsentModal } from '../components/ConsentModal'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'

export function VoiceBridgePage() {
  const { id } = useParams<{ id: string }>()
  const [memory, setMemory] = useState<Memory | null>(null)
  const [outputs, setOutputs] = useState<VoiceBridgeOutput[]>([])
  const [profiles, setProfiles] = useState<VoiceProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [targetLanguage, setTargetLanguage] = useState('en-IN')
  const [bridgeMode, setBridgeMode] = useState<'cloned_voice' | 'bulbul_tts' | 'text_only'>('cloned_voice')
  const [selectedProfileId, setSelectedProfileId] = useState('')
  const [consentChecked, setConsentChecked] = useState(false)
  const [generating, setGenerating] = useState(false)

  const [newSampleFile, setNewSampleFile] = useState<File | null>(null)
  const [consentModalOpen, setConsentModalOpen] = useState(false)

  const loadData = async () => {
    if (!id) return
    setLoading(true)
    try {
      const [m, outs, profs] = await Promise.all([
        fetchMemory(id),
        fetchVoiceBridgeOutputs(id),
        fetchVoiceProfiles(),
      ])
      setMemory(m)
      setOutputs(outs)
      setProfiles(profs)
      const active = profs.find((p) => p.status === 'active') || profs[0]
      if (active) setSelectedProfileId(active.id)
      if (!active) setBridgeMode('bulbul_tts')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load voice bridge data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [id])

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id) return
    setError('')
    if (bridgeMode === 'cloned_voice' && !consentChecked) {
      setError(
        'Confirm speaker consent for cloned voice output, or choose Standard AI Voice (Bulbul) / Text-Only.',
      )
      return
    }
    setGenerating(true)
    try {
      const created = await createVoiceBridgeOutput(id, {
        target_language: targetLanguage,
        mode: bridgeMode,
        voice_profile_id: bridgeMode === 'cloned_voice' ? selectedProfileId || null : null,
        consent_confirmed: bridgeMode === 'cloned_voice' ? consentChecked : false,
      })
      setOutputs((prev) => [created, ...prev])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice Bridge generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  const handleQuickProfileCreate = async (details: {
    speakerName: string
    rightsConfirmed: boolean
  }) => {
    setConsentModalOpen(false)
    if (!newSampleFile || !memory) return
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', newSampleFile)
      fd.append('family_member_name', memory.family_member_name || details.speakerName)
      fd.append('relationship', memory.relationship)
      fd.append('language_code', memory.detected_language || memory.spoken_language || 'te-IN')
      fd.append('consent_granted', 'true')
      fd.append('consent_rights_confirmed', String(details.rightsConfirmed))
      fd.append('consent_speaker_name', details.speakerName)
      fd.append('register_with_sarvam', 'true')

      const profile = await createVoiceProfile(fd)
      setProfiles((prev) => [profile, ...prev])
      setSelectedProfileId(profile.id)
      setBridgeMode('cloned_voice')
      setNewSampleFile(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save voice profile.')
    }
  }

  const handleDeleteOutput = async (outputId: string) => {
    await deleteVoiceBridgeOutput(outputId)
    setOutputs((prev) => prev.filter((o) => o.id !== outputId))
  }

  if (loading) {
    return (
      <section className="band-ivory py-12">
        <div className="archive-container">
          <h1 className="sr-only">Loading Multilingual Voice Bridge</h1>
          <div className="memoir-sheet space-y-4 p-8" role="status" aria-label="Loading Voice Bridge">
            <div className="skeleton-warm h-5 w-44 rounded-sm" />
            <div className="skeleton-warm h-9 w-2/3 rounded-sm" />
            <div className="skeleton-warm h-24 w-full rounded-sm" />
          </div>
        </div>
      </section>
    )
  }

  if (!memory) {
    return (
      <section className="band-ivory py-12">
        <div className="archive-container space-y-3">
          <h1 className="font-serif text-3xl font-semibold text-ink">Voice Bridge Unavailable</h1>
          <ErrorAlert message={error || 'Memory not found.'} />
        </div>
      </section>
    )
  }

  const hasText = Boolean(
    (memory.detailed_story || memory.edited_transcript || memory.transcript || memory.short_summary).trim(),
  )

  return (
    <div>
      {/* Band 1: Deep Burgundy & Walnut Source Voice Header */}
      <section className="band-burgundy archive-grain border-b border-brass/30 pb-10 pt-6 sm:pb-12 sm:pt-8">
        <div className="archive-container relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to={`/memories/${memory.id}`}
              className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 break-words font-sans text-xs font-medium uppercase tracking-[0.16em] text-brass-soft hover:text-warmwhite"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              Back to {memory.title}
            </Link>
            <Link
              to="/privacy"
              className="inline-flex min-h-[44px] items-center font-sans text-xs font-semibold uppercase tracking-[0.14em] text-brass-soft hover:text-warmwhite hover:underline"
            >
              Manage Voice Consent &amp; Revocation →
            </Link>
          </div>

          <div className="space-y-2 border-t border-brass/25 pt-5">
            <ArchiveLabel tone="dark">Across Generations &amp; Languages</ArchiveLabel>
            <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
              Multilingual Voice Bridge
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">
              Source Heritage Language:{' '}
              <strong className="text-warmwhite">
                {getLanguageLabel(memory.detected_language || memory.spoken_language)}
              </strong>
              . Original recordings remain untouched and visually separate from AI-generated speech across the 12 supported Sarvam languages.
            </p>
          </div>

          <AudioWaveformPlayer
            src={memory.original_audio_url}
            title={`Original: ${memory.title}`}
            downloadFilename={memory.original_filename}
          />
        </div>
      </section>

      {/* Band 2: Split Heritage Dialogue Canvas */}
      <section className="band-ivory py-12">
        <div className="archive-container space-y-8">
          <EditorialDivider label="Source Heritage ↔ Translated Dialogue" />

          {!hasText && (
            <div className="rounded-sm border border-brass/50 bg-paper p-4 font-sans text-sm text-ink shadow-soft">
              This memory has no transcript or story text yet.{' '}
              <Link to={`/memories/${memory.id}`} className="font-semibold text-terracotta-dark underline">
                Transcribe or enter text on the memory page first
              </Link>{' '}
              before translating or synthesizing speech.
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleGenerate}
              className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-5 lg:col-span-5 sm:p-7"
            >
              <div className="border-b border-warmborder pb-3">
                <h2 className="font-serif text-2xl font-semibold text-ink">
                  Translate &amp; Speak Across Languages
                </h2>
                <p className="mt-0.5 font-sans text-xs text-ink-muted">
                  Only supported Sarvam languages and verified synthesis routes are offered.
                </p>
              </div>

              <div>
                <label
                  htmlFor="vb-target-lang"
                  className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                >
                  Target Language
                </label>
                <select
                  id="vb-target-lang"
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
                  className="input-field"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="space-y-2.5">
                <legend className="block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Audio Synthesis Mode (Honest &amp; Consent-Gated)
                </legend>

                <label
                  className={`flex items-start gap-2.5 rounded-sm border p-3.5 text-sm shadow-soft transition ${
                    bridgeMode === 'cloned_voice'
                      ? 'border-terracotta-dark bg-brass-soft/65'
                      : 'border-warmborder bg-paper hover:border-brass-dark'
                  }`}
                >
                  <input
                    type="radio"
                    name="bridgeMode"
                    value="cloned_voice"
                    checked={bridgeMode === 'cloned_voice'}
                    onChange={() => setBridgeMode('cloned_voice')}
                    className="mt-1"
                  />
                  <div>
                    <p className="font-sans font-semibold text-ink">
                      Consented Voice Clone (Sarvam Content Studio IVC)
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Preserves the family member&apos;s voice identity across 12 supported languages when explicit consent and a registered sample exist.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 rounded-sm border p-3.5 text-sm shadow-soft transition ${
                    bridgeMode === 'bulbul_tts'
                      ? 'border-terracotta-dark bg-brass-soft/65'
                      : 'border-warmborder bg-paper hover:border-brass-dark'
                  }`}
                >
                  <input
                    type="radio"
                    name="bridgeMode"
                    value="bulbul_tts"
                    checked={bridgeMode === 'bulbul_tts'}
                    onChange={() => setBridgeMode('bulbul_tts')}
                    className="mt-1"
                  />
                  <div>
                    <p className="font-sans font-semibold text-ink">
                      Standard AI Narrator (Bulbul Fallback)
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Natural Indian-language narrator without cloning anyone&apos;s personal voice. Always clearly labeled AI-generated.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 rounded-sm border p-3.5 text-sm shadow-soft transition ${
                    bridgeMode === 'text_only'
                      ? 'border-terracotta-dark bg-brass-soft/65'
                      : 'border-warmborder bg-paper hover:border-brass-dark'
                  }`}
                >
                  <input
                    type="radio"
                    name="bridgeMode"
                    value="text_only"
                    checked={bridgeMode === 'text_only'}
                    onChange={() => setBridgeMode('text_only')}
                    className="mt-1"
                  />
                  <div>
                    <p className="font-sans font-semibold text-ink">Translated Text Only</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Translate the story cleanly using Sarvam 105B with zero synthesized audio.
                    </p>
                  </div>
                </label>
              </fieldset>

              {bridgeMode === 'cloned_voice' && (
                <div className="space-y-3 rounded-sm border border-olive/45 bg-olive-soft p-4 text-sm">
                  <div>
                    <label
                      htmlFor="vb-profile-select"
                      className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-deepforest"
                    >
                      Consented Voice Profile
                    </label>
                    <select
                      id="vb-profile-select"
                      value={selectedProfileId}
                      onChange={(e) => setSelectedProfileId(e.target.value)}
                      className="input-field bg-paper"
                    >
                      <option value="">Select a consented profile...</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.family_member_name} (
                          {p.status === 'active'
                            ? 'Ready'
                            : p.status === 'failed'
                              ? 'Registration Failed'
                              : 'Consent Saved · Pending Key'}
                          )
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2.5 rounded-sm border border-warmborder bg-paper p-3.5 font-sans text-xs">
                    <p className="font-semibold text-ink">
                      Need to add a 10–15s consented sample for {memory.family_member_name || 'this speaker'}?
                    </p>
                    <label className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-sm border border-dashed border-inputborder bg-ivory/60 px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-terracotta-dark hover:border-terracotta-dark">
                      <Upload className="h-4 w-4 shrink-0 text-terracotta-dark" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-ink">
                        {newSampleFile ? newSampleFile.name : 'Choose 10–15s audio reference clip...'}
                      </span>
                      <input
                        type="file"
                        accept="audio/*"
                        aria-label="Upload consented voice reference sample"
                        onChange={(e) => setNewSampleFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                    {newSampleFile && (
                      <button
                        type="button"
                        onClick={() => setConsentModalOpen(true)}
                        className="btn-forest w-full px-3 py-2 text-xs"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                        Grant Consent &amp; Register
                      </button>
                    )}
                  </div>

                  <label className="flex items-start gap-2 font-sans text-xs text-ink">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded-sm"
                    />
                    <span>
                      I confirm explicit permission to generate this AI-labeled voice translation for private family use.
                    </span>
                  </label>
                </div>
              )}

              <ErrorAlert message={error} />

              <button type="submit" disabled={generating || !hasText} className="btn-primary w-full">
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Languages className="h-4 w-4" />
                )}
                {generating ? 'Generating Voice Bridge...' : 'Translate & Generate Bridge'}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-3xl font-semibold text-ink">
                  Translated Memoir &amp; Audio ({outputs.length})
                </h2>
                <span className="font-sans text-xs uppercase tracking-[0.16em] text-ink-muted">
                  AI-Generated Separation
                </span>
              </div>

              {outputs.length === 0 ? (
                <div className="correspondence-paper p-9 text-center text-sm text-ink-muted">
                  No Voice Bridge outputs generated for this memory yet. Choose a target language on the left to bridge this story across generations.
                </div>
              ) : (
                outputs.map((out) => (
                  <article key={out.id} className="correspondence-paper space-y-4 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <ArchiveLabel tone="burgundy">
                          <Languages className="h-3 w-3" aria-hidden="true" />
                          {getLanguageLabel(out.source_language)} →{' '}
                          {getLanguageLabel(out.target_language)}
                        </ArchiveLabel>
                        <ArchiveLabel tone="paper">
                          {out.audio_provider === 'content-studio-ivc'
                            ? 'Content Studio IVC'
                            : out.audio_provider === 'bulbul:v4-flash'
                              ? 'Bulbul AI Narrator'
                              : 'Text Translation Only'}
                        </ArchiveLabel>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteOutput(out.id)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-ink-muted transition hover:bg-burgundy-soft hover:text-burgundy-dark"
                        aria-label="Delete generated output"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {out.error_message && (
                      <p className="rounded-sm border border-warmborder bg-ivory px-3.5 py-2 font-sans text-xs text-ink-muted">
                        {out.error_message}
                      </p>
                    )}

                    <p className="break-words whitespace-pre-wrap py-2 font-body text-base leading-[1.8] text-ink">
                      {out.translated_text}
                    </p>

                    {out.generated_audio_url && (
                      <AudioWaveformPlayer
                        src={out.generated_audio_url}
                        title={`Translated (${getLanguageLabel(out.target_language)})`}
                        isAiGenerated={true}
                        providerLabel={out.audio_provider}
                        downloadFilename={`smritiya-${out.target_language}-${out.id.slice(0, 8)}.wav`}
                      />
                    )}
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      <ConsentModal
        open={consentModalOpen}
        speakerName={memory.family_member_name}
        onClose={() => setConsentModalOpen(false)}
        onConfirm={(details) => void handleQuickProfileCreate(details)}
      />
    </div>
  )
}
