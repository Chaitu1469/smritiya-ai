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
        fetchCompanions(true),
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
      setError(err instanceof Error ? err.message : 'Unable to load memory vault.')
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
      setError('Select an authentic image file and enter a title.')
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
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <ArchiveLabel tone="accent">Content Repository · Real Uploaded Records</ArchiveLabel>
            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              Memory Vault
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#9AA7BA]">
              Search, filter, inspect, and export preserved audio stories, transcripts, authentic user photographs, and personal voice journals.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link to="/record" className="btn-primary">
                <Mic className="h-4 w-4" />
                Record or Upload Audio
              </Link>
              <button
                type="button"
                onClick={() => setVaultSection('stories')}
                className={vaultSection === 'stories' ? 'btn-voice text-xs' : 'btn-outline text-xs'}
              >
                <FileAudio className="h-4 w-4" aria-hidden="true" />
                Stories ({memories.length})
              </button>
              <button
                type="button"
                onClick={() => setVaultSection('photos')}
                className={vaultSection === 'photos' ? 'btn-voice text-xs' : 'btn-outline text-xs'}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Photos ({assets.length})
              </button>
              <button
                type="button"
                onClick={() => setVaultSection('journal')}
                className={vaultSection === 'journal' ? 'btn-voice text-xs' : 'btn-outline text-xs'}
              >
                <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                Journals ({journals.length})
              </button>
            </div>
          </div>

          <div className="surface-elevated p-5 space-y-2.5 lg:col-span-4">
            <p className="font-mono-data text-[11px] uppercase tracking-[0.14em] text-[#46D9C6]">
              Vault Index Counts
            </p>
            <div className="grid grid-cols-3 gap-2 font-mono-data text-xs">
              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                <p className="text-[#64748B]">Audio</p>
                <p className="mt-0.5 text-lg font-semibold text-[#F4F6FC]">{memories.length}</p>
              </div>
              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                <p className="text-[#64748B]">Photos</p>
                <p className="mt-0.5 text-lg font-semibold text-[#8B7CFF]">{assets.length}</p>
              </div>
              <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-2.5">
                <p className="text-[#64748B]">Journals</p>
                <p className="mt-0.5 text-lg font-semibold text-[#4DD4A5]">{journals.length}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-[#243047] bg-[#0D1220] py-4">
        <div className="studio-container">
          <div role="search" className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748B]" aria-hidden="true" />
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
                className="input-field lg:w-44"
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
                className="input-field lg:w-40"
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
                className="inline-flex shrink-0 overflow-hidden rounded-lg border border-[#243047] bg-[#121A29]"
                role="group"
                aria-label="Vault display mode"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'gallery'}
                  onClick={() => setViewMode('gallery')}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-medium ${
                    viewMode === 'gallery' ? 'bg-[#8B7CFF] text-[#080B12] font-semibold' : 'text-[#9AA7BA] hover:text-[#F4F6FC]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  Grid
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'timeline'}
                  onClick={() => setViewMode('timeline')}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 border-l border-[#243047] px-3.5 text-xs font-medium ${
                    viewMode === 'timeline' ? 'bg-[#8B7CFF] text-[#080B12] font-semibold' : 'text-[#9AA7BA] hover:text-[#F4F6FC]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  Timeline
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-6">
        <ErrorAlert message={error} onRetry={() => void loadVaultData()} />

        {vaultSection === 'photos' ? (
          <div className="grid gap-8 lg:grid-cols-12">
            <form onSubmit={handleUploadPhotoAsset} className="surface-card space-y-4 p-6 lg:col-span-5">
              <h2 className="border-b border-[#243047] pb-3 font-display text-xl font-semibold text-[#F4F6FC]">
                Upload Authentic Photo
              </h2>
              <p className="text-xs text-[#9AA7BA]">
                Extracts genuine dimensions and EXIF capture timestamps (when available) without inventing names.
              </p>
              <div>
                <label htmlFor={photoTitleId} className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Photograph Title
                </label>
                <input id={photoTitleId} type="text" required value={photoTitle} onChange={(e) => setPhotoTitle(e.target.value)} placeholder="e.g., 1984 Verandah Portrait" className="input-field" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">Companion Link</label>
                  <select value={photoCompanion} onChange={(e) => setPhotoCompanion(e.target.value)} className="input-field text-xs">
                    <option value="">General Vault</option>
                    {companions.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">Event Label</label>
                  <input type="text" value={photoEvent} onChange={(e) => setPhotoEvent(e.target.value)} placeholder="e.g., Sankranti" className="input-field text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">People Confirmed</label>
                <input type="text" value={photoTags} onChange={(e) => setPhotoTags(e.target.value)} placeholder="Comma-separated names" className="input-field" />
              </div>
              <div>
                <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">Caption / Story</label>
                <textarea rows={2} value={photoCaption} onChange={(e) => setPhotoCaption(e.target.value)} placeholder="Describe this family photograph..." className="input-field" />
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#243047] bg-[#0D1220] p-3 text-xs text-[#9AA7BA]">
                <Upload className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                <span className="truncate">{photoFile ? photoFile.name : 'Choose JPG, PNG, or WEBP photograph...'}</span>
                <input type="file" accept="image/*" onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)} className="sr-only" />
              </label>
              <button type="submit" disabled={savingPhoto} className="btn-voice w-full">
                {savingPhoto ? 'Uploading Photo...' : 'Save Photograph & Metadata'}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-7">
              <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
                User Photographs ({assets.length})
              </h2>
              {assets.length === 0 ? (
                <div className="surface-card p-8 text-center text-sm text-[#9AA7BA]">
                  No user photographs uploaded yet. Stock placeholders are disabled; add genuine family photos on the left.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {assets.map((a) => (
                    <article key={a.id} className="surface-card overflow-hidden">
                      <img src={a.file_url} alt={a.title} className="h-48 w-full object-cover" />
                      <div className="space-y-2 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-lg font-semibold text-[#F4F6FC]">{a.title}</h3>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteMemoryAsset(a.id)
                              setAssets((prev) => prev.filter((x) => x.id !== a.id))
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:border-[#FF6B75]/60 hover:text-[#FF9BA2]"
                            aria-label={`Delete photograph ${a.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        {a.caption && <p className="text-xs text-[#9AA7BA]">{a.caption}</p>}
                        <div className="flex flex-wrap gap-1.5 font-mono-data text-[11px] text-[#46D9C6]">
                          {a.width && a.height && <span>{a.width}x{a.height}px</span>}
                          {a.camera_model && <span>· {a.camera_model}</span>}
                          {a.captured_at && <span>· EXIF {a.captured_at}</span>}
                        </div>
                        {a.person_tags.length > 0 && (
                          <p className="text-xs text-[#4DD4A5]">Tagged: {a.person_tags.join(', ')}</p>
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
            <form onSubmit={handleCreateJournal} className="surface-card space-y-4 p-6 lg:col-span-5">
              <h2 className="border-b border-[#243047] pb-3 font-display text-xl font-semibold text-[#F4F6FC]">
                Personal Voice Journal
              </h2>
              <div>
                <label htmlFor={journalTitleId} className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">
                  Reflection Title
                </label>
                <input id={journalTitleId} type="text" required value={jTitle} onChange={(e) => setJTitle(e.target.value)} placeholder="e.g., After calling Amma tonight" className="input-field" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">Related Companion</label>
                  <select value={jCompanion} onChange={(e) => setJCompanion(e.target.value)} className="input-field text-xs">
                    <option value="">Personal Archive</option>
                    {companions.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">Language</label>
                  <select value={jLanguage} onChange={(e) => setJLanguage(e.target.value)} className="input-field text-xs">
                    <option value="unknown">Auto Detect</option>
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>{l.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-mono-data text-xs text-[#9AA7BA]">Written Reflection</label>
                <textarea rows={3} value={jNotes} onChange={(e) => setJNotes(e.target.value)} placeholder="Write personal reflections or call feelings..." className="input-field" />
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#243047] bg-[#0D1220] p-3 text-xs text-[#9AA7BA]">
                <Upload className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
                <span className="truncate">{jFile ? jFile.name : 'Attach voice recording (optional)'}</span>
                <input type="file" accept="audio/*" onChange={(e) => setJFile(e.target.files?.[0] ?? null)} className="sr-only" />
              </label>
              <button type="submit" disabled={savingJournal} className="btn-primary w-full">
                {savingJournal ? 'Saving Reflection...' : 'Save to Voice Journal'}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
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
                <div className="surface-card p-8 text-center text-sm text-[#9AA7BA]">
                  No personal reflections recorded yet. Record or write personal call reflections on the left.
                </div>
              ) : (
                journals.map((j) => (
                  <article key={j.id} className="surface-card space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243047] pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <ArchiveLabel tone="accent">{new Date(j.created_at).toLocaleDateString()}</ArchiveLabel>
                        {j.companion_name && <ArchiveLabel tone="emerald">{j.companion_name}</ArchiveLabel>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteJournal(j.id)
                          setJournals((prev) => prev.filter((x) => x.id !== j.id))
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#243047] bg-[#0D1220] text-[#9AA7BA] hover:border-[#FF6B75]/60 hover:text-[#FF9BA2]"
                        aria-label={`Delete journal ${j.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">{j.title}</h3>
                    {j.reflection_notes && <p className="text-sm text-[#9AA7BA]">{j.reflection_notes}</p>}
                    {j.transcript && (
                      <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3 text-xs text-[#F4F6FC]">
                        <strong className="text-[#46D9C6]">Saaras Transcript:</strong> {j.transcript}
                      </div>
                    )}
                    {j.transcription_error && (
                      <p className="text-xs text-[#FF9BA2]">{j.transcription_error}</p>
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
                            <Sparkles className="h-3.5 w-3.5 text-[#8B7CFF]" aria-hidden="true" />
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
              <div key={idx} className="surface-card space-y-3 p-6">
                <div className="skeleton-dark h-4 w-28 rounded" />
                <div className="skeleton-dark h-7 w-2/3 rounded" />
                <div className="skeleton-dark h-16 w-full rounded" />
              </div>
            ))}
          </div>
        ) : memories.length === 0 ? (
          <div className="surface-card space-y-4 p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#46D9C6]/35 bg-[#46D9C6]/10 text-[#46D9C6]">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
              No matching memories found
            </h2>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-[#9AA7BA]">
              {query || languageFilter !== 'all' || topicFilter !== 'all'
                ? 'Try clearing your search or language/topic filters.'
                : 'Record or upload your first family story to build your private voice memory vault.'}
            </p>
            <Link to="/record" className="btn-primary">
              <Mic className="h-4 w-4" aria-hidden="true" />
              Record Audio Story
            </Link>
          </div>
        ) : viewMode === 'timeline' ? (
          <div>
            <h2 className="sr-only">Chronological Memory Timeline</h2>
            <MemoryTimeline memories={memories} maxItems={memories.length} />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {memories.map((m) => {
              const excerpt =
                m.short_summary ||
                m.edited_transcript ||
                m.transcript ||
                'Audio preserved in vault; open to transcribe or analyze.'

              return (
                <article key={m.id} className="surface-card flex flex-col justify-between overflow-hidden transition hover:border-[#8B7CFF]/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243047] bg-[#0D1220] px-5 py-3">
                    <ArchiveLabel tone="muted">
                      {getLanguageLabel(m.detected_language || m.spoken_language)}
                    </ArchiveLabel>
                    <span className="inline-flex items-center gap-1.5 font-mono-data text-xs text-[#9AA7BA]">
                      <Clock className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                      {new Date(m.created_at).toLocaleDateString()} · {formatDuration(m.duration_seconds)}
                    </span>
                  </div>

                  <div className="flex-1 space-y-3 p-5">
                    <div>
                      <h2 className="break-words">
                        <Link
                          to={`/memories/${m.id}`}
                          className="font-display text-xl font-semibold text-[#F4F6FC] transition hover:text-[#A5F3E5]"
                        >
                          {m.title}
                        </Link>
                      </h2>
                      {(m.family_member_name || m.relationship) && (
                        <p className="mt-1 text-xs font-medium text-[#46D9C6]">
                          {[m.family_member_name, m.relationship].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <p className="line-clamp-3 text-sm leading-relaxed text-[#9AA7BA]">{excerpt}</p>

                    {m.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {m.topics.slice(0, 4).map((topic) => (
                          <ArchiveLabel key={topic} tone="accent">
                            {topic}
                          </ArchiveLabel>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#243047] px-5 py-3.5">
                    <Link
                      to={`/memories/${m.id}`}
                      className="font-mono-data text-xs uppercase tracking-[0.12em] text-[#8B7CFF] hover:text-[#A5F3E5]"
                    >
                      Open Analysis &amp; Bridge →
                    </Link>
                    <div className="flex items-center gap-2">
                      <a
                        href={`/api/memories/${m.id}/export?format=markdown`}
                        className="btn-outline px-2.5 py-1.5 text-xs"
                        title="Export Markdown"
                        aria-label={`Export ${m.title}`}
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDelete(m)}
                        className="btn-danger px-2.5 py-1.5 text-xs"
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
    </div>
  )
}
