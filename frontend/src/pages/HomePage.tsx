import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  History,
  MessageSquare,
  Mic,
  PhoneCall,
  PlusCircle,
  ScrollText,
  Trash2,
  UserCheck,
} from 'lucide-react'
import {
  deleteCompanion,
  fetchCompanions,
  fetchConversations,
  fetchMemories,
  fetchWorkspaceSummary,
} from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type {
  CapabilitiesStatus,
  Companion,
  Conversation,
  Memory,
  WorkspaceSummary,
} from '../types'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'
import { MemoryTimeline } from '../components/archive/MemoryTimeline'
import { PhotoFrame } from '../components/archive/PhotoFrame'
import { StoryQuote } from '../components/archive/StoryQuote'

interface HomePageProps {
  capabilities: CapabilitiesStatus | null
}

function getVoiceBadge(companion: Companion): { label: string; tone: 'olive' | 'brass' | 'burgundy' | 'paper' } {
  if (companion.voice_mode === 'bulbul_preset') {
    return { label: 'Bulbul Preset Narrator (Non-Cloned)', tone: 'paper' }
  }
  if (companion.voice_status === 'active') {
    return { label: 'Cloned Voice Active (Sarvam)', tone: 'olive' }
  }
  if (companion.voice_status === 'failed') {
    return { label: 'Voice Clone Failed · Retry', tone: 'burgundy' }
  }
  if (companion.voice_profile_id) {
    return { label: 'Consent Saved · Key Pending', tone: 'brass' }
  }
  return { label: 'No Voice Sample Yet', tone: 'paper' }
}

