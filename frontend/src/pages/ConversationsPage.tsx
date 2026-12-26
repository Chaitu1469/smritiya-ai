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
        fetchCompanions(true),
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
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container space-y-2.5">
          <ArchiveLabel tone="accent">Session Replay · Audit &amp; Memory Promotion</ArchiveLabel>
          <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
            Conversation History &amp; Replay
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-[#9AA7BA]">
            Review past voice conversations by companion. Synthesized responses remain clearly marked and require explicit confirmation before saving into permanent memories.
          </p>
        </div>
      </section>

      <section className="border-b border-[#243047] bg-[#0D1220] py-4">
        <div className="studio-container grid gap-3 md:grid-cols-12" role="search">
          <div className="relative md:col-span-7">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search conversation transcripts"
              placeholder="Search conversation transcripts..."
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
              <option value="all">All Companions</option>
              {companions.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.relationship || 'Family'})</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-6">
        <ErrorAlert message={error} />

        {loading ? (
          <div className="surface-card p-8" role="status">
            <div className="skeleton-dark h-6 w-1/3 rounded" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="surface-card p-9 text-center text-sm text-[#9AA7BA]">
            <History className="mx-auto mb-2 h-6 w-6 text-[#8B7CFF]" aria-hidden="true" />
            No conversations recorded yet. Open a companion in your{' '}
            <Link to="/companions" className="font-semibold text-[#46D9C6] underline">Voice Library</Link>{' '}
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
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      selected
                        ? 'border-[#8B7CFF] bg-[#182235]'
                        : 'border-[#243047] bg-[#121A29] hover:border-[#8B7CFF]/55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-[#F4F6FC]">{conv.companion_name}</span>
                      <span className="font-mono-data text-[11px] text-[#46D9C6]">{Math.round(conv.duration_seconds)}s</span>
                    </div>
                    <p className="mt-1 font-mono-data text-[11px] text-[#9AA7BA]">
                      {new Date(conv.started_at).toLocaleString()} · {conv.turn_count} turns · {getLanguageLabel(conv.language_code)}
                    </p>
                  </button>
                )
              })}
            </div>

            <div className="lg:col-span-8">
              {selectedDetail ? (
                <div className="surface-card space-y-6 p-6 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#243047] pb-4">
                    <div>
                      <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
                        {selectedDetail.conversation.companion_name}
                      </h2>
                      <p className="font-mono-data text-xs text-[#9AA7BA]">
                        {new Date(selectedDetail.conversation.started_at).toLocaleString()} ·{' '}
                        {selectedDetail.conversation.usage_tokens_llm} LLM tokens ·{' '}
                        {selectedDetail.conversation.usage_chars_tts} synthesized chars
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/call/${selectedDetail.conversation.companion_id}`}
                        className="btn-voice px-3.5 text-xs"
                      >
                        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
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
                        className="btn-danger px-3 text-xs"
                        aria-label="Delete conversation"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {selectedDetail.turns.length === 0 ? (
                    <p className="text-sm text-[#9AA7BA]">No turns saved in this session.</p>
                  ) : (
                    <div className="space-y-4">
                      {selectedDetail.turns.map((turn) => (
                        <article
                          key={turn.id}
                          className={`rounded-xl border p-4 space-y-3 ${
                            turn.speaker_role === 'user'
                              ? 'border-[#243047] bg-[#0D1220]'
                              : 'border-[#8B7CFF]/40 bg-[#182235]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <ArchiveLabel tone={turn.speaker_role === 'user' ? 'muted' : 'accent'}>
                                {turn.speaker_role === 'user'
                                  ? 'You'
                                  : `${selectedDetail.conversation.companion_name} (AI-Generated)`}
                              </ArchiveLabel>
                              {turn.is_ai_generated && turn.audio_provider !== 'none' && (
                                <ArchiveLabel tone="voice">{turn.audio_provider}</ArchiveLabel>
                              )}
                            </div>

                            {turn.speaker_role === 'companion' && (
                              turn.promoted_fact_id ? (
                                <span className="inline-flex items-center gap-1 font-mono-data text-xs text-[#4DD4A5]">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Saved in Memory Vault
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
                                  <BookmarkPlus className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                                  Promote to Memory
                                </button>
                              )
                            )}
                          </div>

                          <p className="text-sm leading-relaxed text-[#F4F6FC]">{turn.text}</p>

                          {turn.audio_url && (
                            <AudioWaveformPlayer
                              src={turn.audio_url}
                              title={`Saved Turn Audio (${turn.audio_provider})`}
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
                <div className="surface-card p-8 text-sm text-[#9AA7BA]">
                  Select a conversation on the left to inspect its transcript and audio turns.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
