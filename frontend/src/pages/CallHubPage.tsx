import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PhoneCall } from 'lucide-react'
import { fetchCompanions } from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Companion } from '../types'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { PersonIdentity } from '../components/PersonIdentity'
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
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load family profiles.'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-8">
        <PageHeader
          eyebrow="Listening Room"
          title="Start a conversation"
          description="Select a saved family profile to open a calm spoken conversation room grounded in their preserved stories."
        />

        <StatusBanner capabilities={capabilities} />
        <ErrorAlert message={error} />

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading people">
            <div className="skeleton-stone h-44" />
            <div className="skeleton-stone h-44" />
          </div>
        ) : companions.length === 0 ? (
          <EmptyState
            title="Create a family profile first"
            description="Every conversation room uses a dedicated biography and explicit voice consent profile."
            action={
              <Link to="/companions/new" className="btn-primary">
                Add a family member
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {companions.map((comp) => (
              <article key={comp.id} className="paper-sheet flex flex-col justify-between p-6 space-y-5">
                <div className="flex items-start gap-4">
                  <PersonIdentity name={comp.name} photoUrl={comp.photo_url} size="md" />
                  <div className="min-w-0 space-y-1">
                    <h2 className="truncate font-editorial text-2xl font-normal text-[#292D28]">
                      {comp.name}
                    </h2>
                    <p className="font-sans text-xs text-[#77786E]">
                      {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <ArchiveLabel tone={comp.voice_status === 'active' ? 'forest' : 'olive'}>
                      {comp.voice_mode === 'bulbul_preset'
                        ? 'Bulbul narrator'
                        : comp.voice_status === 'active'
                          ? 'Cloned voice ready'
                          : 'Consent verified'}
                    </ArchiveLabel>
                  </div>
                </div>

                <p className="font-sans text-xs leading-relaxed text-[#77786E]">
                  Grounded in {comp.memory_count} isolated family memories. Spoken responses are clearly disclosed as AI-generated.
                </p>

                <div className="flex flex-wrap gap-2 border-t border-[#D9D5CA] pt-4">
                  <Link to={`/call/${comp.id}`} className="btn-primary flex-1 text-xs">
                    <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                    Talk with {comp.name}
                  </Link>
                  <Link to={`/companions/${comp.id}`} className="btn-secondary px-3 text-xs">
                    Biography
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
