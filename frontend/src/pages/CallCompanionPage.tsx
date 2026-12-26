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
import { PhotoFrame } from '../components/archive/PhotoFrame'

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
    <div>
      {/* Band 1: Deep Forest & Warm Brass Intimate Letter Preparation Header */}
      <section className="band-forest archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <ArchiveLabel tone="dark">
              <PhoneCall className="h-3.5 w-3.5 text-brass" />
              Call Companion · Resolution 06
            </ArchiveLabel>

            <div className="space-y-2">
              <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
                Your Next Family Call
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">
                Turn saved memories into thoughtful conversation starters—like personal notes tucked neatly inside a letter before you call home.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generating || memories.length === 0}
                className="btn-brass"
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

          <div className="md:max-w-sm lg:col-span-4 lg:max-w-none">
            <PhotoFrame
              variant="dark"
              src="/assets/heirloom-grandfather.jpg"
              alt="Grandfather speaking warmly with his granddaughter on an afternoon verandah"
              caption="Stories worth asking about"
              plateLabel="Sunday Call"
              aspectClassName="aspect-[4/3]"
            />
          </div>
        </div>
      </section>

      {/* Band 1B: Soft Linen Context Selection Rail (Harmonized with Archival Palette) */}
      <section className="band-linen py-5">
        <div className="archive-container grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="cc-member-filter"
              className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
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
            <label
              htmlFor="cc-memory-filter"
              className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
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

      {/* Band 2: Warm Correspondence Prompt Letters + Post-Call Diary */}
      <section className="band-ivory py-12">
        <div className="archive-container space-y-6">
          <ErrorAlert message={error} />

          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="flex items-baseline justify-between border-b border-warmborder pb-2.5">
                <h2 className="font-serif text-3xl font-semibold text-ink">
                  Conversation Prompts ({prompts.length})
                </h2>
                <span className="font-sans text-xs uppercase tracking-[0.16em] text-ink-muted">
                  From Saved Stories
                </span>
              </div>

              {loading ? (
                <div className="memoir-sheet space-y-3 p-6" role="status" aria-label="Loading call prompts">
                  <div className="skeleton-warm h-5 w-1/3 rounded-sm" />
                  <div className="skeleton-warm h-12 w-full rounded-sm" />
                </div>
              ) : memories.length === 0 ? (
                <div className="correspondence-paper space-y-4 p-9 text-center">
                  <p className="text-sm leading-relaxed text-ink-muted">
                    Save at least one family story first so Smritiya AI can craft real, personalized questions from your loved one&apos;s memories.
                  </p>
                  <Link to="/record" className="btn-primary">
                    Record a Family Memory
                  </Link>
                </div>
              ) : prompts.length === 0 ? (
                <div className="correspondence-paper p-9 text-center text-sm text-ink-muted">
                  No questions saved for this filter yet. Click{' '}
                  <strong>Generate Personalized Questions</strong> above to create prompts grounded in your saved stories.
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
              <form
                onSubmit={handleCreateCallLog}
                className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4"
              >
                <div className="border-b border-warmborder pb-2.5">
                  <h2 className="font-serif text-2xl font-semibold text-ink">
                    Log a Family Call
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    Jot down what touched your heart and set an optional gentle reminder for when to call again.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="cc-log-member"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Who did you call?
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
                  <label
                    htmlFor="cc-log-notes"
                    className="mb-1.5 block font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    Personal Notes After Call
                  </label>
                  <textarea
                    id="cc-log-notes"
                    rows={3}
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="What did they share? Anything to remember next week?"
                    className="input-field font-body"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cc-log-reminder"
                    className="mb-1.5 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    <Bell className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" /> Next Call Reminder (Optional)
                  </label>
                  <input
                    id="cc-log-reminder"
                    type="datetime-local"
                    value={logReminder}
                    onChange={(e) => setLogReminder(e.target.value)}
                    className="input-field"
                  />
                </div>

                <button type="submit" disabled={savingLog} className="btn-forest w-full">
                  {savingLog ? 'Saving...' : 'Save Call Reflection'}
                </button>
              </form>

              <div className="memoir-sheet space-y-3 p-6">
                <h3 className="border-b border-warmborder pb-2 font-serif text-xl font-semibold text-ink">
                  Recent Call Reflections ({logs.length})
                </h3>
                {logs.length === 0 ? (
                  <p className="font-sans text-xs text-ink-muted">No calls logged yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {logs.map((log) => (
                      <li
                        key={log.id}
                        className="rounded-sm border border-warmborder bg-ivory/65 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 font-sans font-semibold text-ink">
                          <span>{log.family_member_name}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="tabular-nums text-ink-muted">
                              {new Date(log.called_at).toLocaleDateString()}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteCallLog(log.id)
                                setLogs((prev) => prev.filter((item) => item.id !== log.id))
                              }}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-ink-muted hover:bg-burgundy-soft hover:text-burgundy-dark"
                              aria-label={`Delete call reflection for ${log.family_member_name}`}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        {log.notes && <p className="mt-1.5 font-body text-ink-muted">{log.notes}</p>}
                        {log.next_call_reminder_at && (
                          <p className="mt-1.5 inline-flex items-center gap-1 font-sans font-medium text-deepforest">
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
      </section>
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
      className={`correspondence-paper space-y-3 p-5 transition duration-200 sm:p-6 ${
        prompt.is_discussed ? 'bg-linen/55' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 font-sans text-xs text-ink-muted">
            {prompt.family_member_name && (
              <ArchiveLabel tone="brass">{prompt.family_member_name}</ArchiveLabel>
            )}
            {prompt.is_discussed && (
              <ArchiveLabel tone="olive">Discussed</ArchiveLabel>
            )}
            {prompt.memory_title && (
              <Link to={`/memories/${prompt.memory_id}`} className="break-words hover:text-ink hover:underline">
                From: {prompt.memory_title}
              </Link>
            )}
          </div>
          <h3
            className={`break-words font-serif text-2xl font-semibold leading-snug ${
              prompt.is_discussed ? 'text-ink-muted' : 'text-ink'
            }`}
          >
            {prompt.question_text}
          </h3>
          {prompt.source_context && (
            <p className="break-words font-hand text-lg text-walnut">
              Inspired by: {prompt.source_context}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-pressed={prompt.is_favorite}
            onClick={onToggleFavorite}
            className={`flex h-11 w-11 items-center justify-center rounded-sm border transition ${
              prompt.is_favorite
                ? 'border-brass-dark bg-brass-soft text-brass-dark'
                : 'border-inputborder bg-paper text-ink-muted hover:text-ink'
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
            className={`flex h-11 w-11 items-center justify-center rounded-sm border transition ${
              prompt.is_discussed
                ? 'border-olive-dark bg-olive-soft text-deepforest'
                : 'border-inputborder bg-paper text-ink-muted hover:text-deepforest'
            }`}
            title={prompt.is_discussed ? 'Discussed' : 'Mark as discussed'}
            aria-label="Mark question discussed"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            className="flex h-11 w-11 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted transition hover:border-burgundy hover:bg-burgundy-soft hover:text-burgundy-dark"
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
          className="inline-flex min-h-[44px] items-center font-sans text-xs font-semibold uppercase tracking-[0.12em] text-terracotta-dark hover:text-burgundy-dark hover:underline"
        >
          {expanded ? 'Hide notes & reminder' : 'Add post-call notes or reminder'}
        </button>

        {expanded && (
          <div className="mt-2 space-y-2.5 rounded-sm border border-warmborder bg-linen/60 p-4">
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-label="Post-call note for prompt"
              placeholder="Write what they said when you asked this..."
              className="input-field bg-paper font-body text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="datetime-local"
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                className="input-field min-w-0 max-w-full w-auto bg-paper py-1.5 text-xs"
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