export function HomePage({ capabilities }: HomePageProps) {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadLibrary = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, mems, convs, sum] = await Promise.all([
        fetchCompanions(),
        fetchMemories(),
        fetchConversations(),
        fetchWorkspaceSummary().catch(() => null),
      ])
      setCompanions(comps)
      setMemories(mems)
      setConversations(convs)
      setSummary(sum && typeof sum === 'object' && 'storage' in sum ? sum : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family library.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadLibrary()
  }, [])

  const handleDeleteCompanion = async (c: Companion) => {
    if (!window.confirm(`Delete "${c.name}" and all isolated memories and conversations for this companion?`)) {
      return
    }
    try {
      await deleteCompanion(c.id)
      setCompanions((prev) => prev.filter((item) => item.id !== c.id))
      setConversations((prev) => prev.filter((conv) => conv.companion_id !== c.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete companion profile.')
    }
  }

  return (
    <div>
      {/* Band 1: Full-Bleed Midnight Walnut Documentary Hero */}
      <section className="band-midnight archive-grain border-b border-brass/30 py-14 sm:py-20 lg:py-24">
        <div className="archive-container relative z-10">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <ArchiveLabel tone="dark">Every Voice Holds a Memory.</ArchiveLabel>
                  <span className="font-sans text-[11px] uppercase tracking-[0.18em] text-brass-soft">
                    Your Family · Their Voices · Their Memories
                  </span>
                </div>
                <h1 className="font-serif text-4xl font-semibold leading-[1.08] text-warmwhite sm:text-5xl lg:text-[3.55rem]">
                  Some voices deserve to stay with us forever.
                </h1>
              </div>

              <p className="max-w-xl text-base leading-relaxed text-ivory/90 sm:text-lg">
                Preserve the voices, stories and memories of the people who matter most. Revisit their stories through a responsible AI memory companion.
              </p>

              <StoryQuote dark quote="Preserve their stories. Understand their voices. Stay closer." />

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link to="/companions/new" className="btn-brass">
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Create a Family Voice
                </Link>
                <Link to="/vault" className="btn-outline-light">
                  <BookOpen className="h-4 w-4 text-brass" aria-hidden="true" />
                  Explore Your Memories
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="grid gap-4 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-12">
                  <PhotoFrame
                    variant="dark"
                    src="/assets/heirloom-grandfather.jpg"
                    alt="Grandfather speaking warmly with his granddaughter on an afternoon verandah"
                    caption="Stories told before sunset on the verandah"
                    plateLabel="Plate I · Heritage"
                    aspectClassName="aspect-[16/10]"
                  />
                </div>
                <div className="sm:col-span-6">
                  <PhotoFrame
                    variant="dark"
                    src="/assets/heritage-parlor.jpg"
                    alt="Quiet listening room with antique brass ribbon microphone and open linen notebook"
                    caption="Quiet listening room"
                    plateLabel="Plate II · Studio"
                    aspectClassName="aspect-[4/3]"
                  />
                </div>
                <div className="sm:col-span-6">
                  <PhotoFrame
                    variant="dark"
                    src="/assets/heirloom-gathering.jpg"
                    alt="Three generations gathered warmly sharing tea and family stories"
                    caption="Three generations"
                    plateLabel="Plate III · Kinship"
                    aspectClassName="aspect-[4/3]"
                  />
                </div>
              </div>
              <p className="mt-2.5 text-right font-sans text-[11px] tracking-wide text-ivory/80">
                Illustrative heritage photography · Saved family profiles use your real uploaded photos
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Soft Linen Platform Status & Doorways */}
      <section className="band-linen py-9">
        <div className="archive-container space-y-6">
          <StatusBanner capabilities={capabilities} />

          <div className="grid gap-4 md:grid-cols-3">
            <Link
              to="/record"
              className="group flex items-start justify-between gap-4 rounded-sm border border-warmborder bg-paper p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-terracotta-dark"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-terracotta/30 bg-terracotta-soft text-terracotta-dark">
                  <Mic className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-serif text-xl font-semibold text-ink group-hover:text-terracotta-dark">
                    Record Audio Memory
                  </h2>
                  <p className="mt-0.5 font-sans text-xs leading-relaxed text-ink-muted">
                    Capture a story directly, transcribe via Saaras, and extract grounded chapters via 105B.
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted group-hover:text-terracotta-dark" aria-hidden="true" />
            </Link>

            <Link
              to="/call-companion"
              className="group flex items-start justify-between gap-4 rounded-sm border border-warmborder bg-paper p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-deepforest"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-olive/40 bg-olive-soft text-deepforest">
                  <PhoneCall className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-serif text-xl font-semibold text-ink group-hover:text-deepforest">
                    Prepare for a Family Call
                  </h2>
                  <p className="mt-0.5 font-sans text-xs leading-relaxed text-ink-muted">
                    Generate warm questions for your next real phone call with living family members.
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted group-hover:text-deepforest" aria-hidden="true" />
            </Link>

            <Link
              to="/legacy"
              className="group flex items-start justify-between gap-4 rounded-sm border border-warmborder bg-paper p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-burgundy"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-burgundy/35 bg-burgundy-soft text-burgundy-dark">
                  <ScrollText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-serif text-xl font-semibold text-ink group-hover:text-burgundy-dark">
                    Digital Legacy Letters
                  </h2>
                  <p className="mt-0.5 font-sans text-xs leading-relaxed text-ink-muted">
                    Record consented milestone blessings and future messages with strict recipient rules.
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted group-hover:text-burgundy-dark" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Band 3: Family Voice Library (Multi-Person Profiles) */}
      <section className="band-ivory py-14 sm:py-16">
        <div className="archive-container space-y-8">
          <EditorialDivider label="Module I · Family Voice Library" />

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
                Family Voice Profiles
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Each family companion keeps its own private memory collection, voice profile, consent ledger, and conversation history.
              </p>
            </div>
            <Link to="/companions/new" className="btn-primary">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create Companion Profile
            </Link>
          </div>

          <ErrorAlert message={error} onRetry={() => void loadLibrary()} />

          {loading ? (
            <div className="grid gap-6 md:grid-cols-2" role="status" aria-label="Loading family companions">
              {[0, 1].map((i) => (
                <div key={i} className="memoir-sheet space-y-3 p-6">
                  <div className="skeleton-warm h-5 w-32 rounded-sm" />
                  <div className="skeleton-warm h-8 w-2/3 rounded-sm" />
                  <div className="skeleton-warm h-16 w-full rounded-sm" />
                </div>
              ))}
            </div>
          ) : companions.length === 0 ? (
            <div className="correspondence-paper grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12">
              <div className="mx-auto w-full max-w-xs md:col-span-5">
                <PhotoFrame
                  src="/assets/heirloom-album.jpg"
                  alt="Open linen heirloom ledger ready for your first family companion profile"
                  caption="Begin with one voice you treasure"
                  plateLabel="Library Volume I"
                  aspectClassName="aspect-[4/3]"
                />
              </div>

              <div className="space-y-4 text-center md:col-span-7 md:pl-4 md:text-left">
                <ArchiveLabel tone="brass">Your family memory archive starts here.</ArchiveLabel>
                <div className="space-y-2">
                  <h3 className="font-serif text-3xl font-semibold text-ink sm:text-[2.1rem]">
                    No family voice companions created yet
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    Upload an authorized 10–15 second voice sample, add a family photograph and cherished stories, document explicit consent, and converse naturally with Sarvam Saaras Realtime, 105B Conversations, and Cloned Voice streaming.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-1 md:justify-start">
                  <Link to="/companions/new" className="btn-primary">
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    Create First Voice Companion
                  </Link>
                  <Link to="/record" className="btn-outline">
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    Record Standalone Audio
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {companions.map((comp) => {
                const badge = getVoiceBadge(comp)
                const initials = comp.name
                  .split(' ')
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()

                return (
                  <article
                    key={comp.id}
                    className="memoir-sheet flex flex-col justify-between overflow-hidden"
                  >
                    <div className="flex items-start gap-4 border-b border-warmborder bg-linen/60 p-6">
                      {comp.photo_url ? (
                        <img
                          src={comp.photo_url}
                          alt={`${comp.name} photograph`}
                          className="h-20 w-20 shrink-0 rounded-sm border border-warmborder object-cover shadow-soft"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-sm border border-brass/50 bg-walnut font-serif text-2xl font-semibold text-brass-soft">
                          {initials || 'FA'}
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ArchiveLabel tone={badge.tone}>{badge.label}</ArchiveLabel>
                          {comp.is_deceased && (
                            <ArchiveLabel tone="dark">Memorial AI Recreation</ArchiveLabel>
                          )}
                        </div>
                        <h3 className="break-words font-serif text-2xl font-semibold text-ink sm:text-3xl">
                          {comp.name}
                        </h3>
                        <p className="font-sans text-xs text-ink-muted">
                          {[comp.relationship, getLanguageLabel(comp.preferred_language), comp.birth_year ? `b. ${comp.birth_year}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 space-y-3 p-6">
                      {comp.biography && (
                        <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">
                          {comp.biography}
                        </p>
                      )}

                      <dl className="grid grid-cols-3 gap-2 rounded-sm border border-warmborder/80 bg-ivory/75 p-3 font-sans text-xs">
                        <div>
                          <dt className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">Memories</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums text-walnut">{comp.memory_count}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">Calls</dt>
                          <dd className="mt-0.5 font-semibold tabular-nums text-walnut">{comp.conversation_count}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">Consent</dt>
                          <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-deepforest">
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                            {comp.consent_authorized_at ? 'Verified' : 'Standard'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-warmborder bg-ivory/50 px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        <Link to={`/call/${comp.id}`} className="btn-forest px-4 text-xs">
                          <PhoneCall className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                          Start Conversation
                        </Link>
                        <Link to={`/companions/${comp.id}`} className="btn-outline px-4 text-xs">
                          Open Memory Archive
                        </Link>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCompanion(comp)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted transition hover:border-burgundy hover:bg-burgundy-soft hover:text-burgundy-dark"
                        aria-label={`Delete companion ${comp.name}`}
                        title="Delete profile"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Band 4: Recent Conversations & Saved Audio Memories */}
      <section className="band-linen py-14">
        <div className="archive-container grid gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-3xl font-semibold text-ink">
                Recent Conversations
              </h2>
              <Link
                to="/conversations"
                className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-terracotta-dark hover:underline"
              >
                All History ({conversations.length}) →
              </Link>
            </div>

            {conversations.length === 0 ? (
              <div className="memoir-sheet p-6 text-sm text-ink-muted">
                <MessageSquare className="mb-2 h-5 w-5 text-brass-dark" aria-hidden="true" />
                No voice calls started yet. Choose a companion above to begin a conversation.
              </div>
            ) : (
              <ul className="space-y-3">
                {conversations.slice(0, 4).map((conv) => (
                  <li key={conv.id} className="memoir-sheet p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-serif text-xl font-semibold text-ink">
                          {conv.companion_name}
                        </p>
                        <p className="font-sans text-xs text-ink-muted">
                          {getLanguageLabel(conv.language_code)} · {conv.turn_count} turns ·{' '}
                          {Math.round(conv.duration_seconds)}s
                        </p>
                      </div>
                      <Link
                        to={`/conversations?selected=${conv.id}`}
                        className="btn-outline px-3 py-1.5 text-xs"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        Reopen
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-3xl font-semibold text-ink">
                Recent Recorded Stories
              </h2>
              <Link
                to="/vault"
                className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-terracotta-dark hover:underline"
              >
                Full Memory Vault ({memories.length}) →
              </Link>
            </div>

            {memories.length === 0 ? (
              <div className="memoir-sheet p-6 text-sm text-ink-muted">
                Your family vault is ready for its first audio recording or uploaded voice clip.
              </div>
            ) : (
              <MemoryTimeline memories={memories} maxItems={3} />
            )}
          </div>
        </div>
      </section>

      {summary && (
        <section className="band-ivory border-t border-warmborder py-8">
          <div className="archive-container grid gap-6 md:grid-cols-3">
            <div className="memoir-sheet p-5 space-y-1.5">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Local Archive Storage
              </p>
              <p className="font-serif text-2xl font-semibold text-ink tabular-nums">
                {summary.storage.total_bytes >= 1024 * 1024
                  ? `${(summary.storage.total_bytes / (1024 * 1024)).toFixed(2)} MB`
                  : `${(summary.storage.total_bytes / 1024).toFixed(1)} KB`}{' '}
                ({summary.storage.total_files} files)
              </p>
              <Link to="/settings" className="inline-block font-sans text-xs font-semibold text-terracotta-dark hover:underline">
                View storage &amp; API health →
              </Link>
            </div>

            <div className="memoir-sheet p-5 space-y-1.5">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Pending Family Contributions
              </p>
              <p className="font-serif text-2xl font-semibold text-ink tabular-nums">
                {summary.counts.pending_contributions} awaiting review
              </p>
              <Link to="/family" className="inline-block font-sans text-xs font-semibold text-terracotta-dark hover:underline">
                Review family submissions →
              </Link>
            </div>

            <div className="memoir-sheet p-5 space-y-1.5">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Pending Voice Registrations
              </p>
              <p className="font-serif text-2xl font-semibold text-ink tabular-nums">
                {summary.counts.pending_voice_profiles} profile(s)
              </p>
              <Link to="/companions" className="inline-block font-sans text-xs font-semibold text-terracotta-dark hover:underline">
                Manage Voice Library →
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
