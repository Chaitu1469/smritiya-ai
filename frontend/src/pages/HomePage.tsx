import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Mic, PhoneCall, PlusCircle, UserPlus } from 'lucide-react'
import {
  fetchCompanions,
  fetchMemories,
} from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Companion, Memory } from '../types'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

interface HomePageProps {
  capabilities: CapabilitiesStatus | null
}

function formatDate(iso: string): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return iso.slice(0, 10)
  }
}

function getFriendlyVoiceStatus(companion: Companion): {
  label: string
  tone: 'forest' | 'olive' | 'terracotta' | 'stone'
} {
  if (companion.voice_mode === 'bulbul_preset') {
    return { label: 'Ready with narrator voice', tone: 'olive' }
  }
  if (companion.voice_status === 'active') {
    return { label: 'Ready to talk', tone: 'forest' }
  }
  if (companion.voice_status === 'failed') {
    return { label: 'Voice setup needs retry', tone: 'terracotta' }
  }
  if (companion.voice_profile_id) {
    return { label: 'Voice sample saved', tone: 'olive' }
  }
  return { label: 'Story profile', tone: 'stone' }
}

export function HomePage({ capabilities }: HomePageProps) {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [illustrationFailed, setIllustrationFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    Promise.all([
      fetchCompanions(false, controller.signal),
      fetchMemories(undefined, controller.signal),
    ])
      .then(([comps, mems]) => {
        if (controller.signal.aborted) return
        setCompanions(comps)
        setMemories(mems)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Unable to load your family archive.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
    }
  }, [])

  const isEmpty = !loading && companions.length === 0 && memories.length === 0

  return (
    <div className="pb-14 pt-5 sm:pt-8">
      <div className="archive-wide space-y-8">
        {/* Welcome Hero Card with Exact Uploaded Family Illustration */}
        <section className="overflow-hidden rounded-3xl border border-[#E3E5DC] bg-[#F8F7F3] shadow-archive">
          <div className="px-6 pb-4 pt-8 text-center sm:px-10 sm:pt-11">
            <h1 className="mx-auto max-w-2xl font-editorial text-3xl font-normal leading-[1.12] text-[#29342D] sm:text-5xl">
              Your family&apos;s stories live here.
            </h1>
            <p className="mx-auto mt-3 max-w-xl font-sans text-base leading-relaxed text-[#72796F] sm:text-lg">
              Keep memories close. Listen, remember and talk with the people who matter.
            </p>
          </div>

          {!illustrationFailed && (
            <div className="w-full bg-[#F8F7F3] pt-1">
              <img
                src="/assets/family-illustration.png"
                alt="Diverse generations of family members standing together"
                className="mx-auto block h-auto w-full object-contain object-bottom"
                onError={() => setIllustrationFailed(true)}
              />
            </div>
          )}
        </section>

        <StatusBanner capabilities={capabilities} />
        <ErrorAlert message={error} />

        {/* 4 Simple, Clear Main Actions */}
        <section aria-label="Main actions" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/companions/new"
            className="paper-sheet group flex items-center gap-4 p-5 transition hover:border-[#3E5945] hover:bg-[#ECEFE8]/45"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#3E5945] text-[#FFFFFF]">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-sans text-base font-semibold text-[#29342D]">
                Add a family member
              </p>
              <p className="mt-0.5 font-sans text-xs text-[#72796F]">
                Photo, voice, and stories
              </p>
            </div>
          </Link>

          <Link
            to="/call"
            className="paper-sheet group flex items-center gap-4 p-5 transition hover:border-[#3E5945] hover:bg-[#ECEFE8]/45"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ECEFE8] text-[#3E5945]">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-sans text-base font-semibold text-[#29342D]">
                Talk to family
              </p>
              <p className="mt-0.5 font-sans text-xs text-[#72796F]">
                Start a voice conversation
              </p>
            </div>
          </Link>

          <Link
            to="/record"
            className="paper-sheet group flex items-center gap-4 p-5 transition hover:border-[#3E5945] hover:bg-[#ECEFE8]/45"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F2DDD2] text-[#8D5436]">
              <Mic className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-sans text-base font-semibold text-[#29342D]">
                Add a memory
              </p>
              <p className="mt-0.5 font-sans text-xs text-[#72796F]">
                Record or upload a story
              </p>
            </div>
          </Link>

          <Link
            to="/vault"
            className="paper-sheet group flex items-center gap-4 p-5 transition hover:border-[#3E5945] hover:bg-[#ECEFE8]/45"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ECEFE8] text-[#3E5945]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-sans text-base font-semibold text-[#29342D]">
                Explore memories
              </p>
              <p className="mt-0.5 font-sans text-xs text-[#72796F]">
                Stories, photos, and letters
              </p>
            </div>
          </Link>
        </section>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading family members">
            <div className="skeleton-stone h-36 rounded-2xl" />
            <div className="skeleton-stone h-36 rounded-2xl" />
            <div className="skeleton-stone h-36 rounded-2xl" />
          </div>
        ) : isEmpty ? (
          <section className="paper-sheet px-6 py-12 text-center sm:px-10">
            <h2 className="font-editorial text-3xl text-[#29342D]">
              Start with someone special.
            </h2>
            <p className="mx-auto mt-2.5 max-w-md font-sans text-base leading-relaxed text-[#72796F]">
              Create a profile for a parent, grandparent, or loved one. Add a photo, a short voice sample with permission, and a favorite story to keep close.
            </p>
            <div className="mt-6">
              <Link to="/companions/new" className="btn-primary px-7 py-3 text-base">
                <PlusCircle className="h-5 w-5" aria-hidden="true" />
                Add your first family member
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Saved Family Members */}
            {companions.length > 0 && (
              <section aria-labelledby="family-heading" className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="family-heading" className="font-editorial text-2xl text-[#29342D] sm:text-3xl">
                    Your family
                  </h2>
                  <Link to="/companions" className="font-sans text-sm font-medium text-[#3E5945] hover:underline">
                    See everyone
                  </Link>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {companions.map((comp) => {
                    const status = getFriendlyVoiceStatus(comp)
                    return (
                      <article key={comp.id} className="paper-sheet flex flex-col justify-between p-5">
                        <div className="flex items-start gap-4">
                          <PersonIdentity name={comp.name} photoUrl={comp.photo_url} size="md" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="truncate font-editorial text-2xl text-[#29342D]">
                              <Link to={`/companions/${comp.id}`} className="hover:text-[#3E5945]">
                                {comp.name}
                              </Link>
                            </h3>
                            <p className="font-sans text-xs text-[#72796F]">
                              {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            <ArchiveLabel tone={status.tone}>{status.label}</ArchiveLabel>
                          </div>
                        </div>

                        <div className="mt-5 flex items-center gap-2 border-t border-[#E3E5DC] pt-4">
                          <Link to={`/call/${comp.id}`} className="btn-primary flex-1 py-2 text-sm">
                            <PhoneCall className="h-4 w-4" aria-hidden="true" />
                            Talk
                          </Link>
                          <Link to={`/companions/${comp.id}`} className="btn-secondary py-2 text-sm">
                            Profile
                          </Link>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Recent Real Memories */}
            {memories.length > 0 && (
              <section aria-labelledby="memories-heading" className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="memories-heading" className="font-editorial text-2xl text-[#29342D] sm:text-3xl">
                    Recent memories
                  </h2>
                  <Link to="/vault" className="font-sans text-sm font-medium text-[#3E5945] hover:underline">
                    View all memories
                  </Link>
                </div>

                <div className="paper-sheet divide-y divide-[#E3E5DC]">
                  {memories.slice(0, 5).map((mem) => (
                    <div
                      key={mem.id}
                      className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/memories/${mem.id}`}
                          className="font-editorial text-xl text-[#29342D] hover:text-[#3E5945]"
                        >
                          {mem.title}
                        </Link>
                        <p className="font-sans text-xs text-[#72796F]">
                          {[mem.family_member_name || 'Family story', formatDate(mem.created_at)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <Link to={`/memories/${mem.id}`} className="btn-quiet self-start sm:self-center">
                        Open story
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
