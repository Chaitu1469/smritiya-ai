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
    <div className="space-y-8">
      {/* Intimate Muted Burgundy Correspondence Header */}
      <section className="correspondence-panel p-6 sm:p-8">
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-walnut/75 px-3 py-1 font-sans text-xs font-medium text-gold">
              <PhoneCall className="h-3.5 w-3.5" />
              Call Companion
            </span>

            <div className="space-y-2">
              <h1 className="font-serif text-3xl font-semibold text-paper sm:text-4xl">
                Your Next Family Call
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-antique/90">
                Turn saved memories into warm, thoughtful conversation starters—like personal notes tucked inside a letter before you call home.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-antique/85">
                  Filter by Family Member
                </label>
                <select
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
                <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-antique/85">
                  Focus on Saved Memory
                </label>
                <select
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

            <div className="pt-1">
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generating || memories.length === 0}
                className="btn-primary"
              >
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {generating ? 'Crafting Questions...' : 'Generate Personalized Questions'}
              </button>
            </div>
          </div>

          <div className="hidden lg:col-span-4 lg:block">
            <div className="archival-photo-frame group">
              <img
                src="/assets/heirloom-grandfather.jpg"
                alt="Grandfather sharing warm conversation with granddaughter"
                className="archival-photo-img aspect-[4/3] rounded-[2px] group-hover:scale-[1.02]"
              />
              <p className="mt-1.5 text-center font-hand text-base text-espresso">
                Ask about the moments they treasure most
              </p>
            </div>
          </div>
        </div>
      </section>

      <ErrorAlert message={error} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Conversation Prompts ({prompts.length})
          </h2>

          {loading ? (
            <div className="memoir-sheet space-y-3 p-6">
              <div className="skeleton-warm h-5 w-1/3 rounded" />
              <div className="skeleton-warm h-12 w-full rounded" />
            </div>
          ) : memories.length === 0 ? (
            <div className="correspondence-paper space-y-3 p-8 text-center">
              <p className="text-sm text-sepia">
                Save at least one family story first so Smritiya AI can craft real, personalized questions from your loved one&apos;s memories.
              </p>
              <Link to="/record" className="btn-primary">
                Record a Family Memory
              </Link>
            </div>
          ) : prompts.length === 0 ? (
            <div className="correspondence-paper p-8 text-center text-sm text-sepia">
              No questions saved for this filter yet. Click <strong>Generate Personalized Questions</strong> above to create prompts grounded in your saved stories.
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

        {/* Antique Cream Post-Call Diary Sidebar */}
        <aside className="space-y-5">
          <form onSubmit={handleCreateCallLog} className="antique-folio space-y-4 p-5 sm:p-6">
            <h2 className="border-b border-warmborder pb-2 font-serif text-2xl font-semibold text-ink">
              Log a Family Call
            </h2>
            <p className="text-xs leading-relaxed text-sepia">
              Jot down moments from your call and set an optional gentle reminder for when to call next.
            </p>

            <div>
              <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
                Who did you call?
              </label>
              <input
                type="text"
                value={logMemberName}
                onChange={(e) => setLogMemberName(e.target.value)}
                placeholder="e.g., Thatha, Amma"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
                Personal Notes After Call
              </label>
              <textarea
                rows={3}
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="What did they share? Anything to remember next week?"
                className="input-field font-body"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-wide text-sepia">
                <Bell className="h-3.5 w-3.5 text-copper" /> Next Call Reminder (Optional)
              </label>
              <input
                type="datetime-local"
                value={logReminder}
                onChange={(e) => setLogReminder(e.target.value)}
                className="input-field"
              />
            </div>

            <button type="submit" disabled={savingLog} className="btn-walnut w-full">
              {savingLog ? 'Saving...' : 'Save Call Reflection'}
            </button>
          </form>

          <div className="memoir-sheet space-y-3 p-5 sm:p-6">
            <h3 className="border-b border-warmborder/80 pb-2 font-serif text-xl font-semibold text-ink">
              Recent Call Reflections ({logs.length})
            </h3>
            {logs.length === 0 ? (
              <p className="font-sans text-xs text-sepia">No calls logged yet.</p>
            ) : (
              <ul className="space-y-3">
                {logs.map((log) => (
                  <li key={log.id} className="rounded-lg border border-warmborder bg-parchment/55 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2 font-sans font-semibold text-ink">
                      <span>{log.family_member_name}</span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-sepia">
                          {new Date(log.called_at).toLocaleDateString()}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCallLog(log.id)
                            setLogs((prev) => prev.filter((item) => item.id !== log.id))
                          }}
                          className="rounded p-1 text-sepia hover:bg-burgundy-soft hover:text-burgundy-dark"
                          aria-label={`Delete call reflection for ${log.family_member_name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {log.notes && <p className="mt-1.5 font-body text-sepia">{log.notes}</p>}
                    {log.next_call_reminder_at && (
                      <p className="mt-1.5 inline-flex items-center gap-1 font-sans font-medium text-olive-dark">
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
        prompt.is_discussed ? 'opacity-80' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 font-sans text-xs text-sepia">
            {prompt.family_member_name && (
              <span className="rounded-full border border-warmborder bg-antique/70 px-2.5 py-0.5 font-semibold text-espresso">
                {prompt.family_member_name}
              </span>
            )}
            {prompt.memory_title && (
              <Link to={`/memories/${prompt.memory_id}`} className="hover:underline">
                From: {prompt.memory_title}
              </Link>
            )}
          </div>
          <h3
            className={`font-serif text-xl font-semibold leading-snug ${
              prompt.is_discussed ? 'line-through text-sepia' : 'text-ink'
            }`}
          >
            {prompt.question_text}
          </h3>
          {prompt.source_context && (
            <p className="font-hand text-base text-sepia">
              Inspired by: {prompt.source_context}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              prompt.is_favorite
                ? 'border-gold/60 bg-gold-soft text-gold-dark'
                : 'border-warmborder bg-paper text-sepia hover:text-ink'
            }`}
            title={prompt.is_favorite ? 'Remove favorite' : 'Save favorite'}
            aria-label="Toggle favorite question"
          >
            <Star className={`h-4 w-4 ${prompt.is_favorite ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleDiscussed}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              prompt.is_discussed
                ? 'border-olive/50 bg-olive-soft text-olive-dark'
                : 'border-warmborder bg-paper text-sepia hover:text-olive-dark'
            }`}
            title={prompt.is_discussed ? 'Discussed' : 'Mark as discussed'}
            aria-label="Mark question discussed"
          >
            <CheckCircle2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-warmborder bg-paper text-sepia transition hover:border-burgundy hover:bg-burgundy-soft hover:text-burgundy-dark"
            aria-label="Delete prompt"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="font-sans text-xs font-semibold text-copper-dark hover:text-burgundy hover:underline"
        >
          {expanded ? 'Hide notes & reminder' : 'Add post-call notes or reminder'}
        </button>

        {expanded && (
          <div className="mt-3 space-y-2.5 rounded-lg border border-warmborder bg-antique/45 p-3.5">
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write what they said when you asked this..."
              className="input-field bg-paper font-body text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="datetime-local"
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                className="input-field w-auto bg-paper py-1.5 text-xs"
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
