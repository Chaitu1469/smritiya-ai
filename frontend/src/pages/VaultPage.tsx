import { useEffect, useId, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Camera,
  Clock,
  Download,
  FileAudio,
  HeartHandshake,
  List,
  Mic,
  Pencil,
  Star,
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
  updateJournal,
  updateMemory,
  uploadMemoryAsset,
} from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import type { Companion, Memory, MemoryAsset, UserJournal } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { MemoryTimeline } from '../components/archive/MemoryTimeline'

export function VaultPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQ = searchParams.get('q') || ''

  const [vaultSection, setVaultSection] = useState<'stories' | 'photos' | 'journal'>('stories')
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [assets, setAssets] = useState<MemoryAsset[]>([])
  const [journals, setJournals] = useState<UserJournal[]>([])

  const [query, setQuery] = useState(initialQ)
  const [languageFilter, setLanguageFilter] = useState('all')
  const [topicFilter, setTopicFilter] = useState('all')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [viewMode, setViewMode] = useState<'index' | 'timeline'>('index')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'memory'; item: Memory }
    | { kind: 'asset'; item: MemoryAsset }
    | { kind: 'journal'; item: UserJournal }
    | null
  >(null)
  const [deleting, setDeleting] = useState(false)

  const photoTitleId = useId()
  const [photoTitle, setPhotoTitle] = useState('')
  const [photoCaption, setPhotoCaption] = useState('')
  const [photoCompanion, setPhotoCompanion] = useState('')
  const [photoTags, setPhotoTags] = useState('')
  const [photoEvent, setPhotoEvent] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [savingPhoto, setSavingPhoto] = useState(false)

  const journalTitleId = useId()
  const [jTitle, setJTitle] = useState('')
  const [jCompanion, setJCompanion] = useState('')
  const [jLanguage, setJLanguage] = useState('unknown')
  const [jNotes, setJNotes] = useState('')
  const [jFile, setJFile] = useState<File | null>(null)
  const [jDateFilter, setJDateFilter] = useState('')
  const [savingJournal, setSavingJournal] = useState(false)
  const [transcribingJournalId, setTranscribingJournalId] = useState('')
  const [editingJournalId, setEditingJournalId] = useState('')
  const [editJournalTitle, setEditJournalTitle] = useState('')
  const [editJournalNotes, setEditJournalNotes] = useState('')

  useEffect(() => {
    const paramQ = searchParams.get('q') || ''
    if (paramQ !== query) setQuery(paramQ)
  }, [searchParams])

  const loadVaultData = async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    try {
      const [comps, mems, asList, jList] = await Promise.all([
        fetchCompanions(true, signal),
        fetchMemories(
          {
            q: query.trim() || undefined,
            language: languageFilter,
            topic: topicFilter,
            favorite: favoriteOnly || undefined,
          },
          signal,
        ),
        fetchMemoryAssets({ q: query.trim() || undefined }, signal),
        fetchJournals(
          {
            q: query.trim() || undefined,
            date_prefix: jDateFilter.trim() || undefined,
          },
          signal,
        ),
      ])
      if (signal?.aborted) return
      setCompanions(comps)
      setMemories(mems)
      setAssets(asList)
      setJournals(jList)
    } catch (err) {
      if (signal?.aborted) return
      setError(err instanceof Error ? err.message : 'Unable to load archive.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadVaultData(controller.signal)
    }, 180)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [query, languageFilter, topicFilter, favoriteOnly, jDateFilter])

  const handleUploadPhotoAsset = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!photoFile || !photoTitle.trim()) {
      setError('Select an image file and enter a photograph title.')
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

  const handleToggleMemoryFavorite = async (mem: Memory) => {
    setError('')
    try {
      const updated = await updateMemory(mem.id, { is_favorite: !mem.is_favorite })
      setMemories((prev) => {
        const next = prev.map((item) => (item.id === mem.id ? updated : item))
        return favoriteOnly ? next.filter((item) => item.is_favorite) : next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update favorite status.')
    }
  }

  const handleSaveJournalEdit = async (e: React.FormEvent, journalId: string) => {
    e.preventDefault()
    setError('')
    try {
      const updated = await updateJournal(journalId, {
        title: editJournalTitle.trim(),
        reflection_notes: editJournalNotes.trim(),
      })
      setJournals((prev) => prev.map((item) => (item.id === journalId ? updated : item)))
      setEditingJournalId('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update journal reflection.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    try {
      if (deleteTarget.kind === 'memory') {
        await deleteMemory(deleteTarget.item.id)
        setMemories((prev) => prev.filter((item) => item.id !== deleteTarget.item.id))
      } else if (deleteTarget.kind === 'asset') {
        await deleteMemoryAsset(deleteTarget.item.id)
        setAssets((prev) => prev.filter((item) => item.id !== deleteTarget.item.id))
      } else {
        await deleteJournal(deleteTarget.item.id)
        setJournals((prev) => prev.filter((item) => item.id !== deleteTarget.item.id))
      }
      setDeleteTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove item.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="pb-20">
      <section className="band-sage border-b border-[#E4E5DC] pb-10 pt-10 sm:pt-12">
        <div className="archive-wide">
          <PageHeader
            eyebrow="Stories & keepsakes"
            title="Memories"
            description="Browse saved voice stories, family photographs, scanned letters, and private reflections."
            actions={
              <div className="flex flex-wrap gap-2.5 sm:flex-nowrap">
                <Link to="/documents" className="btn-secondary whitespace-nowrap">
                  Scan a letter
                </Link>
                <Link to="/record" className="btn-primary whitespace-nowrap">
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Add a memory
                </Link>
              </div>
            }
          />
        </div>
      </section>

      <div className="archive-wide mt-8 space-y-8">

        {/* Editorial Section Switch & Search */}
        <div className="space-y-4 border-b border-[#E4E5DC] pb-5">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Archive collection type">
            <button
              type="button"
              role="tab"
              aria-selected={vaultSection === 'stories'}
              onClick={() => setVaultSection('stories')}
              className={vaultSection === 'stories' ? 'btn-primary whitespace-nowrap text-xs' : 'btn-secondary whitespace-nowrap text-xs'}
            >
              <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
              Recordings &amp; stories ({memories.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vaultSection === 'photos'}
              onClick={() => setVaultSection('photos')}
              className={vaultSection === 'photos' ? 'btn-primary whitespace-nowrap text-xs' : 'btn-secondary whitespace-nowrap text-xs'}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Photographs ({assets.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vaultSection === 'journal'}
              onClick={() => setVaultSection('journal')}
              className={vaultSection === 'journal' ? 'btn-primary whitespace-nowrap text-xs' : 'btn-secondary whitespace-nowrap text-xs'}
            >
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              Personal journals ({journals.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3" role="search">
            <SearchField
              value={query}
              onChange={(val) => {
                setQuery(val)
                if (val.trim()) {
                  setSearchParams({ q: val })
                } else if (searchParams.has('q')) {
                  setSearchParams({})
                }
              }}
              placeholder="Search memories..."
              ariaLabel="Search archived memories"
              className="w-full sm:w-72"
            />
            {vaultSection === 'stories' && (
              <>
                <select
                  value={languageFilter}
                  onChange={(e) => setLanguageFilter(e.target.value)}
                  aria-label="Filter by language"
                  className="input-field w-auto py-2 text-xs"
                >
                  <option value="all">All languages</option>
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
                {availableTopics.length > 0 && (
                  <select
                    value={topicFilter}
                    onChange={(e) => setTopicFilter(e.target.value)}
                    aria-label="Filter by topic"
                    className="input-field w-auto py-2 text-xs"
                  >
                    <option value="all">All topics</option>
                    {availableTopics.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
                <label className="inline-flex items-center gap-1.5 font-sans text-xs text-[#747B70]">
                  <input
                    type="checkbox"
                    checked={favoriteOnly}
                    onChange={(e) => setFavoriteOnly(e.target.checked)}
                  />
                  Favorites
                </label>
              </>
            )}
          </div>
        </div>

        <ErrorAlert message={error} />

        {/* Stories & Audio Collection */}
        {vaultSection === 'stories' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-sans text-xs text-[#747B70]">
                {memories.length} audio stories preserved
              </p>
              <div className="inline-flex rounded-lg border border-[#E4E5DC] bg-[#FFFFFF] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('index')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-sans text-xs ${
                    viewMode === 'index'
                      ? 'bg-[#EEF0E8] font-medium text-[#28332B]'
                      : 'text-[#747B70] hover:text-[#28332B]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  Index list
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('timeline')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-sans text-xs ${
                    viewMode === 'timeline'
                      ? 'bg-[#EEF0E8] font-medium text-[#28332B]'
                      : 'text-[#747B70] hover:text-[#28332B]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Chronology
                </button>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3" role="status" aria-label="Loading stories">
                <div className="skeleton-stone h-24" />
                <div className="skeleton-stone h-24" />
              </div>
            ) : memories.length === 0 ? (
              <EmptyState
                title="No recordings in the archive yet"
                description="Record a family story directly or upload an audio clip to preserve both the original recording and its transcript."
                action={
                  <Link to="/record" className="btn-primary">
                    Record a story
                  </Link>
                }
              />
            ) : viewMode === 'timeline' ? (
              <MemoryTimeline memories={memories} />
            ) : (
              <div className="paper-sheet divide-y divide-[#E4E5DC]">
                {memories.map((mem) => (
                  <article key={mem.id} className="space-y-4 p-6 sm:p-7">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                            <Link to={`/memories/${mem.id}`} className="hover:text-[#304A39]">
                              {mem.title}
                            </Link>
                          </h2>
                          <ArchiveLabel
                            tone={mem.transcription_status === 'completed' ? 'forest' : 'olive'}
                          >
                            {mem.transcription_status === 'completed' ? 'Transcribed' : 'Audio saved'}
                          </ArchiveLabel>
                        </div>
                        <p className="font-sans text-xs text-[#747B70]">
                          {[
                            mem.family_member_name,
                            mem.relationship,
                            getLanguageLabel(mem.detected_language || mem.spoken_language),
                            mem.duration_seconds != null ? formatDuration(mem.duration_seconds) : '',
                            new Date(mem.created_at).toLocaleDateString(),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-pressed={mem.is_favorite}
                          onClick={() => void handleToggleMemoryFavorite(mem)}
                          aria-label={mem.is_favorite ? `Remove ${mem.title} from favorites` : `Mark ${mem.title} as favorite`}
                          className={`rounded-lg p-1.5 ${
                            mem.is_favorite
                              ? 'text-[#755F3A]'
                              : 'text-[#747B70] hover:text-[#28332B]'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${mem.is_favorite ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                        <Link to={`/memories/${mem.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                          Read memory
                        </Link>
                        <Link to={`/voice-bridge/${mem.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                          Translate
                        </Link>
                        <a
                          href={`/api/memories/${mem.id}/export?format=markdown`}
                          className="btn-quiet px-2.5 py-1.5 text-xs"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Export
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'memory', item: mem })}
                          aria-label={`Delete ${mem.title}`}
                          className="rounded-lg p-1.5 text-[#747B70] hover:text-[#8E3F35]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {(mem.short_summary || mem.edited_transcript || mem.transcript) && (
                      <p className="max-w-3xl font-sans text-sm leading-relaxed text-[#747B70]">
                        {mem.short_summary || (mem.edited_transcript || mem.transcript).slice(0, 260)}
                      </p>
                    )}

                    <AudioWaveformPlayer
                      src={mem.original_audio_url}
                      title="Original preserved recording"
                      providerLabel={mem.original_filename}
                    />
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Photographs */}
        {vaultSection === 'photos' && (
          <div className="grid gap-8 lg:grid-cols-12">
            <form onSubmit={(e) => void handleUploadPhotoAsset(e)} className="paper-sheet space-y-4 p-6 lg:col-span-4">
              <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-xl font-normal text-[#28332B]">
                Add family photograph
              </h2>
              <div>
                <label htmlFor={photoTitleId} className="field-label">
                  Title *
                </label>
                <input
                  id={photoTitleId}
                  type="text"
                  value={photoTitle}
                  onChange={(e) => setPhotoTitle(e.target.value)}
                  placeholder="e.g., Summer at the courtyard"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="photo-comp" className="field-label">
                  Related person
                </label>
                <select
                  id="photo-comp"
                  value={photoCompanion}
                  onChange={(e) => setPhotoCompanion(e.target.value)}
                  className="input-field"
                >
                  <option value="">General archive</option>
                  {companions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={photoTags}
                onChange={(e) => setPhotoTags(e.target.value)}
                placeholder="People shown (comma separated)"
                aria-label="People shown"
                className="input-field"
              />
              <input
                type="text"
                value={photoEvent}
                onChange={(e) => setPhotoEvent(e.target.value)}
                placeholder="Occasion or year"
                aria-label="Occasion"
                className="input-field"
              />
              <textarea
                rows={3}
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Write what happened in this photograph..."
                aria-label="Caption"
                className="input-field"
              />
              <label className="btn-secondary w-full cursor-pointer text-xs">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {photoFile ? photoFile.name : 'Choose photograph'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
              <button type="submit" disabled={savingPhoto} className="btn-primary w-full">
                {savingPhoto ? 'Saving...' : 'Preserve photograph'}
              </button>
            </form>

            <div className="lg:col-span-8">
              {assets.length === 0 ? (
                <EmptyState
                  title="No family photographs uploaded yet"
                  description="Only real family photographs you add appear here."
                />
              ) : (
                <div className="grid gap-6 sm:grid-cols-2">
                  {assets.map((asset) => (
                    <article key={asset.id} className="paper-sheet overflow-hidden">
                      <img
                        src={asset.file_url}
                        alt={asset.title}
                        className="aspect-[4/3] w-full border-b border-[#E4E5DC] object-cover"
                      />
                      <div className="space-y-2 p-5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-editorial text-xl text-[#28332B]">{asset.title}</h3>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'asset', item: asset })}
                            aria-label={`Delete ${asset.title}`}
                            className="rounded p-1 text-[#747B70] hover:text-[#8E3F35]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        {asset.caption && (
                          <p className="font-sans text-xs leading-relaxed text-[#747B70]">{asset.caption}</p>
                        )}
                        <p className="font-sans text-[11px] text-[#747B70]">
                          {[asset.event_label, ...asset.person_tags].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Personal Journals */}
        {vaultSection === 'journal' && (
          <div className="grid gap-8 lg:grid-cols-12">
            <form onSubmit={(e) => void handleCreateJournal(e)} className="paper-sheet space-y-4 p-6 lg:col-span-4">
              <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-xl font-normal text-[#28332B]">
                Write or record a reflection
              </h2>
              <div>
                <label htmlFor={journalTitleId} className="field-label">
                  Reflection title *
                </label>
                <input
                  id={journalTitleId}
                  type="text"
                  value={jTitle}
                  onChange={(e) => setJTitle(e.target.value)}
                  placeholder="e.g., After Sunday phone call"
                  className="input-field"
                />
              </div>
              <select
                value={jCompanion}
                onChange={(e) => setJCompanion(e.target.value)}
                aria-label="Person"
                className="input-field"
              >
                <option value="">General journal</option>
                {companions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={jLanguage}
                onChange={(e) => setJLanguage(e.target.value)}
                aria-label="Spoken language"
                className="input-field"
              >
                <option value="unknown">Auto-detect language</option>
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <textarea
                rows={4}
                value={jNotes}
                onChange={(e) => setJNotes(e.target.value)}
                placeholder="Write private thoughts or impressions..."
                aria-label="Journal text"
                className="input-field"
              />
              <label className="btn-secondary w-full cursor-pointer text-xs">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {jFile ? jFile.name : 'Attach voice note (optional)'}
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.ogg"
                  onChange={(e) => setJFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
              <button type="submit" disabled={savingJournal} className="btn-primary w-full">
                {savingJournal ? 'Saving...' : 'Save reflection'}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-8">
              <div className="flex items-center justify-between">
                <p className="font-sans text-xs text-[#747B70]">{journals.length} saved entries</p>
                <input
                  type="month"
                  value={jDateFilter}
                  onChange={(e) => setJDateFilter(e.target.value)}
                  aria-label="Filter journals by month"
                  className="input-field w-auto py-1.5 text-xs"
                />
              </div>

              {journals.length === 0 ? (
                <EmptyState
                  title="No personal reflections saved yet"
                  description="Capture voice or written notes after family conversations to remember subtle details."
                />
              ) : (
                <div className="paper-sheet divide-y divide-[#E4E5DC]">
                  {journals.map((j) => (
                    <article key={j.id} className="space-y-3 p-6">
                      {editingJournalId === j.id ? (
                        <form onSubmit={(e) => void handleSaveJournalEdit(e, j.id)} className="space-y-3">
                          <input
                            type="text"
                            value={editJournalTitle}
                            onChange={(e) => setEditJournalTitle(e.target.value)}
                            aria-label="Edit journal title"
                            className="input-field"
                            required
                          />
                          <textarea
                            rows={3}
                            value={editJournalNotes}
                            onChange={(e) => setEditJournalNotes(e.target.value)}
                            aria-label="Edit reflection notes"
                            className="input-field"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingJournalId('')}
                              className="btn-quiet text-xs"
                            >
                              Cancel
                            </button>
                            <button type="submit" className="btn-primary text-xs">
                              Save reflection
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-editorial text-xl text-[#28332B]">{j.title}</h3>
                              <p className="font-sans text-xs text-[#747B70]">
                                {[j.companion_name, new Date(j.created_at).toLocaleDateString()]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingJournalId(j.id)
                                  setEditJournalTitle(j.title)
                                  setEditJournalNotes(j.reflection_notes)
                                }}
                                aria-label={`Edit ${j.title}`}
                                className="rounded p-1 text-[#747B70] hover:text-[#28332B]"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'journal', item: j })}
                                aria-label={`Delete ${j.title}`}
                                className="rounded p-1 text-[#747B70] hover:text-[#8E3F35]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          {j.reflection_notes && (
                            <p className="font-sans text-sm leading-relaxed text-[#28332B]">{j.reflection_notes}</p>
                          )}
                          {j.transcript && (
                            <p className="stone-panel p-3 font-sans text-xs text-[#28332B]">
                              Transcript: {j.transcript}
                            </p>
                          )}
                          {j.audio_url && (
                            <div className="space-y-2">
                              <AudioWaveformPlayer
                                src={j.audio_url}
                                title="Journal audio note"
                                providerLabel={j.audio_filename}
                              />
                              {j.transcription_status !== 'completed' && (
                                <button
                                  type="button"
                                  disabled={transcribingJournalId === j.id}
                                  onClick={async () => {
                                    setTranscribingJournalId(j.id)
                                    setError('')
                                    try {
                                      const updated = await transcribeJournal(j.id)
                                      setJournals((prev) =>
                                        prev.map((item) => (item.id === j.id ? updated : item)),
                                      )
                                    } catch (err) {
                                      setError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not transcribe journal voice note.',
                                      )
                                    } finally {
                                      setTranscribingJournalId('')
                                    }
                                  }}
                                  className="btn-secondary px-3 py-1.5 text-xs"
                                >
                                  {transcribingJournalId === j.id
                                    ? 'Transcribing...'
                                    : 'Transcribe with Saaras'}
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Remove "${deleteTarget.item.title}"` : 'Confirm removal'}
        description="This permanently removes the record and any attached audio or photograph files from your archive."
        confirmLabel="Remove"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
