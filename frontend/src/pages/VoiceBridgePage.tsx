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
        'Confirm speaker consent for cloned voice output, or choose Standard AI voice (Bulbul) / text translation.',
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
      setError(err instanceof Error ? err.message : 'Translation & speech generation failed.')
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
      <div className="archive-wide py-12">
        <div className="paper-sheet space-y-4 p-8" role="status" aria-label="Loading Voice Bridge">
          <div className="skeleton-stone h-5 w-44" />
          <div className="skeleton-stone h-9 w-2/3" />
        </div>
      </div>
    )
  }

  if (!memory) {
    return (
      <div className="archive-wide space-y-4 py-12">
        <ErrorAlert message={error || 'Memory not found.'} />
        <Link to="/vault" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Memories
        </Link>
      </div>
    )
  }

  const sourceLangLabel = getLanguageLabel(memory.detected_language || memory.spoken_language)

  return (
    <div className="pb-20">
      <section className="border-b border-[#E4E5DC] bg-[#FFFFFF] pb-10 pt-8 sm:pt-10">
        <div className="archive-wide space-y-5">
          <Link
            to={`/memories/${memory.id}`}
            className="inline-flex min-h-[38px] items-center gap-1.5 font-sans text-sm text-[#747B70] hover:text-[#28332B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to memory
          </Link>

          <div className="space-y-2 border-t border-[#E4E5DC] pt-5">
            <ArchiveLabel tone="olive">Multilingual Voice Bridge</ArchiveLabel>
            <h1 className="font-editorial text-3xl font-normal text-[#28332B] sm:text-4xl">
              Share stories across generations
            </h1>
            <p className="max-w-2xl font-sans text-sm leading-relaxed text-[#747B70]">
              Translate “{memory.title}” from {sourceLangLabel} into another language. Original recordings stay strictly separate from AI-generated audio.
            </p>
          </div>
        </div>
      </section>

      <div className="archive-wide mt-10 space-y-10">
        <ErrorAlert message={error} />

        {/* Original vs Target Language Controls */}
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="paper-sheet space-y-4 p-6 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[#E4E5DC] pb-2">
              <h2 className="font-editorial text-xl font-normal text-[#28332B]">
                Original voice ({sourceLangLabel})
              </h2>
              <ArchiveLabel tone="forest">Authentic original</ArchiveLabel>
            </div>
            <AudioWaveformPlayer
              src={memory.original_audio_url}
              title={memory.title}
              providerLabel={memory.family_member_name || memory.original_filename}
            />
            {(memory.edited_transcript || memory.transcript) && (
              <p className="stone-panel max-h-56 overflow-y-auto p-4 font-sans text-sm leading-relaxed text-[#28332B]">
                {memory.edited_transcript || memory.transcript}
              </p>
            )}
          </section>

          <form onSubmit={(e) => void handleGenerate(e)} className="paper-sheet space-y-5 p-6 lg:col-span-6">
            <div className="border-b border-[#E4E5DC] pb-2">
              <h2 className="font-editorial text-xl font-normal text-[#28332B]">
                Translate &amp; speak in another language
              </h2>
            </div>

            <div>
              <label htmlFor="vb-target-lang" className="field-label">
                Target language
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

            <div>
              <label htmlFor="vb-mode" className="field-label">
                Speech output option
              </label>
              <select
                id="vb-mode"
                value={bridgeMode}
                onChange={(e) =>
                  setBridgeMode(e.target.value as 'cloned_voice' | 'bulbul_tts' | 'text_only')
                }
                className="input-field"
              >
                <option value="cloned_voice">Authorized cloned family voice (Consent required)</option>
                <option value="bulbul_tts">Standard AI narrator (Sarvam Bulbul)</option>
                <option value="text_only">Written translation only</option>
              </select>
            </div>

            {bridgeMode === 'cloned_voice' && (
              <div className="stone-panel space-y-3 p-4">
                <label htmlFor="vb-profile" className="field-label">
                  Authorized voice profile
                </label>
                <select
                  id="vb-profile"
                  value={selectedProfileId}
                  onChange={(e) => setSelectedProfileId(e.target.value)}
                  className="input-field"
                >
                  <option value="">Select saved voice profile...</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.family_member_name} ({p.status.replace('_', ' ')})
                    </option>
                  ))}
                </select>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="font-sans text-xs text-[#747B70]">Need another voice sample?</span>
                  <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Register voice sample
                    <input
                      type="file"
                      accept="audio/*,.wav,.mp3,.m4a"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null
                        if (f) {
                          setNewSampleFile(f)
                          setConsentModalOpen(true)
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                <label className="flex items-start gap-2 pt-2 font-sans text-xs text-[#28332B]">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm explicit consent from the speaker to synthesize this translation in their voice, labeled clearly as AI-generated speech.
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="btn-primary w-full"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Languages className="h-4 w-4" aria-hidden="true" />
              )}
              {generating ? 'Generating translation...' : 'Generate voice bridge'}
            </button>
          </form>
        </div>

        <EditorialDivider label="Saved translations" />

        {outputs.length === 0 ? (
          <div className="stone-panel p-6 font-sans text-sm text-[#747B70]">
            No translated editions created for this recording yet.
          </div>
        ) : (
          <div className="space-y-4">
            {outputs.map((out) => (
              <article key={out.id} className="paper-sheet space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ArchiveLabel tone="olive">
                      {getLanguageLabel(out.source_language)} → {getLanguageLabel(out.target_language)}
                    </ArchiveLabel>
                    {out.is_ai_generated && (
                      <ArchiveLabel tone="terracotta">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        AI-generated translation
                      </ArchiveLabel>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteOutput(out.id)}
                    aria-label="Delete translated output"
                    className="rounded p-1 text-[#747B70] hover:text-[#8E3F35]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {out.error_message && (
                  <p className="font-sans text-xs text-[#8E3F35]">{out.error_message}</p>
                )}

                {out.translated_text && (
                  <p className="font-sans text-sm leading-relaxed text-[#28332B]">{out.translated_text}</p>
                )}

                {out.generated_audio_url && (
                  <AudioWaveformPlayer
                    src={out.generated_audio_url}
                    title={`Translated audio (${getLanguageLabel(out.target_language)})`}
                    isAiGenerated
                    providerLabel={out.audio_provider || 'Sarvam speech synthesis'}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      <ConsentModal
        open={consentModalOpen}
        speakerName={memory.family_member_name || 'Speaker'}
        onClose={() => {
          setConsentModalOpen(false)
          setNewSampleFile(null)
        }}
        onConfirm={(details) => void handleQuickProfileCreate(details)}
      />
    </div>
  )
}
