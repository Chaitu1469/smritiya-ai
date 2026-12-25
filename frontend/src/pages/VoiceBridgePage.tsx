import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Languages, Loader2, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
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
      setError('Confirm speaker consent for cloned voice output, or choose Standard AI Voice (Bulbul) / Text-Only.')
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
    return <div className="memoir-sheet p-8 text-center font-sans text-sm text-sepia">Loading Multilingual Voice Bridge...</div>
  }

  if (!memory) {
    return <ErrorAlert message={error || 'Memory not found.'} />
  }

  const hasText = Boolean((memory.detailed_story || memory.edited_transcript || memory.transcript || memory.short_summary).trim())

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={`/memories/${memory.id}`} className="inline-flex min-h-[40px] items-center gap-1.5 font-sans text-sm font-medium text-sepia hover:text-ink">
          <ArrowLeft className="h-4 w-4" />
          Back to {memory.title}
        </Link>
        <Link to="/privacy" className="font-sans text-xs font-semibold text-olive-dark hover:underline">
          Manage Voice Consent &amp; Revocation →
        </Link>
      </div>

      {/* Contrasting Dark Walnut Source Anchor */}
      <section className="exhibition-panel space-y-5 p-6 sm:p-8">
        <div className="space-y-1.5">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.2em] text-gold">
            ✦ Across Generations &amp; Languages ✦
          </p>
          <h1 className="font-serif text-3xl font-semibold text-paper sm:text-4xl">
            Multilingual Voice Bridge
          </h1>
          <p className="text-sm text-antique/90">
            Source Heritage Language:{' '}
            <strong className="text-paper">{getLanguageLabel(memory.detected_language || memory.spoken_language)}</strong>. Original recordings always remain untouched and visually separate.
          </p>
        </div>

        <AudioWaveformPlayer
          src={memory.original_audio_url}
          title={`Original: ${memory.title}`}
          downloadFilename={memory.original_filename}
        />
      </section>

      <div className="heirloom-divider font-sans text-xs uppercase tracking-[0.2em]">
        <span>✦ Source Heritage ↔ Translated Connection ✦</span>
      </div>

      {!hasText && (
        <div className="rounded-xl border border-gold/55 bg-paper p-4 font-sans text-sm text-ink shadow-soft">
          This memory has no transcript or story text yet.{' '}
          <Link to={`/memories/${memory.id}`} className="font-semibold text-copper-dark underline">
            Transcribe or enter text on the memory page first
          </Link>{' '}
          before translating or synthesizing speech.
        </div>
      )}

      {/* Split Composition: Source Controls (Antique Cream) vs Translated Output (Ivory Paper) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleGenerate} className="antique-folio space-y-5 p-6 sm:p-7">
          <h2 className="border-b border-warmborder pb-2.5 font-serif text-2xl font-semibold text-ink">
            Translate &amp; Speak Across Languages
          </h2>

          <div>
            <label className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Target Language
            </label>
            <select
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

          <div className="space-y-2.5">
            <label className="block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
              Audio Synthesis Mode (Honest &amp; Consent-Gated)
            </label>

            <label className="flex items-start gap-2.5 rounded-lg border border-warmborder bg-paper p-3.5 text-sm shadow-soft">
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
                <p className="mt-0.5 text-xs text-sepia">
                  Preserves the family member&apos;s voice identity across 12 languages when explicit consent and a registered sample exist.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-lg border border-warmborder bg-paper p-3.5 text-sm shadow-soft">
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
                <p className="mt-0.5 text-xs text-sepia">
                  Natural Indian-language narrator without cloning anyone&apos;s personal voice. Always clearly labeled AI-generated.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-lg border border-warmborder bg-paper p-3.5 text-sm shadow-soft">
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
                <p className="mt-0.5 text-xs text-sepia">
                  Translate the story cleanly using Sarvam 105B with zero synthesized audio.
                </p>
              </div>
            </label>
          </div>

          {bridgeMode === 'cloned_voice' && (
            <div className="space-y-3 rounded-xl border border-olive/35 bg-olive-soft/75 p-4 text-sm">
              <div>
                <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-olive-dark">
                  Consented Voice Profile
                </label>
                <select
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

              <div className="rounded-lg border border-warmborder bg-paper p-3 font-sans text-xs">
                <p className="mb-1.5 font-semibold text-ink">
                  Need to add a 10–15s consented sample for {memory.family_member_name || 'this speaker'}?
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setNewSampleFile(e.target.files?.[0] ?? null)}
                    className="text-xs"
                  />
                  {newSampleFile && (
                    <button
                      type="button"
                      onClick={() => setConsentModalOpen(true)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Grant Consent &amp; Register
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-start gap-2 font-sans text-xs text-ink">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded"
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

        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Translated Memoir &amp; Audio ({outputs.length})
          </h2>

          {outputs.length === 0 ? (
            <div className="correspondence-paper p-8 text-center text-sm text-sepia">
              No Voice Bridge outputs generated for this memory yet. Choose a target language on the left to connect this story across languages.
            </div>
          ) : (
            outputs.map((out) => (
              <div key={out.id} className="correspondence-paper space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder/80 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-burgundy-soft px-2.5 py-0.5 font-sans text-xs font-semibold text-burgundy-dark">
                      <Sparkles className="h-3 w-3" />
                      {getLanguageLabel(out.source_language)} → {getLanguageLabel(out.target_language)}
                    </span>
                    <span className="rounded border border-warmborder bg-antique/55 px-2.5 py-0.5 font-sans text-[11px] font-medium text-sepia">
                      {out.audio_provider === 'content-studio-ivc'
                        ? 'Content Studio IVC'
                        : out.audio_provider === 'bulbul:v4-flash'
                          ? 'Bulbul AI Narrator'
                          : 'Text Translation Only'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteOutput(out.id)}
                    className="rounded-lg p-1.5 text-sepia hover:bg-antique/70 hover:text-burgundy"
                    aria-label="Delete generated output"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {out.error_message && (
                  <p className="rounded-lg border border-warmborder bg-antique/55 px-3 py-2 font-sans text-xs text-sepia">
                    {out.error_message}
                  </p>
                )}

                <p className="whitespace-pre-wrap rounded-lg border border-warmborder/70 bg-paper p-4 text-sm leading-relaxed text-ink">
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
              </div>
            ))
          )}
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
