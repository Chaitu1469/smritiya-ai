import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Clock, Download, Mic, Search, Trash2 } from 'lucide-react'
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
    <div className="space-y-7">
      {/* Curated Dark Walnut Exhibition Masthead */}
      <section className="exhibition-panel grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.2em] text-gold">
            ✦ Family Photo &amp; Story Exhibition ✦
          </p>
          <h1 className="font-serif text-3xl font-semibold text-paper sm:text-4xl">
            Family Memory Vault
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-antique/90">
            Browse preserved voices, family chapters, and spoken keepsakes organized like pages inside a living heirloom album.
          </p>
          <div className="pt-1">
            <Link to="/record" className="btn-primary">
              <Mic className="h-4 w-4" />
              Add Memory
            </Link>
          </div>
        </div>

        <div className="hidden lg:col-span-4 lg:block">
          <div className="archival-photo-frame group">
            <img
              src="/assets/heirloom-gathering.jpg"
              alt="Three generations of an Indian family laughing together over chai"
              className="archival-photo-img aspect-[16/10] rounded-[2px] group-hover:scale-[1.02]"
            />
            <p className="mt-1.5 text-center font-hand text-sm text-sepia">
              Every generation&apos;s voice preserved
            </p>
          </div>
        </div>
      </section>

      {/* Antique Cream Filter Ledge */}
      <div className="antique-folio grid gap-3 p-4 md:grid-cols-4">
        <div className="relative md:col-span-2">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-sepia" />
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
        <div className="grid gap-5 md:grid-cols-2" aria-label="Loading vault">
          {[0, 1].map((idx) => (
            <div key={idx} className="memoir-sheet space-y-3 p-6">
              <div className="skeleton-warm h-4 w-28 rounded" />
              <div className="skeleton-warm h-7 w-2/3 rounded" />
              <div className="skeleton-warm h-16 w-full rounded" />
            </div>
          ))}
        </div>
      ) : memories.length === 0 ? (
        <div className="correspondence-paper flex flex-col items-center gap-3 p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/50 bg-antique/65 text-copper-dark">
            <BookOpen className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-2xl font-semibold text-ink">No matching memories found</h2>
          <p className="max-w-md text-sm text-sepia">
            {query || languageFilter !== 'all' || topicFilter !== 'all'
              ? 'Try clearing your search or language/topic filters.'
              : 'Record or upload your first family story to begin building your vault.'}
          </p>
        </div>
      ) : (
        /* Editorial Asymmetric Album Layout (featured lead story + curated cards) */
        <div className="grid gap-5 lg:grid-cols-12">
          {memories.map((m, idx) => {
            const isLead = idx === 0
            return (
              <article
                key={m.id}
                className={`memoir-sheet flex flex-col justify-between overflow-hidden transition duration-300 hover:border-gold ${
                  isLead ? 'lg:col-span-7' : 'lg:col-span-5'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder/80 bg-antique/55 px-6 py-3">
                  <span className="font-sans text-xs font-medium text-espresso">
                    {getLanguageLabel(m.detected_language || m.spoken_language)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-sans text-xs tabular-nums text-sepia">
                    <Clock className="h-3.5 w-3.5 text-gold-dark" />
                    {new Date(m.created_at).toLocaleDateString()} · {formatDuration(m.duration_seconds)}
                  </span>
                </div>

                <div className="flex-1 space-y-3 p-6">
                  <div>
                    <Link
                      to={`/memories/${m.id}`}
                      className={`font-serif font-semibold text-ink hover:text-copper-dark ${
                        isLead ? 'text-2xl sm:text-3xl' : 'text-2xl'
                      }`}
                    >
                      {m.title}
                    </Link>
                    {(m.family_member_name || m.relationship) && (
                      <p className="mt-0.5 font-hand text-base text-espresso">
                        {[m.family_member_name, m.relationship].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <p className="line-clamp-3 text-sm leading-relaxed text-sepia">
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
                          className="rounded border border-olive/35 bg-olive-soft px-2.5 py-0.5 font-sans text-xs font-medium text-olive-dark"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-warmborder/80 px-6 py-3.5">
                  <Link
                    to={`/memories/${m.id}`}
                    className="font-sans text-sm font-medium text-copper-dark hover:text-burgundy hover:underline"
                  >
                    Open Details &amp; Voice Bridge →
                  </Link>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/api/memories/${m.id}/export?format=markdown`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-warmborder bg-paper text-sepia transition hover:border-gold hover:bg-antique/60 hover:text-ink"
                      title="Export Markdown"
                      aria-label={`Export ${m.title}`}
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDelete(m)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-warmborder bg-paper text-sepia transition hover:border-burgundy hover:bg-burgundy-soft hover:text-burgundy-dark"
                      title="Delete Memory"
                      aria-label={`Delete ${m.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
