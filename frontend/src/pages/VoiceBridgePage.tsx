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
      <div className="studio-container py-12">
        <h1 className="sr-only">Loading Multilingual Voice Bridge</h1>
        <div className="surface-card space-y-4 p-8" role="status" aria-label="Loading Voice Bridge">
          <div className="skeleton-dark h-5 w-44 rounded" />
          <div className="skeleton-dark h-9 w-2/3 rounded" />
          <div className="skeleton-dark h-24 w-full rounded" />
        </div>
      </div>
    )
  }

  if (!memory) {
    return (
      <div className="studio-container space-y-3 py-12">
        <h1 className="font-display text-3xl font-semibold text-[#F4F6FC]">Voice Bridge Unavailable</h1>
        <ErrorAlert message={error || 'Memory not found.'} />
      </div>
    )
  }

  const hasText = Boolean(
    (memory.detailed_story || memory.edited_transcript || memory.transcript || memory.short_summary).trim(),
  )

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-10 pt-6 sm:pb-12 sm:pt-8">
        <div className="studio-container space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to={`/memories/${memory.id}`}
              className="inline-flex min-h-[42px] min-w-0 items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6] hover:text-[#A5F3E5]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              Back to {memory.title}
            </Link>
            <Link
              to="/privacy"
              className="inline-flex min-h-[42px] items-center font-mono-data text-xs uppercase tracking-[0.14em] text-[#8B7CFF] hover:text-[#A5F3E5]"
            >
              Manage Voice Consent →
            </Link>
          </div>

          <div className="space-y-2 border-t border-[#243047] pt-5">
            <ArchiveLabel tone="accent">Multilingual Cross-Generation Bridge</ArchiveLabel>
            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              Multilingual Voice Bridge
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
              Source Language:{' '}
              <strong className="text-[#F4F6FC]">
                {getLanguageLabel(memory.detected_language || memory.spoken_language)}
              </strong>
              . Original recordings remain separate from AI-translated speech across Sarvam&apos;s supported Indian languages.
            </p>
          </div>

          <AudioWaveformPlayer
            src={memory.original_audio_url}
            title={`Original: ${memory.title}`}
            downloadFilename={memory.original_filename}
          />
        </div>
      </section>

      <div className="studio-container mt-8 space-y-8">
        <EditorialDivider label="Source Speech ↔ Translated Output" />

        {!hasText && (
          <div className="surface-card border-[#8B7CFF]/45 p-4 text-sm text-[#9AA7BA]">
            This memory has no transcript or story text yet.{' '}
            <Link to={`/memories/${memory.id}`} className="font-semibold text-[#46D9C6] underline">
              Transcribe or enter text on the memory page first
            </Link>{' '}
            before translating or synthesizing speech.
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleGenerate} className="surface-card space-y-5 p-6 lg:col-span-5 sm:p-7">
            <div className="border-b border-[#243047] pb-3">
              <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                Translate &amp; Speak Across Languages
              </h2>
              <p className="mt-0.5 text-xs text-[#9AA7BA]">
                Verified Sarvam 105B translation paired with consent-gated voice output.
              </p>
            </div>

            <div>
              <label htmlFor="vb-target-lang" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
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
              <legend className="block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                Audio Synthesis Mode
              </legend>

              <label
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm transition ${
                  bridgeMode === 'cloned_voice'
                    ? 'border-[#8B7CFF] bg-[#182235]'
                    : 'border-[#243047] bg-[#0D1220] hover:border-[#8B7CFF]/45'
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
                  <p className="font-semibold text-[#F4F6FC]">
                    Consented Voice Clone (Sarvam IVC)
                  </p>
                  <p className="mt-0.5 text-xs text-[#9AA7BA]">
                    Speaks translated text using a registered, consented voice profile.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm transition ${
                  bridgeMode === 'bulbul_tts'
                    ? 'border-[#46D9C6] bg-[#182235]'
                    : 'border-[#243047] bg-[#0D1220] hover:border-[#46D9C6]/45'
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
                  <p className="font-semibold text-[#F4F6FC]">
                    Standard AI Narrator (Bulbul Preset)
                  </p>
                  <p className="mt-0.5 text-xs text-[#9AA7BA]">
                    Natural narrator voice without cloning any family member&apos;s personal voice.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm transition ${
                  bridgeMode === 'text_only'
                    ? 'border-[#8B7CFF] bg-[#182235]'
                    : 'border-[#243047] bg-[#0D1220] hover:border-[#8B7CFF]/45'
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
                  <p className="font-semibold text-[#F4F6FC]">Translated Text Only</p>
                  <p className="mt-0.5 text-xs text-[#9AA7BA]">
                    Translate story cleanly with Sarvam 105B with zero synthesized audio.
                  </p>
                </div>
              </label>
            </fieldset>

            {bridgeMode === 'cloned_voice' && (
              <div className="space-y-3 rounded-xl border border-[#4DD4A5]/35 bg-[#0D1220] p-4 text-sm">
                <div>
                  <label htmlFor="vb-profile-select" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#4DD4A5]">
                    Consented Voice Profile
                  </label>
                  <select
                    id="vb-profile-select"
                    value={selectedProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    className="input-field"
                  >
                    <option value="">Select a consented profile...</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.family_member_name} ({p.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2.5 rounded-lg border border-[#243047] bg-[#121A29] p-3 text-xs">
                  <p className="font-semibold text-[#F4F6FC]">
                    Register quick 10-15s sample for {memory.family_member_name || 'this speaker'}:
                  </p>
                  <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#243047] bg-[#0D1220] px-3 py-2.5 hover:border-[#8B7CFF]">
                    <Upload className="h-4 w-4 shrink-0 text-[#46D9C6]" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-[#9AA7BA]">
                      {newSampleFile ? newSampleFile.name : 'Choose reference clip...'}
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
                      className="btn-voice w-full px-3 py-2 text-xs"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Grant Consent &amp; Register
                    </button>
                  )}
                </div>

                <label className="flex items-start gap-2 text-xs text-[#9AA7BA]">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>
                    I confirm explicit permission to generate this AI-labeled voice translation for private family use.
                  </span>
                </label>
              </div>
            )}

            <ErrorAlert message={error} />

            <button type="submit" disabled={generating || !hasText} className="btn-primary w-full">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
              {generating ? 'Generating Voice Bridge...' : 'Translate & Generate Bridge'}
            </button>
          </form>

          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
                Translated Output ({outputs.length})
              </h2>
              <span className="font-mono-data text-xs uppercase tracking-[0.14em] text-[#64748B]">
                AI-Generated Separation
              </span>
            </div>

            {outputs.length === 0 ? (
              <div className="surface-card p-9 text-center text-sm text-[#9AA7BA]">
                No Voice Bridge outputs generated yet. Pick a target language on the left to translate and speak this memory.
              </div>
            ) : (
              outputs.map((out) => (
                <article key={out.id} className="surface-card space-y-4 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243047] pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <ArchiveLabel tone="accent">
                        <Languages className="h-3 w-3" aria-hidden="true" />
                        {getLanguageLabel(out.source_language)} → {getLanguageLabel(out.target_language)}
                      </ArchiveLabel>
                      <ArchiveLabel tone="voice">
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
                      className="btn-danger px-2.5 py-1.5 text-xs"
                      aria-label="Delete generated output"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {out.error_message && (
                    <p className="rounded-lg border border-[#FF6B75]/40 bg-[#FF6B75]/10 px-3.5 py-2 text-xs text-[#FF9BA2]">
                      {out.error_message}
                    </p>
                  )}

                  <p className="break-words whitespace-pre-wrap py-1 text-base leading-[1.8] text-[#F4F6FC]">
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

      <ConsentModal
        open={consentModalOpen}
        speakerName={memory.family_member_name}
        onClose={() => setConsentModalOpen(false)}
        onConfirm={(details) => void handleQuickProfileCreate(details)}
      />
    </div>
  )
}
