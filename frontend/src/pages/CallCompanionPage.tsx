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

  // Post-call reflection log form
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
      <section className="rounded-3xl border border-sand bg-gradient-to-br from-forest-soft/75 via-ivory to-cream p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-forest">
              <PhoneCall className="h-3.5 w-3.5" />
              Call Companion
            </span>
            <h1 className="font-serif text-3xl font-semibold text-espresso sm:text-4xl">
              Your Next Family Call
            </h1>
            <p className="text-sm text-umber">
              Turn saved memories into warm, thoughtful questions so your next conversation goes deeper than &ldquo;Did you eat?&rdquo;
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || memories.length === 0}
            className="btn-secondary"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {generating ? 'Crafting Questions...' : 'Generate Personalized Questions'}
          </button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-umber">
              Filter by Family Member
            </label>
            <select
              value={selectedMember}
              onChange={(e) => setSelectedMember(e.target.value)}
              className="input-field bg-white"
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
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-umber">
              Focus on Saved Memory
            </label>
            <select
              value={selectedMemoryId}
              onChange={(e) => setSelectedMemoryId(e.target.value)}
              className="input-field bg-white"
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

      <ErrorAlert message={error} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="font-serif text-2xl font-semibold text-espresso">
            Conversation Prompts ({prompts.length})
          </h2>

          {loading ? (
            <div className="smritiya-surface p-6 text-sm text-umber">Loading call prompts...</div>
          ) : memories.length === 0 ? (
            <div className="smritiya-surface space-y-3 p-8 text-center">
              <p className="text-sm text-umber">
                Save at least one family story first so Smritiya AI can craft real, personalized questions from your loved one&apos;s memories.
              </p>
              <Link to="/record" className="btn-primary">
                Record a Family Memory
              </Link>
            </div>
          ) : prompts.length === 0 ? (
            <div className="smritiya-surface p-8 text-center text-sm text-umber">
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

        {/* Post-Call Journal & Reminder Panel */}
        <aside className="space-y-5">
          <form onSubmit={handleCreateCallLog} className="smritiya-card space-y-4 p-5">
            <h2 className="font-serif text-xl font-semibold text-espresso">
              Log a Family Call
            </h2>
            <p className="text-xs text-umber">
              Capture moments from your call and set an optional gentle reminder for when to call next.
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-umber">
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
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-umber">
                Personal Notes After Call
              </label>
              <textarea
                rows={3}
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="What did they share? Anything to remember next week?"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-umber">
                <Bell className="h-3.5 w-3.5" /> Next Call Reminder (Optional)
              </label>
              <input
                type="datetime-local"
                value={logReminder}
                onChange={(e) => setLogReminder(e.target.value)}
                className="input-field"
              />
            </div>

            <button type="submit" disabled={savingLog} className="btn-primary w-full">
              {savingLog ? 'Saving...' : 'Save Call Reflection'}
            </button>
          </form>

          <div className="smritiya-surface space-y-3 p-5">
            <h3 className="font-serif text-lg font-semibold text-espresso">
              Recent Call Reflections ({logs.length})
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-umber">No calls logged yet.</p>
            ) : (
              <ul className="space-y-3">
                {logs.map((log) => (
                  <li key={log.id} className="rounded-xl border border-sand bg-white p-3 text-xs">
                    <div className="flex items-center justify-between gap-2 font-semibold text-espresso">
                      <span>{log.family_member_name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-umber">
                          {new Date(log.called_at).toLocaleDateString()}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCallLog(log.id)
                            setLogs((prev) => prev.filter((item) => item.id !== log.id))
                          }}
                          className="rounded p-1 text-umber hover:bg-cream hover:text-terracotta-dark"
                          aria-label={`Delete call reflection for ${log.family_member_name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {log.notes && <p className="mt-1.5 text-umber">{log.notes}</p>}
                    {log.next_call_reminder_at && (
                      <p className="mt-1.5 inline-flex items-center gap-1 font-medium text-forest">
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
      className={`smritiya-card space-y-3 p-5 transition ${
        prompt.is_discussed ? 'opacity-80 bg-cream/60' : ''
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-umber">
            {prompt.family_member_name && (
              <span className="rounded-full bg-cream px-2.5 py-0.5 font-semibold text-espresso">
                {prompt.family_member_name}
              </span>
            )}
            {prompt.memory_title && (
              <Link to={`/memories/${prompt.memory_id}`} className="hover:underline">
                From: {prompt.memory_title}
              </Link>
            )}
          </div>
          <h3 className={`font-serif text-lg font-semibold ${prompt.is_discussed ? 'line-through text-umber' : 'text-espresso'}`}>
            {prompt.question_text}
          </h3>
          {prompt.source_context && (
            <p className="text-xs text-umber">Inspired by: {prompt.source_context}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`rounded-lg border p-2 transition ${
              prompt.is_favorite
                ? 'border-amberwarm/40 bg-cream text-amberwarm'
                : 'border-sand bg-white text-umber hover:text-espresso'
            }`}
            title={prompt.is_favorite ? 'Remove favorite' : 'Save favorite'}
            aria-label="Toggle favorite question"
          >
            <Star className={`h-4 w-4 ${prompt.is_favorite ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleDiscussed}
            className={`rounded-lg border p-2 transition ${
              prompt.is_discussed
                ? 'border-forest/40 bg-forest-soft text-forest'
                : 'border-sand bg-white text-umber hover:text-forest'
            }`}
            title={prompt.is_discussed ? 'Discussed' : 'Mark as discussed'}
            aria-label="Mark question discussed"
          >
            <CheckCircle2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg border border-sand bg-white p-2 text-umber hover:text-terracotta-dark"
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
          className="text-xs font-semibold text-terracotta-dark hover:underline"
        >
          {expanded ? 'Hide notes & reminder' : 'Add post-call notes or reminder'}
        </button>

        {expanded && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-sand bg-ivory p-3.5">
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write what they said when you asked this..."
              className="input-field bg-white text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="datetime-local"
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
                className="input-field w-auto bg-white py-1.5 text-xs"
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
