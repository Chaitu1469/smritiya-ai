import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Mic, PhoneCall, Trash2 } from 'lucide-react'
import {
  deleteCompanion,
  fetchCompanions,
  fetchConversations,
  fetchFamilyEvents,
  fetchMemories,
  fetchSettingsState,
  updateSettingsState,
} from '../lib/api'
import { ALL_23_LANGUAGES, getLanguageLabel } from '../lib/languages'
import type {
  CapabilitiesStatus,
  Companion,
  Conversation,
  FamilyEvent,
  Memory,
} from '../types'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'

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

function getVoiceLabel(companion: Companion): {
  label: string
  tone: 'forest' | 'olive' | 'terracotta' | 'muted'
} {
  if (companion.voice_mode === 'bulbul_preset') {
    return { label: 'Bulbul narrator', tone: 'muted' }
  }
  if (companion.voice_status === 'active') {
    return { label: 'Cloned voice ready', tone: 'forest' }
  }
  if (companion.voice_status === 'failed') {
    return { label: 'Voice registration needs retry', tone: 'terracotta' }
  }
  if (companion.voice_profile_id) {
    return { label: 'Consent recorded', tone: 'olive' }
  }
  return { label: 'Biography only', tone: 'muted' }
}

export function HomePage({ capabilities }: HomePageProps) {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [events, setEvents] = useState<FamilyEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Companion | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [archiveLang, setArchiveLang] = useState('te-IN')
  const [savingLang, setSavingLang] = useState(false)

  useEffect(() => {
    fetchSettingsState()
      .then((s) => {
        if (s?.preferences?.default_language) setArchiveLang(s.preferences.default_language)
      })
      .catch(() => {})
  }, [])

  const handleArchiveLangChange = async (code: string) => {
    setArchiveLang(code)
    setSavingLang(true)
    try {
      await updateSettingsState({ default_language: code })
    } catch {
      // ignore non-critical preference save warning on home
    } finally {
      setSavingLang(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    Promise.all([
      fetchCompanions(false, controller.signal),
      fetchMemories(undefined, controller.signal),
      fetchConversations(undefined, controller.signal),
      fetchFamilyEvents(undefined, controller.signal).catch(() => [] as FamilyEvent[]),
    ])
      .then(([comps, mems, convs, evts]) => {
        if (controller.signal.aborted) return
        setCompanions(comps)
        setMemories(mems)
        setConversations(convs)
        setEvents(evts)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Unable to load family archive.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [])

  const confirmDeleteCompanion = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    try {
      await deleteCompanion(deleteTarget.id)
      setCompanions((prev) => prev.filter((item) => item.id !== deleteTarget.id))
      setConversations((prev) => prev.filter((conv) => conv.companion_id !== deleteTarget.id))
      setMemories((prev) => prev.filter((mem) => mem.companion_id !== deleteTarget.id))
      setEvents((prev) => prev.filter((ev) => ev.companion_id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove family profile.')
    } finally {
      setDeleting(false)
    }
  }

  const hasContent =
    companions.length > 0 || memories.length > 0 || conversations.length > 0 || events.length > 0

  return (
    <div className="pb-20">
      {/* Editorial Introduction */}
      <section className="border-b border-[#D9D5CA] bg-[#FAF9F5] pb-14 pt-12 sm:pb-20 sm:pt-16">
        <div className="archive-wide space-y-6">
          <div className="max-w-2xl space-y-5">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-[#77786E]">
              YOUR FAMILY ARCHIVE
            </p>
            <h1 className="font-editorial text-4xl font-normal tracking-tight text-[#292D28] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              Some memories deserve to stay close.
            </h1>
            <p className="max-w-xl font-sans text-base leading-relaxed text-[#77786E] sm:text-[17px]">
              Keep the voices, stories and moments of the people who matter within reach.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link to="/call" className="btn-primary">
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                Start a conversation
              </Link>
              <Link to="/vault" className="btn-secondary">
                Explore memories
              </Link>
              <Link to="/companions/new" className="btn-quiet">
                Add a family member
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link to="/documents" className="btn-quiet">
                Digitize a letter
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 font-sans text-xs text-[#77786E]">
              <label htmlFor="home-preferred-lang">Preferred archive language (23):</label>
              <select
                id="home-preferred-lang"
                value={archiveLang}
                disabled={savingLang}
                onChange={(e) => void handleArchiveLangChange(e.target.value)}
                className="input-field w-auto py-1.5 text-xs"
              >
                {ALL_23_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeName})
                  </option>
                ))}
              </select>
              <Link to="/settings" className="underline hover:text-[#292D28]">
                View capabilities
              </Link>
            </div>
          </div>

          <StatusBanner capabilities={capabilities} />
          <ErrorAlert message={error} />
        </div>
      </section>

      <div className="archive-wide mt-12 space-y-14">
        {loading ? (
          <div className="space-y-4" role="status" aria-label="Loading archive">
            <div className="skeleton-stone h-8 w-48" />
            <div className="grid gap-4 md:grid-cols-3">
              <div className="skeleton-stone h-36" />
              <div className="skeleton-stone h-36" />
              <div className="skeleton-stone h-36" />
            </div>
          </div>
        ) : !hasContent ? (
          <EmptyState
            title="Your family's stories begin with a voice."
            description="Create your first companion and preserve a memory."
            action={
              <Link to="/companions/new" className="btn-primary">
                Add a family member
              </Link>
            }
            secondaryAction={
              <Link to="/record" className="btn-secondary">
                <Mic className="h-4 w-4" aria-hidden="true" />
                Record a story
              </Link>
            }
          />
        ) : (
          <>
            {/* Your people */}
            <section aria-labelledby="your-people-heading" className="space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 id="your-people-heading" className="font-editorial text-2xl font-normal text-[#292D28] sm:text-3xl">
                    Your people
                  </h2>
                  <p className="mt-1 font-sans text-sm text-[#77786E]">
                    Saved family biographies, voices, and conversation spaces.
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <Link to="/companions" className="font-sans text-sm font-medium text-[#35483A] hover:underline">
                    View directory
                  </Link>
                  <Link to="/companions/new" className="btn-secondary text-xs">
                    Add someone
                  </Link>
                </div>
              </div>

              {companions.length === 0 ? (
                <div className="stone-panel px-6 py-8">
                  <p className="font-sans text-sm text-[#77786E]">
                    No family profiles have been created yet.{' '}
                    <Link to="/companions/new" className="font-medium text-[#35483A] underline">
                      Create the first profile
                    </Link>
                    .
                  </p>
                </div>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {companions.map((comp) => {
                    const status = getVoiceLabel(comp)
                    return (
                      <article
                        key={comp.id}
                        className="paper-sheet flex flex-col justify-between p-6 transition hover:border-[#A38B62]"
                      >
                        <div className="space-y-4">
                          <div className="flex items-start gap-4">
                            <PersonIdentity name={comp.name} photoUrl={comp.photo_url} size="md" />
                            <div className="min-w-0 flex-1 space-y-1">
                              <h3 className="truncate font-editorial text-2xl font-normal text-[#292D28]">
                                <Link to={`/companions/${comp.id}`} className="hover:text-[#35483A]">
                                  {comp.name}
                                </Link>
                              </h3>
                              <p className="font-sans text-xs text-[#77786E]">
                                {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                              <ArchiveLabel tone={status.tone}>{status.label}</ArchiveLabel>
                            </div>
                          </div>

                          {comp.biography && (
                            <p className="line-clamp-2 font-sans text-sm leading-relaxed text-[#77786E]">
                              {comp.biography}
                            </p>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#D9D5CA] pt-4">
                          <div className="flex items-center gap-2">
                            <Link to={`/call/${comp.id}`} className="btn-primary px-3.5 py-2 text-xs">
                              Start call
                            </Link>
                            <Link to={`/companions/${comp.id}`} className="btn-secondary px-3 py-2 text-xs">
                              Biography
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(comp)}
                            aria-label={`Remove ${comp.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#77786E] transition hover:bg-[#EAE6DC] hover:text-[#8E3F35]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Recently preserved */}
            {memories.length > 0 && (
              <>
                <EditorialDivider />
                <section aria-labelledby="recently-preserved-heading" className="space-y-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <h2
                        id="recently-preserved-heading"
                        className="font-editorial text-2xl font-normal text-[#292D28] sm:text-3xl"
                      >
                        Recently preserved
                      </h2>
                      <p className="mt-1 font-sans text-sm text-[#77786E]">
                        Recorded family stories, transcripts, and translated keepsakes.
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <Link to="/record" className="btn-secondary text-xs">
                        Record a story
                      </Link>
                      <Link to="/vault" className="font-sans text-sm font-medium text-[#35483A] hover:underline">
                        Open archive
                      </Link>
                    </div>
                  </div>

                  <div className="paper-sheet divide-y divide-[#D9D5CA]">
                    {memories.slice(0, 5).map((mem) => (
                      <div
                        key={mem.id}
                        className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 space-y-1">
                          <Link
                            to={`/memories/${mem.id}`}
                            className="font-editorial text-xl text-[#292D28] hover:text-[#35483A]"
                          >
                            {mem.title}
                          </Link>
                          <p className="font-sans text-xs text-[#77786E]">
                            {[
                              mem.family_member_name || 'Family recording',
                              getLanguageLabel(mem.detected_language || mem.spoken_language),
                              formatDate(mem.created_at),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <ArchiveLabel
                            tone={mem.transcription_status === 'completed' ? 'olive' : 'stone'}
                          >
                            Audio recording
                          </ArchiveLabel>
                          <Link
                            to={`/memories/${mem.id}`}
                            className="font-sans text-xs font-medium text-[#35483A] hover:underline"
                          >
                            Read story
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* Continue a conversation + Family timeline */}
            {(conversations.length > 0 || events.length > 0) && (
              <>
                <EditorialDivider />
                <div className="grid gap-10 lg:grid-cols-12">
                  {conversations.length > 0 && (
                    <section aria-labelledby="continue-convo-heading" className="space-y-4 lg:col-span-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <h2
                          id="continue-convo-heading"
                          className="font-editorial text-2xl font-normal text-[#292D28]"
                        >
                          Continue a conversation
                        </h2>
                        <Link
                          to="/conversations"
                          className="font-sans text-sm font-medium text-[#35483A] hover:underline"
                        >
                          All conversations
                        </Link>
                      </div>
                      <div className="paper-sheet divide-y divide-[#D9D5CA]">
                        {conversations.slice(0, 4).map((conv) => (
                          <div
                            key={conv.id}
                            className="flex items-center justify-between gap-3 px-5 py-3.5"
                          >
                            <div className="min-w-0">
                              <Link
                                to={`/conversations?selected=${conv.id}`}
                                className="block truncate font-sans text-sm font-medium text-[#292D28] hover:text-[#35483A]"
                              >
                                {conv.companion_name}
                              </Link>
                              <p className="font-sans text-xs text-[#77786E]">
                                {[
                                  conv.companion_relationship,
                                  `${conv.turn_count} turns`,
                                  formatDate(conv.started_at),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                            <Link
                              to={`/conversations?selected=${conv.id}`}
                              className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
                            >
                              Revisit
                            </Link>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {events.length > 0 && (
                    <section
                      aria-labelledby="home-timeline-heading"
                      className={`space-y-4 ${conversations.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'}`}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <h2
                          id="home-timeline-heading"
                          className="font-editorial text-2xl font-normal text-[#292D28]"
                        >
                          Family timeline
                        </h2>
                        <Link
                          to="/timeline"
                          className="font-sans text-sm font-medium text-[#35483A] hover:underline"
                        >
                          Full timeline
                        </Link>
                      </div>
                      <div className="paper-sheet divide-y divide-[#D9D5CA]">
                        {events.slice(0, 4).map((evt) => (
                          <div key={evt.id} className="px-5 py-3.5">
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="font-sans text-sm font-medium text-[#292D28]">
                                {evt.title}
                              </p>
                              <span className="shrink-0 font-sans text-xs text-[#77786E]">
                                {evt.event_date || evt.approximate_date || 'Undated'}
                              </span>
                            </div>
                            {evt.companion_name && (
                              <p className="mt-0.5 font-sans text-xs text-[#77786E]">
                                {evt.companion_name}
                                {evt.location ? ` · ${evt.location}` : ''}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Remove ${deleteTarget.name}` : 'Remove profile'}
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}" along with this profile's isolated memories, conversations, and voice profile?`
            : ''
        }
        confirmLabel="Remove profile"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDeleteCompanion()}
      />
    </div>
  )
}
