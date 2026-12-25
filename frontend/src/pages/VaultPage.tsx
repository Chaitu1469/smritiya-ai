import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Download, Mic, Search, Trash2 } from 'lucide-react'
import { deleteMemory, fetchMemories } from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { Memory } from '../types'
import { ErrorAlert } from '../components/StatusBanner'

export function VaultPage() {
  const [memories, setMemories] = useState<Memory[]>([])
  const [query, setQuery] = useState('')
  const [languageFilter, setLanguageFilter] = useState('all')
  const [topicFilter, setTopicFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadMemories = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchMemories({
        q: query.trim() || undefined,
        language: languageFilter,
        topic: topicFilter,
      })
      setMemories(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family memories.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMemories()
    }, 180)
    return () => window.clearTimeout(timer)
  }, [query, languageFilter, topicFilter])

  const availableTopics = useMemo(() => {
    const set = new Set<string>()
    memories.forEach((m) => m.topics.forEach((t) => set.add(t)))
    return Array.from(set).sort()
  }, [memories])

  const handleDelete = async (memory: Memory) => {
    if (!window.confirm(`Delete "${memory.title}" and its audio files permanently?`)) return
    try {
      await deleteMemory(memory.id)
      setMemories((prev) => prev.filter((item) => item.id !== memory.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete memory.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-espresso">Family Memory Vault</h1>
          <p className="mt-1 text-sm text-umber">
            Search across spoken stories, family members, languages, and preserved transcripts.
          </p>
        </div>
        <Link to="/record" className="btn-primary">
          <Mic className="h-4 w-4" />
          Add Memory
        </Link>
      </div>

      <div className="smritiya-surface grid gap-3 p-4 md:grid-cols-4">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-umber" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, person, story, or topic..."
            className="input-field pl-10"
          />
        </div>

        <select
          value={languageFilter}
          onChange={(e) => setLanguageFilter(e.target.value)}
          className="input-field"
          aria-label="Filter by language"
        >
          <option value="all">All Languages</option>
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>

        <select
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="input-field"
          aria-label="Filter by topic"
        >
          <option value="all">All Topics</option>
          {availableTopics.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>
      </div>

      <ErrorAlert message={error} onRetry={() => void loadMemories()} />

      {loading ? (
        <div className="smritiya-surface p-8 text-center text-sm text-umber">
          Searching your family vault...
        </div>
      ) : memories.length === 0 ? (
        <div className="smritiya-surface flex flex-col items-center gap-3 p-10 text-center">
          <BookOpen className="h-8 w-8 text-terracotta" />
          <h2 className="font-serif text-xl font-semibold text-espresso">No matching memories found</h2>
          <p className="max-w-md text-sm text-umber">
            {query || languageFilter !== 'all' || topicFilter !== 'all'
              ? 'Try clearing your search or language/topic filters.'
              : 'Record or upload your first family story to begin building your vault.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {memories.map((m) => (
            <article key={m.id} className="smritiya-card flex flex-col justify-between p-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-umber">
                    {getLanguageLabel(m.detected_language || m.spoken_language)}
                  </span>
                  <span className="text-xs text-umber">
                    {new Date(m.created_at).toLocaleDateString()} · {formatDuration(m.duration_seconds)}
                  </span>
                </div>

                <div>
                  <Link
                    to={`/memories/${m.id}`}
                    className="font-serif text-xl font-semibold text-espresso hover:text-terracotta-dark"
                  >
                    {m.title}
                  </Link>
                  {(m.family_member_name || m.relationship) && (
                    <p className="text-xs font-medium text-umber">
                      {[m.family_member_name, m.relationship].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                <p className="line-clamp-3 text-sm leading-relaxed text-umber">
                  {m.short_summary ||
                    m.edited_transcript ||
                    m.transcript ||
                    'Audio preserved; awaiting transcription.'}
                </p>

                {m.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.topics.slice(0, 4).map((topic) => (
                      <span
                        key={topic}
                        className="rounded-lg bg-forest-soft px-2 py-0.5 text-xs font-medium text-forest"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-sand/80 pt-3">
                <Link to={`/memories/${m.id}`} className="text-sm font-semibold text-terracotta-dark hover:underline">
                  Open Details &amp; Voice Bridge →
                </Link>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/memories/${m.id}/export?format=markdown`}
                    className="rounded-lg border border-sand bg-white p-1.5 text-umber hover:text-espresso"
                    title="Export Markdown"
                    aria-label={`Export ${m.title}`}
                  >
                    <Download className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m)}
                    className="rounded-lg border border-sand bg-white p-1.5 text-umber hover:border-terracotta hover:text-terracotta-dark"
                    title="Delete Memory"
                    aria-label={`Delete ${m.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
