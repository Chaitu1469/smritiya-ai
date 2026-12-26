import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mic, PhoneCall, PlusCircle, ShieldCheck } from 'lucide-react'
import { fetchCompanions } from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Companion } from '../types'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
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
    <div>
      <section className="band-midnight archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 space-y-3">
          <ArchiveLabel tone="dark">Module III · Real-Time AI Voice Conversation Studio</ArchiveLabel>
          <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
            Live Family Conversations
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-ivory/90 sm:text-base">
            Select a saved family companion below to open their real-time conversation room powered by Saaras Realtime speech recognition, isolated FTS5 memory retrieval, Sarvam 105B Conversations, and their authorized cloned voice.
          </p>
        </div>
      </section>

      <section className="band-ivory py-12">
        <div className="archive-container space-y-6">
          <StatusBanner capabilities={capabilities} />
          <ErrorAlert message={error} />

          {loading ? (
            <div className="memoir-sheet p-8" role="status">
              <div className="skeleton-warm h-6 w-1/3 rounded-sm" />
            </div>
          ) : companions.length === 0 ? (
            <div className="correspondence-paper p-9 text-center space-y-4">
              <Mic className="mx-auto h-7 w-7 text-terracotta-dark" aria-hidden="true" />
              <h2 className="font-serif text-3xl font-semibold text-ink">
                Create a family voice profile before starting a live call
              </h2>
              <p className="mx-auto max-w-xl text-sm text-ink-muted">
                Every call requires an existing family profile with isolated memories and documented voice permission.
              </p>
              <Link to="/companions/new" className="btn-primary">
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Create Voice Companion
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {companions.map((comp) => (
                <article key={comp.id} className="memoir-sheet flex flex-col justify-between p-6 space-y-5">
                  <div className="flex items-start gap-3.5">
                    {comp.photo_url ? (
                      <img
                        src={comp.photo_url}
                        alt={`${comp.name} portrait`}
                        className="h-16 w-16 shrink-0 rounded-full border border-brass/50 object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-brass/50 bg-walnut font-serif text-xl font-semibold text-brass-soft">
                        {comp.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-serif text-2xl font-semibold text-ink">{comp.name}</h2>
                      <p className="font-sans text-xs text-ink-muted">
                        {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <ArchiveLabel
                        tone={comp.voice_status === 'active' ? 'olive' : 'brass'}
                      >
                        {comp.voice_mode === 'bulbul_preset'
                          ? 'Bulbul Preset Narrator'
                          : comp.voice_status === 'active'
                            ? 'Cloned Voice Ready'
                            : 'Consent Saved · Key Pending'}
                      </ArchiveLabel>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-ink-muted flex items-start gap-1.5">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-deepforest mt-0.5" aria-hidden="true" />
                    <span>
                      Grounded across {comp.memory_count} isolated profile memories. AI-generated recreation, clearly labeled during every call.
                    </span>
                  </p>

                  <div className="flex flex-wrap gap-2 border-t border-warmborder pt-4">
                    <Link to={`/call/${comp.id}`} className="btn-forest flex-1 text-xs">
                      <PhoneCall className="h-4 w-4 text-brass" aria-hidden="true" />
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
      </section>
    </div>
  )
}
