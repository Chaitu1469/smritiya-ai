import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Loader2, Sparkles, Star, Trash2 } from 'lucide-react'
import {
  createCallLog,
  deleteCallLog,
  deleteCallPrompt,
  fetchCallLogs,
  fetchCallPrompts,
  fetchMemories,
  generateCallPrompts,
  updateCallPrompt,
} from '../lib/api'
import type { CallLog, CallPrompt, Memory } from '../types'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function CallCompanionPage() {
  const [searchParams] = useSearchParams()
  const initialMemoryId = searchParams.get('memory') || 'all'

  const [memories, setMemories] = useState<Memory[]>([])
  const [prompts, setPrompts] = useState<CallPrompt[]>([])
  const [logs, setLogs] = useState<CallLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedMember, setSelectedMember] = useState('all')
  const [selectedMemoryId, setSelectedMemoryId] = useState(initialMemoryId)
  const [generating, setGenerating] = useState(false)

  const [logMemberName, setLogMemberName] = useState('')
  const [logNotes, setLogNotes] = useState('')
  const [logReminder, setLogReminder] = useState('')
  const [savingLog, setSavingLog] = useState(false)

  const loadAll = async () => {
    setLoading(true)
    try {
      const [mems, ps, ls] = await Promise.all([
        fetchMemories(),
        fetchCallPrompts({
          family_member: selectedMember !== 'all' ? selectedMember : undefined,
          memory_id: selectedMemoryId !== 'all' ? selectedMemoryId : undefined,
        }),
        fetchCallLogs(),
      ])
      setMemories(mems)
      setPrompts(ps)
      setLogs(ls)
      if (!logMemberName && mems[0]?.family_member_name) {
        setLogMemberName(mems[0].family_member_name)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load call notes.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [selectedMember, selectedMemoryId])

  const familyMembers = useMemo(() => {
    const names = new Set<string>()
    memories.forEach((m) => {
      if (m.family_member_name.trim()) names.add(m.family_member_name.trim())
    })
    return Array.from(names).sort()
  }, [memories])

  const handleGenerate = async () => {
    setError('')
    setGenerating(true)
    try {
      const created = await generateCallPrompts({
        memory_id: selectedMemoryId !== 'all' ? selectedMemoryId : undefined,
        family_member_name: selectedMember !== 'all' ? selectedMember : undefined,
      })
      setPrompts((prev) => [...created, ...prev])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate conversation prompts.')
    } finally {
      setGenerating(false)
    }
  }

  const handleToggleFavorite = async (prompt: CallPrompt) => {
    setError('')
    try {
      const updated = await updateCallPrompt(prompt.id, { is_favorite: !prompt.is_favorite })
      setPrompts((prev) => prev.map((p) => (p.id === prompt.id ? updated : p)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update prompt favorite.')
    }
  }

  const handleToggleDiscussed = async (prompt: CallPrompt) => {
    setError('')
    try {
      const updated = await updateCallPrompt(prompt.id, { is_discussed: !prompt.is_discussed })
      setPrompts((prev) => prev.map((p) => (p.id === prompt.id ? updated : p)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update discussed status.')
    }
  }

  const handleSaveNote = async (promptId: string, note: string, reminder: string) => {
    setError('')
    try {
      const updated = await updateCallPrompt(promptId, {
        personal_notes: note,
        reminder_at: reminder,
      })
      setPrompts((prev) => prev.map((p) => (p.id === promptId ? updated : p)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save prompt note.')
    }
  }

  const handleDeletePrompt = async (promptId: string) => {
    setError('')
    try {
      await deleteCallPrompt(promptId)
      setPrompts((prev) => prev.filter((p) => p.id !== promptId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete prompt.')
    }
  }

  const handleCreateCallLog = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!logMemberName.trim()) {
      setError('Enter which family member you called.')
      return
    }
    setSavingLog(true)
    setError('')
    try {
      const created = await createCallLog({
        family_member_name: logMemberName.trim(),
        memory_id: selectedMemoryId !== 'all' ? selectedMemoryId : null,
        notes: logNotes.trim(),
        next_call_reminder_at: logReminder,
      })
      setLogs((prev) => [created, ...prev])
      setLogNotes('')
      setLogReminder('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save call log.')
    } finally {
      setSavingLog(false)
    }
  }

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-8">
        <PageHeader
          eyebrow="Staying Close"
          title="Call companion"
          description="Thoughtful questions inspired by your saved family stories, plus personal notes after each phone call."
          actions={
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating || memories.length === 0}
              className="btn-primary"
            >
              {generating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              {generating ? 'Drafting questions...' : 'Draft call questions'}
            </button>
          }
        />

        <div className="grid gap-4 border-b border-[#E3E5DC] pb-5 sm:grid-cols-2">
          <div>
            <label htmlFor="cc-member-filter" className="field-label">
              Filter by family member
            </label>
            <select
              id="cc-member-filter"
              value={selectedMember}
              onChange={(e) => setSelectedMember(e.target.value)}
              className="input-field"
            >
              <option value="all">All family members</option>
              {familyMembers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cc-memory-filter" className="field-label">
              Focus on a story
            </label>
            <select
              id="cc-memory-filter"
              value={selectedMemoryId}
              onChange={(e) => setSelectedMemoryId(e.target.value)}
              className="input-field"
            >
              <option value="all">All saved stories</option>
              {memories.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} {m.family_member_name ? `(${m.family_member_name})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ErrorAlert message={error} />

        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <h2 className="font-editorial text-2xl font-normal text-[#29342D]">
              Questions for your next call ({prompts.length})
            </h2>

            {loading ? (
              <div className="skeleton-stone h-36" role="status" aria-label="Loading prompts" />
            ) : memories.length === 0 ? (
              <EmptyState
                title="Save a story first"
                description="Once you record or upload a family story, we can suggest personal questions to ask on your next phone call."
                action={
                  <Link to="/record" className="btn-primary">
                    Record a story
                  </Link>
                }
              />
            ) : prompts.length === 0 ? (
              <EmptyState
                title="No questions drafted yet"
                description="Click Draft call questions above to generate conversation starters grounded in saved stories."
              />
            ) : (
              prompts.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  onToggleFavorite={() => void handleToggleFavorite(prompt)}
                  onToggleDiscussed={() => void handleToggleDiscussed(prompt)}
                  onSaveNote={(note, rem) => void handleSaveNote(prompt.id, note, rem)}
                  onDelete={() => void handleDeletePrompt(prompt.id)}
                />
              ))
            )}
          </div>

          <aside className="space-y-6 lg:col-span-4" aria-label="Call log">
            <form onSubmit={(e) => void handleCreateCallLog(e)} className="paper-sheet space-y-4 p-6">
              <h2 className="border-b border-[#E3E5DC] pb-2 font-editorial text-2xl font-normal text-[#29342D]">
                Log a call
              </h2>
              <div>
                <label htmlFor="cc-log-member" className="field-label">
                  Who did you speak with? *
                </label>
                <input
                  id="cc-log-member"
                  type="text"
                  value={logMemberName}
                  onChange={(e) => setLogMemberName(e.target.value)}
                  placeholder="e.g., Thatha, Amma"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="cc-log-notes" className="field-label">
                  Highlights or stories shared
                </label>
                <textarea
                  id="cc-log-notes"
                  rows={3}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="What lingered after the call..."
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="cc-log-reminder" className="field-label">
                  Next call reminder (optional)
                </label>
                <input
                  id="cc-log-reminder"
                  type="datetime-local"
                  value={logReminder}
                  onChange={(e) => setLogReminder(e.target.value)}
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={savingLog} className="btn-primary w-full">
                {savingLog ? 'Saving...' : 'Save call note'}
              </button>
            </form>

            {logs.length > 0 && (
              <div className="paper-sheet divide-y divide-[#E3E5DC] p-5">
                <h3 className="pb-2 font-editorial text-xl font-normal text-[#29342D]">
                  Recent call notes ({logs.length})
                </h3>
                {logs.map((log) => (
                  <div key={log.id} className="space-y-1 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-sm font-medium text-[#29342D]">
                        {log.family_member_name}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCallLog(log.id)
                          setLogs((prev) => prev.filter((item) => item.id !== log.id))
                        }}
                        aria-label="Delete call note"
                        className="rounded p-1 text-[#72796F] hover:text-[#8E3F35]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    {log.notes && (
                      <p className="font-sans text-xs leading-relaxed text-[#72796F]">{log.notes}</p>
                    )}
                    <p className="font-sans text-[11px] text-[#72796F]">
                      {new Date(log.called_at).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}

function PromptCard({
  prompt,
  onToggleFavorite,
  onToggleDiscussed,
  onSaveNote,
  onDelete,
}: {
  prompt: CallPrompt
  onToggleFavorite: () => void
  onToggleDiscussed: () => void
  onSaveNote: (note: string, rem: string) => void
  onDelete: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [note, setNote] = useState(prompt.personal_notes || '')
  const [reminder, setReminder] = useState(prompt.reminder_at || '')

  return (
    <article className="paper-sheet space-y-3 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {prompt.family_member_name && (
              <ArchiveLabel tone="olive">{prompt.family_member_name}</ArchiveLabel>
            )}
            {prompt.memory_title && (
              <Link
                to={`/memories/${prompt.memory_id}`}
                className="font-sans text-xs font-medium text-[#3E5945] hover:underline"
              >
                From: {prompt.memory_title}
              </Link>
            )}
          </div>
          <h3 className="font-editorial text-xl leading-snug text-[#29342D]">
            {prompt.question_text}
          </h3>
          {prompt.source_context && (
            <p className="font-sans text-xs text-[#72796F]">Inspired by: {prompt.source_context}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-pressed={prompt.is_favorite}
            onClick={onToggleFavorite}
            aria-label="Toggle favorite question"
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              prompt.is_favorite
                ? 'border-[#A38B62] bg-[#A38B62]/15 text-[#755F3A]'
                : 'border-[#E3E5DC] bg-[#FFFFFF] text-[#72796F] hover:text-[#29342D]'
            }`}
          >
            <Star className={`h-4 w-4 ${prompt.is_favorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={prompt.is_discussed}
            onClick={onToggleDiscussed}
            aria-label="Mark question discussed"
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              prompt.is_discussed
                ? 'border-[#3E5945] bg-[#3E5945]/15 text-[#3E5945]'
                : 'border-[#E3E5DC] bg-[#FFFFFF] text-[#72796F] hover:text-[#3E5945]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            aria-label="Delete prompt"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E3E5DC] bg-[#FFFFFF] text-[#72796F] hover:text-[#8E3F35]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="font-sans text-xs font-medium text-[#3E5945] hover:underline"
        >
          {expanded ? 'Hide reflection note' : 'Add reflection note or reminder'}
        </button>

        {expanded && (
          <div className="stone-panel mt-2 space-y-2.5 p-4">
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-label="Post-call note"
              placeholder="Write what they shared when you asked..."
              className="input-field text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="datetime-local"
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                aria-label="Reminder date"
                className="input-field w-auto py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => onSaveNote(note, reminder)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Save note
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
