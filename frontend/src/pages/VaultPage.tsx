import { useEffect, useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BookOpen,
  Camera,
  Clock,
  Download,
  FileAudio,
  HeartHandshake,
  LayoutGrid,
  List,
  Mic,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  createJournal,
  deleteJournal,
  deleteMemory,
  deleteMemoryAsset,
  fetchCompanions,
  fetchJournals,
  fetchMemories,
  fetchMemoryAssets,
  transcribeJournal,
  uploadMemoryAsset,
} from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { Companion, Memory, MemoryAsset, UserJournal } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { MemoryTimeline } from '../components/archive/MemoryTimeline'
import { PhotoFrame } from '../components/archive/PhotoFrame'
import { StoryQuote } from '../components/archive/StoryQuote'

export function VaultPage() {
  const [vaultSection, setVaultSection] = useState<'stories' | 'photos' | 'journal'>('stories')
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [assets, setAssets] = useState<MemoryAsset[]>([])
  const [journals, setJournals] = useState<UserJournal[]>([])

  const [query, setQuery] = useState('')
  const [languageFilter, setLanguageFilter] = useState('all')
  const [topicFilter, setTopicFilter] = useState('all')
  const [viewMode, setViewMode] = useState<'gallery' | 'timeline'>('gallery')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Photo-to-Memory upload fields
  const photoTitleId = useId()
  const [photoTitle, setPhotoTitle] = useState('')
  const [photoCaption, setPhotoCaption] = useState('')
  const [photoCompanion, setPhotoCompanion] = useState('')
  const [photoTags, setPhotoTags] = useState('')
  const [photoEvent, setPhotoEvent] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [savingPhoto, setSavingPhoto] = useState(false)

  // Emotional Voice Journal fields
  const journalTitleId = useId()
  const [jTitle, setJTitle] = useState('')
  const [jCompanion, setJCompanion] = useState('')
  const [jLanguage, setJLanguage] = useState('unknown')
  const [jNotes, setJNotes] = useState('')
  const [jFile, setJFile] = useState<File | null>(null)
  const [jDateFilter, setJDateFilter] = useState('')
  const [savingJournal, setSavingJournal] = useState(false)

  const loadVaultData = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, mems, asList, jList] = await Promise.all([
        fetchCompanions(),
        fetchMemories({
          q: query.trim() || undefined,
          language: languageFilter,
          topic: topicFilter,
        }),
        fetchMemoryAssets({ q: query.trim() || undefined }),
        fetchJournals({
          q: query.trim() || undefined,
          date_prefix: jDateFilter.trim() || undefined,
        }),
      ])
      setCompanions(comps)
      setMemories(mems)
      setAssets(asList)
      setJournals(jList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family vault.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadVaultData()
    }, 180)
    return () => window.clearTimeout(timer)
  }, [query, languageFilter, topicFilter, jDateFilter])

  const handleUploadPhotoAsset = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!photoFile || !photoTitle.trim()) {
      setError('Select a photograph and enter a descriptive title.')
      return
    }
    setSavingPhoto(true)
    try {
      const fd = new FormData()
      fd.append('file', photoFile)
      fd.append('title', photoTitle.trim())
      fd.append('caption', photoCaption.trim())
      fd.append('companion_id', photoCompanion)
      fd.append('person_tags', photoTags.trim())
      fd.append('event_label', photoEvent.trim())
      const created = await uploadMemoryAsset(fd)
      setAssets((prev) => [created, ...prev])
      setPhotoTitle('')
      setPhotoCaption('')
      setPhotoTags('')
      setPhotoEvent('')
      setPhotoFile(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive photograph.')
    } finally {
      setSavingPhoto(false)
    }
  }

  const handleCreateJournal = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!jTitle.trim() || (!jFile && !jNotes.trim())) {
      setError('Enter a reflection title and attach an audio note or reflection text.')
      return
    }
    setSavingJournal(true)
    try {
      const fd = new FormData()
      fd.append('title', jTitle.trim())
      fd.append('companion_id', jCompanion)
      fd.append('spoken_language', jLanguage)
      fd.append('reflection_notes', jNotes.trim())
      if (jFile) fd.append('audio_file', jFile)
      const created = await createJournal(fd)
      setJournals((prev) => [created, ...prev])
      setJTitle('')
      setJNotes('')
      setJFile(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save voice journal.')
    } finally {
      setSavingJournal(false)
    }
  }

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
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link to="/record" className="btn-brass">
                <Mic className="h-4 w-4" />
                Add Audio Story
              </Link>
              <button
                type="button"
                onClick={() => setVaultSection('stories')}
                className={vaultSection === 'stories' ? 'btn-outline-light border-brass text-brass-soft' : 'btn-outline-light'}
              >
                <FileAudio className="h-4 w-4" aria-hidden="true" />
                Stories ({memories.length})
              </button>
              <button
                type="button"
                onClick={() => setVaultSection('photos')}
                className={vaultSection === 'photos' ? 'btn-outline-light border-brass text-brass-soft' : 'btn-outline-light'}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Photographs ({assets.length})
              </button>
              <button
                type="button"
                onClick={() => setVaultSection('journal')}
                className={vaultSection === 'journal' ? 'btn-outline-light border-brass text-brass-soft' : 'btn-outline-light'}
              >
                <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                Voice Journal ({journals.length})
              </button>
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
          <ErrorAlert message={error} onRetry={() => void loadVaultData()} />

          {vaultSection === 'photos' ? (
            <div className="grid gap-8 lg:grid-cols-12">
              <form onSubmit={handleUploadPhotoAsset} className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4 lg:col-span-5">
                <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
                  Photo-to-Memory Upload
                </h2>
                <p className="font-sans text-xs text-ink-muted">
                  Extracts genuine image dimensions and EXIF capture metadata (when present) without inventing names or relationships.
                </p>
                <div>
                  <label htmlFor={photoTitleId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Photograph Title
                  </label>
                  <input id={photoTitleId} type="text" required value={photoTitle} onChange={(e) => setPhotoTitle(e.target.value)} placeholder="e.g., 1984 Verandah Family Portrait" className="input-field" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      Companion Link
                    </label>
                    <select value={photoCompanion} onChange={(e) => setPhotoCompanion(e.target.value)} className="input-field text-xs">
                      <option value="">General Family Archive</option>
                      {companions.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      Event Label
                    </label>
                    <input type="text" value={photoEvent} onChange={(e) => setPhotoEvent(e.target.value)} placeholder="e.g., Sankranti" className="input-field text-xs" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    People Confirmed in Photo
                  </label>
                  <input type="text" value={photoTags} onChange={(e) => setPhotoTags(e.target.value)} placeholder="Comma-separated names" className="input-field" />
                </div>
                <div>
                  <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Event Description / Story
                  </label>
                  <textarea rows={2} value={photoCaption} onChange={(e) => setPhotoCaption(e.target.value)} placeholder="What moment does this photograph capture?" className="input-field" />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-sm border-2 border-dashed border-inputborder bg-paper p-3 text-xs">
                  <Upload className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                  <span className="truncate">{photoFile ? photoFile.name : 'Choose JPG, PNG, or WEBP photograph...'}</span>
                  <input type="file" accept="image/*" onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)} className="sr-only" />
                </label>
                <button type="submit" disabled={savingPhoto} className="btn-forest w-full">
                  {savingPhoto ? 'Archiving Photo...' : 'Save Photograph & Metadata'}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-7">
                <h2 className="font-serif text-3xl font-semibold text-ink">
                  Archived Photographs ({assets.length})
                </h2>
                {assets.length === 0 ? (
                  <div className="correspondence-paper p-8 text-center text-sm text-ink-muted">
                    No photographs uploaded yet. Add an authentic family picture on the left with confirmed person tags.
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {assets.map((a) => (
                      <article key={a.id} className="memoir-sheet overflow-hidden">
                        <img src={a.file_url} alt={a.title} className="h-48 w-full object-cover" />
                        <div className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-xl font-semibold text-ink">{a.title}</h3>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteMemoryAsset(a.id)
                                setAssets((prev) => prev.filter((x) => x.id !== a.id))
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-inputborder text-ink-muted hover:border-burgundy"
                              aria-label={`Delete photograph ${a.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          {a.caption && <p className="text-xs text-ink-muted">{a.caption}</p>}
                          <div className="flex flex-wrap gap-1.5 font-sans text-[11px] text-walnut">
                            {a.width && a.height && <span>{a.width}×{a.height}px</span>}
                            {a.camera_model && <span>· {a.camera_model}</span>}
                            {a.captured_at && <span>· EXIF {a.captured_at}</span>}
                          </div>
                          {a.person_tags.length > 0 && (
                            <p className="font-sans text-xs text-deepforest">Tagged: {a.person_tags.join(', ')}</p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : vaultSection === 'journal' ? (
            <div className="grid gap-8 lg:grid-cols-12">
              <form onSubmit={handleCreateJournal} className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4 lg:col-span-5">
                <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
                  Personal Voice Reflection Journal
                </h2>
                <div>
                  <label htmlFor={journalTitleId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Reflection Title
                  </label>
                  <input id={journalTitleId} type="text" required value={jTitle} onChange={(e) => setJTitle(e.target.value)} placeholder="e.g., After calling Amma tonight" className="input-field" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Related Companion</label>
                    <select value={jCompanion} onChange={(e) => setJCompanion(e.target.value)} className="input-field text-xs">
                      <option value="">Personal Archive</option>
                      {companions.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Language</label>
                    <select value={jLanguage} onChange={(e) => setJLanguage(e.target.value)} className="input-field text-xs">
                      <option value="unknown">Auto Detect</option>
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Written Reflection
                  </label>
                  <textarea rows={3} value={jNotes} onChange={(e) => setJNotes(e.target.value)} placeholder="What stood out in your heart today..." className="input-field" />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-sm border-2 border-dashed border-inputborder bg-paper p-3 text-xs">
                  <Upload className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                  <span className="truncate">{jFile ? jFile.name : 'Attach personal voice recording (optional)'}</span>
                  <input type="file" accept="audio/*" onChange={(e) => setJFile(e.target.files?.[0] ?? null)} className="sr-only" />
                </label>
                <button type="submit" disabled={savingJournal} className="btn-primary w-full">
                  {savingJournal ? 'Saving Reflection...' : 'Save to Voice Journal'}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-3xl font-semibold text-ink">
                    Saved Reflections ({journals.length})
                  </h2>
                  <input
                    type="month"
                    value={jDateFilter}
                    onChange={(e) => setJDateFilter(e.target.value)}
                    aria-label="Filter voice journals by month"
                    className="input-field w-auto py-1.5 text-xs"
                  />
                </div>
                {journals.length === 0 ? (
                  <div className="correspondence-paper p-8 text-center text-sm text-ink-muted">
                    No personal reflections recorded yet. Record or write how you felt connecting with a family member.
                  </div>
                ) : (
                  journals.map((j) => (
                    <article key={j.id} className="memoir-sheet p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ArchiveLabel tone="brass">{new Date(j.created_at).toLocaleDateString()}</ArchiveLabel>
                          {j.companion_name && <ArchiveLabel tone="olive">{j.companion_name}</ArchiveLabel>}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteJournal(j.id)
                            setJournals((prev) => prev.filter((x) => x.id !== j.id))
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-inputborder text-ink-muted hover:border-burgundy"
                          aria-label={`Delete journal ${j.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <h3 className="font-serif text-2xl font-semibold text-ink">{j.title}</h3>
                      {j.reflection_notes && <p className="text-sm text-ink-muted">{j.reflection_notes}</p>}
                      {j.transcript && (
                        <div className="rounded-sm border border-warmborder bg-ivory/75 p-3 text-xs">
                          <strong>Saaras Transcript:</strong> {j.transcript}
                        </div>
                      )}
                      {j.transcription_error && (
                        <p className="font-sans text-xs text-burgundy-dark">{j.transcription_error}</p>
                      )}
                      {j.audio_url && (
                        <div className="space-y-2">
                          <AudioWaveformPlayer src={j.audio_url} title={j.audio_filename} isAiGenerated={false} />
                          {j.transcription_status !== 'completed' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const upd = await transcribeJournal(j.id)
                                  setJournals((prev) => prev.map((x) => (x.id === j.id ? upd : x)))
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Transcription unavailable.')
                                }
                              }}
                              className="btn-outline px-3 py-1.5 text-xs"
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              Transcribe with Saaras
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          ) : loading ? (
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
