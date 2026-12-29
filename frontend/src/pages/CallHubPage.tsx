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
    <div className="pb-20">
      <section className="band-forest pb-12 pt-10 sm:pt-12">
        <div className="archive-wide">
          <PageHeader
            tone="forest"
            eyebrow="Voice conversations"
            title="Talk to family"
            description="Choose someone below to enter a calm conversation room grounded in the stories and voice you saved."
          />
        </div>
      </section>

      <div className="archive-wide mt-8 space-y-7">
        <StatusBanner capabilities={capabilities} />
        <ErrorAlert message={error} />

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading family members">
            <div className="skeleton-stone h-64 rounded-[2rem]" />
            <div className="skeleton-stone h-64 rounded-[2rem]" />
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
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {companions.map((comp, idx) => (
              <article
                key={comp.id}
                className="flex flex-col items-center rounded-[2rem] border border-[#E4E5DC] bg-[#FFFFFF] p-7 text-center shadow-card transition hover:-translate-y-0.5 hover:border-[#B7C3A9] hover:shadow-floating"
              >
                <PersonIdentity
                  name={comp.name}
                  photoUrl={comp.photo_url}
                  variant="arch"
                  tone={idx % 2 === 0 ? 'sage' : 'peach'}
                  size="xl"
                  className="h-32 w-24 text-4xl"
                />
                <div className="mt-4 space-y-1.5">
                  <ArchiveLabel tone={comp.voice_status === 'active' ? 'forest' : 'olive'}>
                    {comp.voice_mode === 'bulbul_preset'
                      ? 'Narrator voice ready'
                      : comp.voice_status === 'active'
                        ? 'Ready to talk'
                        : 'Story profile'}
                  </ArchiveLabel>
                  <h2 className="pt-1 font-editorial text-3xl font-normal text-[#28332B]">
                    {comp.name}
                  </h2>
                  <p className="font-sans text-sm text-[#747B70]">
                    {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>

                <p className="mt-3 font-sans text-xs leading-relaxed text-[#747B70]">
                  {comp.memory_count} saved memories · AI simulation based only on what you shared.
                </p>

                <div className="mt-6 flex w-full gap-2.5 border-t border-[#E4E5DC] pt-5">
                  <Link to={`/call/${comp.id}`} className="btn-coral flex-1 text-sm">
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Talk
                  </Link>
                  <Link to={`/companions/${comp.id}`} className="btn-secondary flex-1 text-sm">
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
