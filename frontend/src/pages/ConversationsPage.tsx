import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  BookmarkPlus,
  CheckCircle2,
  Download,
  History,
  PhoneCall,
  Search,
  Trash2,
} from 'lucide-react'
import {
  deleteConversation,
  fetchCompanions,
  fetchConversation,
  fetchConversations,
  promoteTurnToMemory,
} from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { Companion, Conversation, ConversationDetail } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function ConversationsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialSelected = searchParams.get('selected') || ''

  const [companions, setCompanions] = useState<Companion[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedDetail, setSelectedDetail] = useState<ConversationDetail | null>(null)
  const [companionFilter, setCompanionFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [promotingTurnId, setPromotingTurnId] = useState('')

  const loadList = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, convs] = await Promise.all([
        fetchCompanions(),
        fetchConversations({ companion_id: companionFilter, q: query.trim() || undefined }),
      ])
      setCompanions(comps)
      setConversations(convs)

      const targetId = initialSelected || convs[0]?.id
      if (targetId) {
        const detail = await fetchConversation(targetId).catch(() => null)
        setSelectedDetail(detail)
      } else {
        setSelectedDetail(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversation history.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadList()
  }, [companionFilter, query])

  const handleSelectConversation = async (convId: string) => {
    setSearchParams({ selected: convId })
    try {
      setSelectedDetail(await fetchConversation(convId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversation.')
    }
  }

  const handlePromoteTurn = async (turnId: string, convId: string) => {
    setPromotingTurnId(turnId)
    setError('')
    try {
      const created = await promoteTurnToMemory(convId, turnId, { category: 'story' })
      setSelectedDetail((prev) =>
        prev
          ? {
              ...prev,
              turns: prev.turns.map((t) =>
                t.id === turnId ? { ...t, promoted_fact_id: created.id } : t,
              ),
            }
          : null,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save conversation insight as memory.')
    } finally {
      setPromotingTurnId('')
    }
  }

  const handleDelete = async (convId: string) => {
    if (!window.confirm('Delete this conversation transcript and retained turn audio permanently?')) return
    await deleteConversation(convId)
    setConversations((prev) => prev.filter((c) => c.id !== convId))
    if (selectedDetail?.conversation.id === convId) {
      setSelectedDetail(null)
    }
  }

  return (
    <div>
      {/* Band 1: Deep Walnut Conversation Archive Header */}
      <section className="band-walnut archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 space-y-3">
          <ArchiveLabel tone="dark">Module VII · Independent Conversation History</ArchiveLabel>
          <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
            Conversation History &amp; Replay
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-ivory/90 sm:text-base">
            Review past voice conversations separately by companion. Generated responses remain clearly labeled and require explicit approval before saving into verified permanent memories.
          </p>
        </div>
      </section>

      {/* Band 2: Filter Rail */}
      <section className="band-linen py-5">
        <div className="archive-container grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-7">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search conversation transcripts"
              placeholder="Search past conversation transcripts..."
              className="input-field pl-10"
            />
          </div>
          <div className="md:col-span-5">
            <select
              value={companionFilter}
              onChange={(e) => setCompanionFilter(e.target.value)}
              aria-label="Filter history by companion"
              className="input-field"
            >
              <option value="all">All Family Companions</option>
              {companions.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.relationship || 'Family'})</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Band 3: Session List & Replay Pane */}
      <section className="band-ivory py-12">
        <div className="archive-container space-y-6">
          <ErrorAlert message={error} />

          {loading ? (
            <div className="memoir-sheet p-8" role="status">
              <div className="skeleton-warm h-6 w-1/3 rounded-sm" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="correspondence-paper p-9 text-center text-sm text-ink-muted">
              <History className="mx-auto mb-2 h-6 w-6 text-brass-dark" aria-hidden="true" />
              No conversations recorded yet. Open a companion in your{' '}
              <Link to="/" className="font-semibold text-terracotta-dark underline">Family Voice Library</Link>{' '}
              to start a real-time call.
            </div>
          ) : (
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-4">
                {conversations.map((conv) => {
                  const selected = selectedDetail?.conversation.id === conv.id
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => void handleSelectConversation(conv.id)}
                      className={`w-full rounded-md border p-4 text-left transition ${
                        selected
                          ? 'border-terracotta-dark bg-brass-soft/60 shadow-soft'
                          : 'border-warmborder bg-paper hover:border-brass-dark'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif text-xl font-semibold text-ink">{conv.companion_name}</span>
                        <span className="font-sans text-[11px] tabular-nums text-ink-muted">{Math.round(conv.duration_seconds)}s</span>
                      </div>
                      <p className="mt-1 font-sans text-xs text-ink-muted">
                        {new Date(conv.started_at).toLocaleString()} · {conv.turn_count} turns · {getLanguageLabel(conv.language_code)}
                      </p>
                    </button>
                  )
                })}
              </div>

              <div className="lg:col-span-8">
                {selectedDetail ? (
                  <div className="memoir-sheet space-y-6 p-6 sm:p-7">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-warmborder pb-4">
                      <div>
                        <h2 className="font-serif text-3xl font-semibold text-ink">
                          {selectedDetail.conversation.companion_name}
                        </h2>
                        <p className="font-sans text-xs text-ink-muted">
                          {new Date(selectedDetail.conversation.started_at).toLocaleString()} ·{' '}
                          {selectedDetail.conversation.usage_tokens_llm} LLM tokens ·{' '}
                          {selectedDetail.conversation.usage_chars_tts} synthesized chars
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          to={`/call/${selectedDetail.conversation.companion_id}`}
                          className="btn-forest px-3.5 text-xs"
                        >
                          <PhoneCall className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                          New Call
                        </Link>
                        <a
                          href={`/api/conversations/${selectedDetail.conversation.id}/export`}
                          className="btn-outline px-3 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Export
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDelete(selectedDetail.conversation.id)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted hover:border-burgundy hover:text-burgundy-dark"
                          aria-label="Delete conversation"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {selectedDetail.turns.length === 0 ? (
                      <p className="text-sm text-ink-muted">No turns saved in this session.</p>
                    ) : (
                      <div className="space-y-4">
                        {selectedDetail.turns.map((turn) => (
                          <article
                            key={turn.id}
                            className={`rounded-sm border p-4 space-y-3 ${
                              turn.speaker_role === 'user'
                                ? 'border-warmborder bg-ivory/75'
                                : 'border-olive/45 bg-paper'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <ArchiveLabel tone={turn.speaker_role === 'user' ? 'paper' : 'burgundy'}>
                                  {turn.speaker_role === 'user'
                                    ? 'You'
                                    : `${selectedDetail.conversation.companion_name} (AI-Generated)`}
                                </ArchiveLabel>
                                {turn.is_ai_generated && turn.audio_provider !== 'none' && (
                                  <ArchiveLabel tone="brass">{turn.audio_provider}</ArchiveLabel>
                                )}
                              </div>

                              {turn.speaker_role === 'companion' && (
                                turn.promoted_fact_id ? (
                                  <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-deepforest">
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Approved into Archive
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handlePromoteTurn(turn.id, selectedDetail.conversation.id)
                                    }
                                    disabled={promotingTurnId === turn.id}
                                    className="btn-outline px-3 py-1.5 text-xs"
                                  >
                                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                    Approve as Permanent Memory
                                  </button>
                                )
                              )}
                            </div>

                            <p className="font-body text-sm leading-relaxed text-ink">{turn.text}</p>

                            {turn.audio_url && (
                              <AudioWaveformPlayer
                                src={turn.audio_url}
                                title={`Saved Response (${turn.audio_provider})`}
                                isAiGenerated={true}
                                providerLabel={turn.audio_provider}
                              />
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="memoir-sheet p-8 text-sm text-ink-muted">Select a conversation on the left to inspect transcript and audio.</div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
