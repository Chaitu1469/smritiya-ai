import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Clock, Download, LayoutGrid, List, Mic, Search, Trash2 } from 'lucide-react'
import { deleteMemory, fetchMemories } from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { Memory } from '../types'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { MemoryTimeline } from '../components/archive/MemoryTimeline'
import { PhotoFrame } from '../components/archive/PhotoFrame'
import { StoryQuote } from '../components/archive/StoryQuote'

export function VaultPage() {
  const [memories, setMemories] = useState<Memory[]>([])
  const [query, setQuery] = useState('')
  const [languageFilter, setLanguageFilter] = useState('all')
  const [topicFilter, setTopicFilter] = useState('all')
  const [viewMode, setViewMode] = useState<'gallery' | 'timeline'>('gallery')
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
    <div>
      {/* Band 1: Full-Bleed Midnight Walnut Exhibition Hall Header */}
      <section className="band-midnight archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <ArchiveLabel tone="dark">Curated Family Exhibition · Private Archive</ArchiveLabel>
            <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
              Family Memory Vault
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ivory/90 sm:text-base">
              Browse preserved voices, stories, and family chapters organized like pages inside a living heirloom collection.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/record" className="btn-brass">
                <Mic className="h-4 w-4" />
                Add Memory
              </Link>
              <span className="font-sans text-xs uppercase tracking-[0.18em] tabular-nums text-brass-soft/90">
                {memories.length} {memories.length === 1 ? 'Saved Folio' : 'Saved Folios'}
              </span>
            </div>
          </div>

          <div className="md:max-w-sm lg:col-span-4 lg:max-w-none">
            <PhotoFrame
              variant="dark"
              src="/assets/heirloom-gathering.jpg"
              alt="Three generations of a family gathered warmly for tea and stories"
              caption="Stories across generations"
              plateLabel="Exhibition Wall"
              aspectClassName="aspect-[4/3]"
            />
          </div>
        </div>
      </section>

      {/* Band 2: Soft Linen Curation & Filter Rail */}
      <section className="band-linen py-5">
        <div className="archive-container flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, person, story, or topic..."
              aria-label="Search family memories"
              className="input-field pl-10"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-center">
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="input-field lg:w-48"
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
              className="input-field lg:w-44"
              aria-label="Filter by topic"
            >
              <option value="all">All Topics</option>
              {availableTopics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>

            <div
              className="inline-flex shrink-0 overflow-hidden rounded-md border border-inputborder bg-paper sm:col-span-2 lg:col-span-1"
              role="group"
              aria-label="Vault display mode"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'gallery'}
                onClick={() => setViewMode('gallery')}
                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 px-3.5 font-sans text-xs font-medium transition ${
                  viewMode === 'gallery' ? 'bg-walnut text-warmwhite' : 'text-ink-muted hover:text-ink'
                }`}
                title="Exhibition grid"
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Gallery
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'timeline'}
                onClick={() => setViewMode('timeline')}
                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 border-l border-inputborder px-3.5 font-sans text-xs font-medium transition ${
                  viewMode === 'timeline' ? 'bg-walnut text-warmwhite' : 'text-ink-muted hover:text-ink'
                }`}
                title="Chronological timeline"
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                Timeline
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Antique Ivory Exhibition Collection */}
      <section className="band-ivory py-12">
        <div className="archive-container space-y-6">
          <ErrorAlert message={error} onRetry={() => void loadMemories()} />

          {loading ? (
            <div className="grid gap-6 md:grid-cols-2" role="status" aria-label="Loading vault">
              {[0, 1].map((idx) => (
                <div key={idx} className="memoir-sheet space-y-3 p-6">
                  <div className="skeleton-warm h-4 w-28 rounded-sm" />
                  <div className="skeleton-warm h-7 w-2/3 rounded-sm" />
                  <div className="skeleton-warm h-16 w-full rounded-sm" />
                </div>
              ))}
            </div>
          ) : memories.length === 0 ? (
            <div className="correspondence-paper grid items-center gap-8 p-8 sm:p-10 md:grid-cols-12">
              <div className="mx-auto w-full max-w-xs md:col-span-5">
                <PhotoFrame
                  src="/assets/heirloom-album.jpg"
                  alt="Empty vintage family memory ledger ready for stories"
                  caption="Archive awaiting its next entry"
                  aspectClassName="aspect-[4/3]"
                />
              </div>
              <div className="space-y-3 text-center md:col-span-7 md:text-left">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-brass/50 bg-linen text-terracotta-dark">
                  <BookOpen className="h-5 w-5" />
                </div>
                <h2 className="font-serif text-3xl font-semibold text-ink">
                  No matching memories found
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-ink-muted">
                  {query || languageFilter !== 'all' || topicFilter !== 'all'
                    ? 'Try clearing your search or language/topic filters.'
                    : 'Record or upload your first family story to begin building your vault.'}
                </p>
              </div>
            </div>
          ) : viewMode === 'timeline' ? (
            <div>
              <h2 className="sr-only">Chronological Memory Timeline</h2>
              <MemoryTimeline memories={memories} maxItems={memories.length} />
            </div>
          ) : (
            /* Asymmetric Curated Gallery Layout */
            <div className="grid gap-6 lg:grid-cols-12">
              {memories.map((m, idx) => {
                const isLead = idx === 0
                const colSpanClass =
                  memories.length === 1
                    ? 'lg:col-span-12'
                    : idx === 0
                      ? 'lg:col-span-7'
                      : idx === 1
                        ? 'lg:col-span-5'
                        : 'lg:col-span-6'
                const excerpt =
                  m.short_summary ||
                  m.edited_transcript ||
                  m.transcript ||
                  'Audio preserved in vault; open to transcribe or summarize.'

                return (
                  <article
                    key={m.id}
                    className={`flex flex-col justify-between overflow-hidden rounded-md border transition duration-300 ${
                      isLead
                        ? `border-brass/45 bg-deepforest text-warmwhite shadow-exhibition ${colSpanClass}`
                        : `memoir-sheet hover:border-brass-dark ${colSpanClass}`
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 border-b px-6 py-3 ${
                        isLead
                          ? 'border-brass/25 bg-midnight/45'
                          : 'border-warmborder bg-linen/65'
                      }`}
                    >
                      <ArchiveLabel tone={isLead ? 'dark' : 'paper'}>
                        {getLanguageLabel(m.detected_language || m.spoken_language)}
                      </ArchiveLabel>
                      <span
                        className={`inline-flex items-center gap-1.5 font-sans text-xs tabular-nums ${
                          isLead ? 'text-brass-soft' : 'text-ink-muted'
                        }`}
                      >
                        <Clock
                          className={`h-3.5 w-3.5 ${isLead ? 'text-brass-soft' : 'text-ink-muted'}`}
                          aria-hidden="true"
                        />
                        {new Date(m.created_at).toLocaleDateString()} ·{' '}
                        {formatDuration(m.duration_seconds)}
                      </span>
                    </div>

                    <div className="flex-1 space-y-4 p-6">
                      <div>
                        <h2 className="break-words">
                          <Link
                            to={`/memories/${m.id}`}
                            className={`font-serif font-semibold transition ${
                              isLead
                                ? 'text-3xl text-warmwhite hover:text-brass-soft sm:text-4xl'
                                : 'text-2xl text-ink hover:text-terracotta-dark'
                            }`}
                          >
                            {m.title}
                          </Link>
                        </h2>
                        {(m.family_member_name || m.relationship) && (
                          <p
                            className={`mt-1 font-hand text-lg ${
                              isLead ? 'text-brass-soft' : 'text-walnut'
                            }`}
                          >
                            {[m.family_member_name, m.relationship].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>

                      {isLead ? (
                        <StoryQuote dark quote={excerpt} />
                      ) : (
                        <p className="line-clamp-3 text-sm leading-relaxed text-ink-muted">
                          {excerpt}
                        </p>
                      )}

                      {m.topics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.topics.slice(0, 4).map((topic) => (
                            <ArchiveLabel key={topic} tone={isLead ? 'brass' : 'olive'}>
                              {topic}
                            </ArchiveLabel>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 border-t px-6 py-4 ${
                        isLead ? 'border-brass/25 bg-midnight/35' : 'border-warmborder/80'
                      }`}
                    >
                      <Link
                        to={`/memories/${m.id}`}
                        className={`inline-flex min-h-[44px] items-center font-sans text-xs font-semibold uppercase tracking-[0.14em] hover:underline ${
                          isLead ? 'text-brass-soft hover:text-warmwhite' : 'text-terracotta-dark'
                        }`}
                      >
                        Open Details &amp; Voice Bridge →
                      </Link>
                      <div className="flex items-center gap-2">
                        <a
                          href={`/api/memories/${m.id}/export?format=markdown`}
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-sm border transition ${
                            isLead
                              ? 'border-brass/40 bg-midnight/45 text-ivory hover:border-brass hover:text-warmwhite'
                              : 'border-inputborder bg-paper text-ink-muted hover:border-brass-dark hover:text-ink'
                          }`}
                          title="Export Markdown"
                          aria-label={`Export ${m.title}`}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleDelete(m)}
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-sm border transition ${
                            isLead
                              ? 'border-brass/40 bg-midnight/45 text-ivory hover:border-burgundy hover:bg-burgundy'
                              : 'border-inputborder bg-paper text-ink-muted hover:border-burgundy hover:bg-burgundy-soft hover:text-burgundy-dark'
                          }`}
                          title="Delete Memory"
                          aria-label={`Delete ${m.title}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
