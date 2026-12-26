import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mic, PhoneCall, PlusCircle, ShieldCheck } from 'lucide-react'
import { fetchCompanions } from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Companion } from '../types'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { VoiceAvatar } from '../components/VoiceAvatar'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

interface CallHubPageProps {
  capabilities: CapabilitiesStatus | null
}

export function CallHubPage({ capabilities }: CallHubPageProps) {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchCompanions()
      .then(setCompanions)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load companions.'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container space-y-2.5">
          <ArchiveLabel tone="voice">Real-Time Voice Studio</ArchiveLabel>
          <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
            Live Conversations
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-[#9AA7BA]">
            Select a saved family voice profile to start a real-time spoken session powered by Saaras speech recognition, isolated FTS5 memory retrieval, and Sarvam 105B Conversations.
          </p>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-6">
        <StatusBanner capabilities={capabilities} />
        <ErrorAlert message={error} />

        {loading ? (
          <div className="surface-card p-8" role="status">
            <div className="skeleton-dark h-6 w-1/3 rounded" />
          </div>
        ) : companions.length === 0 ? (
          <div className="surface-card p-9 text-center space-y-4">
            <Mic className="mx-auto h-7 w-7 text-[#46D9C6]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
              Create a voice companion before starting a live call
            </h2>
            <p className="mx-auto max-w-xl text-sm text-[#9AA7BA]">
              Every live call requires an authorized family profile with isolated memory records and explicit voice consent.
            </p>
            <Link to="/companions/new" className="btn-primary">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create Voice Companion
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {companions.map((comp) => (
              <article key={comp.id} className="surface-card flex flex-col justify-between p-6 space-y-5">
                <div className="flex items-start gap-3.5">
                  <VoiceAvatar id={comp.id} name={comp.name} photoUrl={comp.photo_url} size="md" />
                  <div className="min-w-0 space-y-1.5">
                    <h2 className="truncate font-display text-xl font-semibold text-[#F4F6FC]">{comp.name}</h2>
                    <p className="font-sans text-xs text-[#9AA7BA]">
                      {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <ArchiveLabel tone={comp.voice_status === 'active' ? 'emerald' : 'accent'}>
                      {comp.voice_mode === 'bulbul_preset'
                        ? 'Bulbul Preset Narrator'
                        : comp.voice_status === 'active'
                          ? 'Cloned Voice Ready'
                          : 'Consent Saved · Register Voice'}
                    </ArchiveLabel>
                  </div>
                </div>

                <p className="flex items-start gap-2 text-xs leading-relaxed text-[#9AA7BA]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#4DD4A5]" aria-hidden="true" />
                  <span>
                    Grounded across {comp.memory_count} isolated profile memories. AI-generated simulation clearly disclosed during every session.
                  </span>
                </p>

                <div className="flex flex-wrap gap-2 border-t border-[#243047] pt-4">
                  <Link to={`/call/${comp.id}`} className="btn-voice flex-1 text-xs">
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Call {comp.name}
                  </Link>
                  <Link to={`/companions/${comp.id}`} className="btn-outline px-3 text-xs">
                    Memories
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
