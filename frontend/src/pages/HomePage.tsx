import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  AudioWaveform,
  BookOpen,
  History,
  Mic,
  PhoneCall,
  PlusCircle,
  Radio,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import {
  deleteCompanion,
  fetchCompanions,
  fetchConversations,
  fetchMemories,
  fetchWorkspaceSummary,
} from '../lib/api'
import { formatBytes } from '../lib/audioRecorder'
import { getLanguageLabel } from '../lib/languages'
import type {
  CapabilitiesStatus,
  Companion,
  Conversation,
  Memory,
  WorkspaceSummary,
} from '../types'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { VoiceAvatar } from '../components/VoiceAvatar'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'
import { MemoryTimeline } from '../components/archive/MemoryTimeline'

interface HomePageProps {
  capabilities: CapabilitiesStatus | null
}

function getVoiceBadge(
  companion: Companion,
): { label: string; tone: 'emerald' | 'accent' | 'danger' | 'muted' } {
  if (companion.voice_mode === 'bulbul_preset') {
    return { label: 'Bulbul Preset Narrator (Non-Cloned)', tone: 'muted' }
  }
  if (companion.voice_status === 'active') {
    return { label: 'Cloned Voice Ready (Sarvam)', tone: 'emerald' }
  }
  if (companion.voice_status === 'failed') {
    return { label: 'Voice Clone Failed · Retry', tone: 'danger' }
  }
  if (companion.voice_profile_id) {
    return { label: 'Consent Verified · Register Voice', tone: 'accent' }
  }
  return { label: 'No Voice Sample Yet', tone: 'muted' }
}

