import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookmarkPlus, CheckCircle2, Download, PhoneCall, Trash2 } from 'lucide-react'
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
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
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
  const [deleteId, setDeleteId] = useState('')
  const [deleting, setDeleting] = useState(false)

  const loadList = async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    try {
      const [comps, convs] = await Promise.all([
        fetchCompanions(true, signal),
        fetchConversations({ companion_id: companionFilter, q: query.trim() || undefined }, signal),
      ])
      if (signal?.aborted) return
      setCompanions(comps)
      setConversations(convs)

      const targetId = initialSelected || convs[0]?.id
      if (targetId) {
        const detail = await fetchConversation(targetId).catch(() => null)
        if (!signal?.aborted) setSelectedDetail(detail)
      } else {
        setSelectedDetail(null)
      }
    } catch (err) {
      if (signal?.aborted) return
      setError(err instanceof Error ? err.message : 'Unable to load conversation history.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadList(controller.signal)
    }, 180)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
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
      setError(err instanceof Error ? err.message : 'Could not save conversation detail as memory.')
    } finally {
      setPromotingTurnId('')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteId) return
    setDeleting(true)
    try {
      await deleteConversation(deleteId)
      setConversations((prev) => prev.filter((c) => c.id !== deleteId))
      if (selectedDetail?.conversation.id === deleteId) {
        setSelectedDetail(null)
      }
      setDeleteId('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete conversation.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-8">
        <PageHeader
          eyebrow="Recorded Sessions"
          title="Conversations"
          description="Revisit transcripts and audio from previous companion sessions. Only details you choose to promote enter permanent biographies."
          actions={
            <Link to="/call" className="btn-primary">
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              Start a conversation
            </Link>
          }
        />

        <div className="grid grid-cols-1 gap-3 border-b border-[#E4E5DC] pb-5 md:grid-cols-12" role="search">
          <div className="min-w-0 md:col-span-7">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search conversation transcripts..."
              ariaLabel="Search conversation transcripts"
            />
          </div>
          <div className="min-w-0 md:col-span-5">
            <select
              value={companionFilter}
              onChange={(e) => setCompanionFilter(e.target.value)}
              aria-label="Filter by family person"
              className="input-field max-w-full"
            >
              <option value="all">All family profiles</option>
              {companions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.relationship ? `(${c.relationship})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ErrorAlert message={error} />

        {loading ? (
          <div className="skeleton-stone h-48" role="status" aria-label="Loading conversations" />
        ) : conversations.length === 0 ? (
          <EmptyState
            title="No conversations recorded yet"
            description="Open a family member profile to start your first spoken or written conversation."
            action={
              <Link to="/call" className="btn-primary">
                Start a conversation
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="paper-sheet min-w-0 divide-y divide-[#E4E5DC] lg:col-span-4">
              {conversations.map((conv) => {
                const selected = selectedDetail?.conversation.id === conv.id
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => void handleSelectConversation(conv.id)}
                    className={`block w-full px-5 py-4 text-left transition ${
                      selected ? 'bg-[#EEF0E8]/75' : 'hover:bg-[#F6F5F0]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-editorial text-xl text-[#28332B]">
                        {conv.companion_name}
                      </span>
                      <span className="shrink-0 font-sans text-xs tabular-nums text-[#747B70]">
                        {Math.round(conv.duration_seconds)}s
                      </span>
                    </div>
                    <p className="mt-0.5 font-sans text-xs text-[#747B70]">
                      {new Date(conv.started_at).toLocaleDateString()} · {conv.turn_count} turns ·{' '}
                      {getLanguageLabel(conv.language_code)}
                    </p>
                  </button>
                )
              })}
            </div>

            <div className="min-w-0 lg:col-span-8">
              {selectedDetail ? (
                <div className="paper-sheet min-w-0 space-y-6 p-6 sm:p-8">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E5DC] pb-4">
                    <div className="min-w-0">
                      <h2 className="break-words font-editorial text-2xl font-normal text-[#28332B]">
                        {selectedDetail.conversation.companion_name}
                      </h2>
                      <p className="font-sans text-xs text-[#747B70]">
                        {new Date(selectedDetail.conversation.started_at).toLocaleString()} ·{' '}
                        {selectedDetail.conversation.turn_count} turns
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/call/${selectedDetail.conversation.companion_id}`}
                        className="btn-primary px-3.5 py-1.5 text-xs"
                      >
                        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume call
                      </Link>
                      <a
                        href={`/api/conversations/${selectedDetail.conversation.id}/export`}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Export
                      </a>
                      <button
                        type="button"
                        onClick={() => setDeleteId(selectedDetail.conversation.id)}
                        className="btn-danger-outline px-3 py-1.5 text-xs"
                        aria-label="Delete conversation"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {selectedDetail.turns.length === 0 ? (
                    <p className="font-sans text-sm text-[#747B70]">No turns saved in this session.</p>
                  ) : (
                    <div className="space-y-4">
                      {selectedDetail.turns.map((turn) => (
                        <article
                          key={turn.id}
                          className={`rounded-lg border p-4 space-y-3 ${
                            turn.speaker_role === 'user'
                              ? 'border-[#E4E5DC] bg-[#F6F5F0]'
                              : 'border-[#B7C3A9]/60 bg-[#FFFFFF]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <ArchiveLabel tone={turn.speaker_role === 'user' ? 'stone' : 'olive'}>
                                {turn.speaker_role === 'user'
                                  ? 'You'
                                  : `${selectedDetail.conversation.companion_name} (AI-generated)`}
                              </ArchiveLabel>
                            </div>

                            {turn.speaker_role === 'companion' &&
                              (turn.promoted_fact_id ? (
                                <span className="inline-flex items-center gap-1 font-sans text-xs text-[#304A39]">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Saved in biography
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePromoteTurn(turn.id, selectedDetail.conversation.id)
                                  }
                                  disabled={promotingTurnId === turn.id}
                                  className="btn-secondary px-3 py-1 text-xs"
                                >
                                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Save to biography
                                </button>
                              ))}
                          </div>

                          <p className="break-words font-sans text-sm leading-relaxed text-[#28332B]">{turn.text}</p>

                          {turn.audio_url && (
                            <AudioWaveformPlayer
                              src={turn.audio_url}
                              title="Conversation turn audio"
                              isAiGenerated
                              providerLabel={turn.audio_provider}
                            />
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="paper-sheet p-8 font-sans text-sm text-[#747B70]">
                  Select a session from the list to read its transcript and audio.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete conversation"
        description="Permanently delete this conversation transcript and any retained session audio?"
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setDeleteId('')}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
