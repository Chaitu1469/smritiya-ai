import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Bell,
  CheckCircle2,
  Loader2,
  PhoneCall,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react'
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
      setError(err instanceof Error ? err.message : 'Unable to load Call Companion.')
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
      setError(err instanceof Error ? err.message : 'Unable to generate call prompts.')
    } finally {
      setGenerating(false)
    }
  }

  const handleToggleFavorite = async (prompt: CallPrompt) => {
    const updated = await updateCallPrompt(prompt.id, { is_favorite: !prompt.is_favorite })
    setPrompts((prev) => prev.map((p) => (p.id === prompt.id ? updated : p)))
  }

  const handleToggleDiscussed = async (prompt: CallPrompt) => {
    const updated = await updateCallPrompt(prompt.id, { is_discussed: !prompt.is_discussed })
    setPrompts((prev) => prev.map((p) => (p.id === prompt.id ? updated : p)))
  }

  const handleSaveNote = async (promptId: string, note: string, reminder: string) => {
    const updated = await updateCallPrompt(promptId, {
      personal_notes: note,
      reminder_at: reminder,
    })
    setPrompts((prev) => prev.map((p) => (p.id === promptId ? updated : p)))
  }

  const handleDeletePrompt = async (promptId: string) => {
    await deleteCallPrompt(promptId)
    setPrompts((prev) => prev.filter((p) => p.id !== promptId))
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
      setError(err instanceof Error ? err.message : 'Failed to log call.')
    } finally {
      setSavingLog(false)
    }
  }

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-10 pt-8 sm:pb-12 sm:pt-10">
        <div className="studio-container grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <ArchiveLabel tone="voice">
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              Call Companion · Resolution 06
            </ArchiveLabel>

            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              Your Next Family Call
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
              Turn real saved family memories into meaningful conversation starters, track what was discussed, and keep personal call reflections.
            </p>

            <div>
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
                {generating ? 'Crafting Questions...' : 'Generate Personalized Questions'}
              </button>
            </div>
          </div>

          <div className="surface-elevated p-5 space-y-3 lg:col-span-4">
            <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#46D9C6]">
              Call Prep Telemetry
            </p>
            <div className="grid grid-cols-3 gap-2 font-mono-data text-xs">
              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                <p className="text-[#64748B]">Stories</p>
                <p className="mt-0.5 text-lg font-semibold text-[#F4F6FC]">{memories.length}</p>
              </div>
              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                <p className="text-[#64748B]">Prompts</p>
                <p className="mt-0.5 text-lg font-semibold text-[#8B7CFF]">{prompts.length}</p>
              </div>
              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                <p className="text-[#64748B]">Logged</p>
                <p className="mt-0.5 text-lg font-semibold text-[#4DD4A5]">{logs.length}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-[#243047] bg-[#0D1220] py-4">
        <div className="studio-container grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cc-member-filter" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
              Filter by Family Member
            </label>
            <select
              id="cc-member-filter"
              value={selectedMember}
              onChange={(e) => setSelectedMember(e.target.value)}
              className="input-field"
            >
              <option value="all">All Family Members</option>
              {familyMembers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cc-memory-filter" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
              Focus on Saved Memory
            </label>
            <select
              id="cc-memory-filter"
              value={selectedMemoryId}
              onChange={(e) => setSelectedMemoryId(e.target.value)}
              className="input-field"
            >
              <option value="all">All Saved Memories</option>
              {memories.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} {m.family_member_name ? `(${m.family_member_name})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-6">
        <ErrorAlert message={error} />

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex items-baseline justify-between border-b border-[#243047] pb-2.5">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
                Conversation Prompts ({prompts.length})
              </h2>
              <span className="font-mono-data text-xs uppercase tracking-[0.14em] text-[#64748B]">
                Grounded in Vault
              </span>
            </div>

            {loading ? (
              <div className="surface-card space-y-3 p-6" role="status" aria-label="Loading call prompts">
                <div className="skeleton-dark h-5 w-1/3 rounded" />
                <div className="skeleton-dark h-12 w-full rounded" />
              </div>
            ) : memories.length === 0 ? (
              <div className="surface-card space-y-4 p-9 text-center">
                <p className="text-sm leading-relaxed text-[#9AA7BA]">
                  Save at least one family memory first so Smritiya AI can craft real, personalized questions from your loved one&apos;s stories.
                </p>
                <Link to="/record" className="btn-primary">
                  Record a Family Memory
                </Link>
              </div>
            ) : prompts.length === 0 ? (
              <div className="surface-card p-9 text-center text-sm text-[#9AA7BA]">
                No questions saved for this filter yet. Click <strong className="text-[#F4F6FC]">Generate Personalized Questions</strong> above to create grounded call starters.
              </div>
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

          <aside className="space-y-6 lg:col-span-4" aria-label="Call log and reflections">
            <form onSubmit={handleCreateCallLog} className="surface-card space-y-4 p-6">
              <div className="border-b border-[#243047] pb-2.5">
                <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">
                  Log a Family Call
                </h2>
                <p className="mt-0.5 text-xs text-[#9AA7BA]">
                  Record notes after your call and set an optional follow-up reminder.
                </p>
              </div>

              <div>
                <label htmlFor="cc-log-member" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Family Member Called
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
                <label htmlFor="cc-log-notes" className="mb-1.5 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Notes After Call
                </label>
                <textarea
                  id="cc-log-notes"
                  rows={3}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="What stories or updates did they share?"
                  className="input-field"
                />
              </div>

              <div>
                <label htmlFor="cc-log-reminder" className="mb-1.5 flex items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  <Bell className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" /> Next Call Reminder
                </label>
                <input
                  id="cc-log-reminder"
                  type="datetime-local"
                  value={logReminder}
                  onChange={(e) => setLogReminder(e.target.value)}
                  className="input-field"
                />
              </div>

              <button type="submit" disabled={savingLog} className="btn-voice w-full">
                {savingLog ? 'Saving...' : 'Save Call Reflection'}
              </button>
            </form>

            <div className="surface-card space-y-3 p-6">
              <h3 className="border-b border-[#243047] pb-2 font-display text-lg font-semibold text-[#F4F6FC]">
                Recent Call Notes ({logs.length})
              </h3>
              {logs.length === 0 ? (
                <p className="text-xs text-[#9AA7BA]">No calls logged yet.</p>
              ) : (
                <ul className="space-y-3">
                  {logs.map((log) => (
                    <li key={log.id} className="rounded-xl border border-[#243047] bg-[#0D1220] p-3.5 text-xs">
                      <div className="flex items-center justify-between gap-2 font-semibold text-[#F4F6FC]">
                        <span>{log.family_member_name}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-data text-[#9AA7BA]">
                            {new Date(log.called_at).toLocaleDateString()}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteCallLog(log.id)
                              setLogs((prev) => prev.filter((item) => item.id !== log.id))
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA7BA] hover:bg-[#FF6B75]/15 hover:text-[#FF9BA2]"
                            aria-label={`Delete call reflection for ${log.family_member_name}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {log.notes && <p className="mt-1.5 text-[#9AA7BA]">{log.notes}</p>}
                      {log.next_call_reminder_at && (
                        <p className="mt-1.5 inline-flex items-center gap-1 font-mono-data text-[#4DD4A5]">
                          <Bell className="h-3 w-3" />
                          Reminder: {log.next_call_reminder_at.replace('T', ' ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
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
  onSaveNote: (note: string, reminder: string) => void
  onDelete: () => void
}) {
  const [note, setNote] = useState(prompt.personal_notes)
  const [reminder, setReminder] = useState(prompt.reminder_at)
  const [expanded, setExpanded] = useState(Boolean(prompt.personal_notes || prompt.reminder_at))

  return (
    <article
      className={`surface-card space-y-3 p-5 transition duration-200 sm:p-6 ${
        prompt.is_discussed ? 'opacity-75' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA7BA]">
            {prompt.family_member_name && (
              <ArchiveLabel tone="accent">{prompt.family_member_name}</ArchiveLabel>
            )}
            {prompt.is_discussed && (
              <ArchiveLabel tone="emerald">Discussed</ArchiveLabel>
            )}
            {prompt.memory_title && (
              <Link to={`/memories/${prompt.memory_id}`} className="break-words text-[#46D9C6] hover:underline">
                From: {prompt.memory_title}
              </Link>
            )}
          </div>
          <h3 className="break-words font-display text-xl font-semibold leading-snug text-[#F4F6FC]">
            {prompt.question_text}
          </h3>
          {prompt.source_context && (
            <p className="break-words text-xs text-[#9AA7BA]">
              Inspired by: {prompt.source_context}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-pressed={prompt.is_favorite}
            onClick={onToggleFavorite}
            className={`flex h-10 w-10 items-center justify-center rounded-lg border transition ${
              prompt.is_favorite
                ? 'border-[#8B7CFF] bg-[#8B7CFF]/15 text-[#C4BCFF]'
                : 'border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:text-[#F4F6FC]'
            }`}
            title={prompt.is_favorite ? 'Remove favorite' : 'Save favorite'}
            aria-label="Toggle favorite question"
          >
            <Star className={`h-4 w-4 ${prompt.is_favorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={prompt.is_discussed}
            onClick={onToggleDiscussed}
            className={`flex h-10 w-10 items-center justify-center rounded-lg border transition ${
              prompt.is_discussed
                ? 'border-[#4DD4A5] bg-[#4DD4A5]/15 text-[#4DD4A5]'
                : 'border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:text-[#4DD4A5]'
            }`}
            title={prompt.is_discussed ? 'Discussed' : 'Mark as discussed'}
            aria-label="Mark question discussed"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] transition hover:border-[#FF6B75]/60 hover:text-[#FF9BA2]"
            aria-label="Delete prompt"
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
          className="inline-flex min-h-[38px] items-center font-mono-data text-xs uppercase tracking-[0.12em] text-[#8B7CFF] hover:text-[#A5F3E5]"
        >
          {expanded ? 'Hide notes & reminder' : 'Add post-call notes or reminder'}
        </button>

        {expanded && (
          <div className="mt-2 space-y-2.5 rounded-xl border border-[#243047] bg-[#0D1220] p-4">
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-label="Post-call note for prompt"
              placeholder="Write what they shared when you asked this..."
              className="input-field text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="datetime-local"
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                className="input-field min-w-0 max-w-full w-auto py-1.5 text-xs"
                aria-label="Question reminder"
              />
              <button
                type="button"
                onClick={() => onSaveNote(note, reminder)}
                className="btn-outline px-3 py-1.5 text-xs"
              >
                Save Note
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