export function HomePage({ capabilities }: HomePageProps) {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadWorkspace = async () => {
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
      setError(err instanceof Error ? err.message : 'Unable to load workspace.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadWorkspace()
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
    <div className="pb-16">
      {/* Hero Section */}
      <section className="relative border-b border-[#243047] bg-[#080B12] pb-12 pt-10 sm:pb-16 sm:pt-14">
        <div className="voice-grid-overlay pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="studio-container relative z-10 grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <ArchiveLabel tone="accent">Voice Memory Intelligence</ArchiveLabel>
              <ArchiveLabel tone={capabilities?.sarvam_api_configured ? 'emerald' : 'muted'}>
                {capabilities?.sarvam_api_configured ? 'Sarvam Engine Ready' : 'Sarvam Key Pending'}
              </ArchiveLabel>
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-4xl font-bold tracking-tight text-[#F4F6FC] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
                Keep their voices close.
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-[#9AA7BA] sm:text-lg">
                Preserve the voices, stories and memories that matter. Revisit them through meaningful AI conversations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/companions/new" className="btn-primary">
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Create Voice Companion
              </Link>
              <Link to="/companions" className="btn-secondary">
                <AudioWaveform className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                Open Voice Library
              </Link>
              <Link to="/call" className="btn-outline">
                <PhoneCall className="h-4 w-4 text-[#8B7CFF]" aria-hidden="true" />
                Start a Conversation
              </Link>
              <Link to="/vault" className="btn-outline">
                <BookOpen className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                Explore Memory Vault
              </Link>
            </div>

            <StatusBanner capabilities={capabilities} />
          </div>

          {/* Real Acoustic Signal Panel (Zero Mock Metrics / Zero Stock Images) */}
          <div className="lg:col-span-5">
            <div className="surface-elevated p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#243047] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#46D9C6]/35 bg-[#46D9C6]/10 text-[#46D9C6]">
                    <Radio className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#46D9C6]">
                      System Telemetry
                    </p>
                    <p className="font-display text-sm font-semibold text-[#F4F6FC]">
                      Live Workspace State
                    </p>
                  </div>
                </div>
                <Link
                  to="/settings"
                  className="font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#8B7CFF] hover:text-[#A5F3E5]"
                >
                  Diagnostics
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <p className="font-mono-data text-[11px] uppercase tracking-[0.1em] text-[#64748B]">
                    Voice Profiles
                  </p>
                  <p className="mt-1 font-mono-data text-2xl font-semibold text-[#F4F6FC]">
                    {companions.length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <p className="font-mono-data text-[11px] uppercase tracking-[0.1em] text-[#64748B]">
                    Saved Memories
                  </p>
                  <p className="mt-1 font-mono-data text-2xl font-semibold text-[#F4F6FC]">
                    {memories.length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <p className="font-mono-data text-[11px] uppercase tracking-[0.1em] text-[#64748B]">
                    Call Sessions
                  </p>
                  <p className="mt-1 font-mono-data text-2xl font-semibold text-[#F4F6FC]">
                    {conversations.length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <p className="font-mono-data text-[11px] uppercase tracking-[0.1em] text-[#64748B]">
                    Vault Storage
                  </p>
                  <p className="mt-1 font-mono-data text-2xl font-semibold text-[#46D9C6]">
                    {summary ? formatBytes(summary.storage.total_bytes) : '0 B'}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5 text-xs leading-relaxed text-[#9AA7BA]">
                <div className="mb-1.5 flex items-center gap-1.5 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#A5F3E5]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#4DD4A5]" aria-hidden="true" />
                  Consent &amp; Grounding Policy
                </div>
                Every cloned voice identity requires documented rights, explicit AI disclosure, and isolated per-person memory retrieval via Sarvam 105B.
              </div>

              <div className="flex flex-wrap gap-2">
                <Link to="/record" className="btn-outline flex-1 text-xs">
                  <Mic className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                  Record Story
                </Link>
                <Link to="/call-companion" className="btn-outline flex-1 text-xs">
                  Call Prompts
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="studio-container mt-10 space-y-12">
        <ErrorAlert message={error} onRetry={() => void loadWorkspace()} />

        {/* Section 1: Saved Voice Companions */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono-data text-xs uppercase tracking-[0.16em] text-[#46D9C6]">
                Multi-Person Registry
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#F4F6FC] sm:text-3xl">
                Saved Voice Companions
              </h2>
            </div>
            <Link to="/companions" className="btn-outline text-xs">
              View Voice Library
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading workspace">
              {[0, 1, 2].map((i) => (
                <div key={i} className="surface-card p-6 space-y-3">
                  <div className="skeleton-dark h-12 w-12 rounded-xl" />
                  <div className="skeleton-dark h-5 w-2/3 rounded" />
                  <div className="skeleton-dark h-4 w-full rounded" />
                </div>
              ))}
            </div>
          ) : companions.length === 0 ? (
            <div className="surface-card p-8 sm:p-10 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#8B7CFF]/35 bg-[#8B7CFF]/10 text-[#8B7CFF]">
                <AudioWaveform className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h3 className="font-display text-2xl font-semibold text-[#F4F6FC]">
                  Your family memory workspace is ready
                </h3>
                <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#9AA7BA]">
                  No companion profiles have been created yet. Create a verified voice identity with explicit consent or upload a genuine family story recording to begin.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <Link to="/companions/new" className="btn-primary">
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  Create First Companion
                </Link>
                <Link to="/record" className="btn-outline">
                  <Mic className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                  Record / Upload Audio
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {companions.map((comp) => {
                const badge = getVoiceBadge(comp)
                return (
                  <article key={comp.id} className="surface-card flex flex-col justify-between p-5 space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <VoiceAvatar id={comp.id} name={comp.name} photoUrl={comp.photo_url} size="md" />
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-lg font-semibold text-[#F4F6FC]">
                              {comp.name}
                            </h3>
                            <p className="truncate font-sans text-xs text-[#9AA7BA]">
                              {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCompanion(comp)}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-[#64748B] transition hover:border-[#FF6B75]/40 hover:bg-[#FF6B75]/10 hover:text-[#FF9BA2]"
                          aria-label={`Delete ${comp.name}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <ArchiveLabel tone={badge.tone}>{badge.label}</ArchiveLabel>
                        {comp.is_deceased && <ArchiveLabel tone="muted">Memorial Archive</ArchiveLabel>}
                      </div>

                      {comp.biography && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-[#9AA7BA]">
                          {comp.biography}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 border-t border-[#243047] pt-3">
                      <div className="flex items-center justify-between font-mono-data text-[11px] text-[#64748B]">
                        <span>{comp.memory_count} memories</span>
                        <span>{comp.conversation_count} calls</span>
                      </div>
                      <div className="flex gap-2">
                        <Link to={`/call/${comp.id}`} className="btn-voice flex-1 px-3 py-2 text-xs">
                          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                          Call
                        </Link>
                        <Link to={`/companions/${comp.id}`} className="btn-outline flex-1 px-3 py-2 text-xs">
                          Workspace
                        </Link>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {summary &&
          ((summary.pending_contributions?.length ?? 0) > 0 ||
            (summary.pending_voice_profiles?.length ?? 0) > 0) && (
            <section className="surface-abyss space-y-3 p-5">
              <p className="font-mono-data text-xs uppercase tracking-[0.14em] text-[#8B7CFF]">
                Pending Verification &amp; Review Tasks
              </p>
              <ul className="space-y-2 text-xs text-[#9AA7BA]">
                {(summary.pending_voice_profiles || []).map((vp) => (
                  <li
                    key={vp.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#243047] bg-[#121A29] px-3.5 py-2.5"
                  >
                    <span>
                      Voice clone profile for <strong className="text-[#F4F6FC]">{vp.family_member_name}</strong> ({vp.status})
                    </span>
                    <Link to="/companions" className="font-mono-data text-[#46D9C6] hover:underline">
                      Resolve →
                    </Link>
                  </li>
                ))}
                {(summary.pending_contributions || []).map((contrib) => (
                  <li
                    key={contrib.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#243047] bg-[#121A29] px-3.5 py-2.5"
                  >
                    <span>
                      Contribution &ldquo;{contrib.title}&rdquo; for <strong className="text-[#F4F6FC]">{contrib.companion_name}</strong> by {contrib.contributor_name}
                    </span>
                    <Link to="/family" className="font-mono-data text-[#46D9C6] hover:underline">
                      Review →
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

        {/* Section 2: Recent Memories & Conversations */}
        {(memories.length > 0 || conversations.length > 0) && (
          <>
            <EditorialDivider label="Recent Activity" />
            <div className="grid gap-8 lg:grid-cols-12">
              <section className="space-y-4 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                    Recent Recorded Memories
                  </h2>
                  <Link to="/vault" className="font-mono-data text-xs text-[#8B7CFF] hover:text-[#A5F3E5]">
                    All in Vault →
                  </Link>
                </div>
                {memories.length === 0 ? (
                  <p className="surface-card p-5 text-xs text-[#9AA7BA]">
                    No audio stories recorded yet. Record or upload audio to generate Saaras transcripts and 105B insights.
                  </p>
                ) : (
                  <MemoryTimeline memories={memories} maxItems={4} />
                )}
              </section>

              <section className="space-y-4 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                    Recent Conversations
                  </h2>
                  <Link to="/conversations" className="font-mono-data text-xs text-[#8B7CFF] hover:text-[#A5F3E5]">
                    Full History →
                  </Link>
                </div>
                {conversations.length === 0 ? (
                  <p className="surface-card p-5 text-xs text-[#9AA7BA]">
                    No live conversation sessions recorded yet. Start a voice session from any companion profile.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {conversations.slice(0, 5).map((conv) => (
                      <li key={conv.id}>
                        <Link
                          to={`/conversations?selected=${conv.id}`}
                          className="surface-card block p-4 transition hover:border-[#8B7CFF]/60 hover:bg-[#182235]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#F4F6FC]">
                              <History className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                              {conv.companion_name || 'Companion Call'}
                            </span>
                            <span className="font-mono-data text-[11px] text-[#64748B]">
                              {conv.turn_count} turns · {Math.round(conv.duration_seconds)}s
                            </span>
                          </div>
                          <p className="mt-1 font-mono-data text-[11px] text-[#9AA7BA]">
                            {new Date(conv.started_at).toLocaleString()} · {getLanguageLabel(conv.language_code)}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
