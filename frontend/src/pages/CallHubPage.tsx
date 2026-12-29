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
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load your family list.'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="pb-16 pt-8 sm:pt-10">
      <div className="archive-wide space-y-7">
        <PageHeader
          eyebrow="Voice conversations"
          title="Talk to family"
          description="Pick someone below to start a warm conversation based on the stories and voice you saved."
        />

        <StatusBanner capabilities={capabilities} />
        <ErrorAlert message={error} />

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading family members">
            <div className="skeleton-stone h-44 rounded-2xl" />
            <div className="skeleton-stone h-44 rounded-2xl" />
          </div>
        ) : companions.length === 0 ? (
          <EmptyState
            title="Add a family member first"
            description="Create a profile with their name, stories, and optional voice sample before starting a conversation."
            action={
              <Link to="/companions/new" className="btn-primary">
                Add your first family member
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {companions.map((comp) => (
              <article key={comp.id} className="paper-sheet flex flex-col justify-between space-y-4 p-6">
                <div className="flex items-start gap-4">
                  <PersonIdentity name={comp.name} photoUrl={comp.photo_url} size="md" />
                  <div className="min-w-0 space-y-1">
                    <h2 className="truncate font-editorial text-2xl font-normal text-[#29342D]">
                      {comp.name}
                    </h2>
                    <p className="font-sans text-xs text-[#72796F]">
                      {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <ArchiveLabel tone={comp.voice_status === 'active' ? 'forest' : 'olive'}>
                      {comp.voice_mode === 'bulbul_preset'
                        ? 'Narrator voice ready'
                        : comp.voice_status === 'active'
                          ? 'Ready to talk'
                          : 'Story profile'}
                    </ArchiveLabel>
                  </div>
                </div>

                <p className="font-sans text-xs leading-relaxed text-[#72796F]">
                  {comp.memory_count} saved memories · AI simulation based only on what you shared.
                </p>

                <div className="flex flex-wrap gap-2 border-t border-[#E3E5DC] pt-4">
                  <Link to={`/call/${comp.id}`} className="btn-primary flex-1 text-sm">
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Talk
                  </Link>
                  <Link to={`/companions/${comp.id}`} className="btn-secondary px-4 text-sm">
                    Profile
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
