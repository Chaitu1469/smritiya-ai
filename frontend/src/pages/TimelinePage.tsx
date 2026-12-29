import { useEffect, useId, useState } from 'react'
import { Edit3, Plus, Trash2 } from 'lucide-react'
import {
  createFamilyEvent,
  deleteFamilyEvent,
  fetchCompanions,
  fetchFamilyEvents,
  updateFamilyEvent,
} from '../lib/api'
import type { Companion, FamilyEvent } from '../types'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

const EVENT_TYPES = [
  { value: 'birthday', label: 'Birthday' },
  { value: 'education', label: 'Education' },
  { value: 'marriage', label: 'Marriage' },
  { value: 'career', label: 'Career' },
  { value: 'festival', label: 'Festival' },
  { value: 'travel', label: 'Travel' },
  { value: 'celebration', label: 'Family celebration' },
  { value: 'milestone', label: 'Life milestone' },
]

export function TimelinePage() {
  const titleId = useId()
  const typeId = useId()
  const dateId = useId()
  const approxId = useId()
  const companionInputId = useId()
  const locId = useId()
  const descId = useId()
  const partId = useId()
  const srcId = useId()

  const [companions, setCompanions] = useState<Companion[]>([])
  const [events, setEvents] = useState<FamilyEvent[]>([])
  const [filterCompanion, setFilterCompanion] = useState('all')
  const [filterType, setFilterType] = useState('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [companionId, setCompanionId] = useState('')
  const [title, setTitle] = useState('')
  const [eventType, setEventType] = useState('marriage')
  const [eventDate, setEventDate] = useState('')
  const [approximateDate, setApproximateDate] = useState('')
  const [location, setLocation] = useState('')
  const [participantsText, setParticipantsText] = useState('')
  const [sourceReference, setSourceReference] = useState('')
  const [description, setDescription] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editDesc, setEditDesc] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<FamilyEvent | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadTimeline = async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    try {
      const [comps, evs] = await Promise.all([
        fetchCompanions(true, signal),
        fetchFamilyEvents(
          {
            companion_id: filterCompanion,
            event_type: filterType,
            q: query.trim() || undefined,
          },
          signal,
        ),
      ])
      if (signal?.aborted) return
      setCompanions(comps)
      setEvents(evs)
      if (!companionId && comps.length > 0) setCompanionId(comps[0].id)
    } catch (err) {
      if (signal?.aborted) return
      setError(err instanceof Error ? err.message : 'Unable to load family timeline.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadTimeline(controller.signal)
    }, 180)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [filterCompanion, filterType, query])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim()) {
      setError('Enter an event title to add it to the timeline.')
      return
    }
    setSaving(true)
    try {
      const created = await createFamilyEvent({
        companion_id: companionId || null,
        title: title.trim(),
        event_type: eventType,
        event_date: eventDate.trim(),
        approximate_date: approximateDate.trim(),
        location: location.trim(),
        description: description.trim(),
        participants: participantsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        source_reference: sourceReference.trim(),
      })
      setEvents((prev) => [...prev, created])
      setTitle('')
      setEventDate('')
      setApproximateDate('')
      setLocation('')
      setParticipantsText('')
      setSourceReference('')
      setDescription('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save timeline event.')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveEdit = async (ev: FamilyEvent) => {
    try {
      const updated = await updateFamilyEvent(ev.id, {
        event_date: editDate.trim(),
        description: editDesc.trim(),
      })
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)))
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update timeline event.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteFamilyEvent(deleteTarget.id)
      setEvents((prev) => prev.filter((item) => item.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete event.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-8">
        <PageHeader
          eyebrow="Chronology"
          title="Family timeline"
          description="Chronological family milestones anchored by real dates, places, participants, and source references."
        />

        <div className="grid gap-3 border-b border-[#E4E5DC] pb-5 md:grid-cols-12" role="search">
          <div className="md:col-span-5">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search milestones, places, or people..."
              ariaLabel="Search timeline events"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={filterCompanion}
              onChange={(e) => setFilterCompanion(e.target.value)}
              aria-label="Filter timeline by family person"
              className="input-field"
            >
              <option value="all">All family members</option>
              {companions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              aria-label="Filter timeline by category"
              className="input-field"
            >
              <option value="all">All categories</option>
              {EVENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ErrorAlert message={error} />

        <div className="grid gap-10 lg:grid-cols-12">
          <form onSubmit={(e) => void handleCreate(e)} className="paper-sheet space-y-4 p-6 lg:col-span-4">
            <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-2xl font-normal text-[#28332B]">
              Record milestone
            </h2>

            <div>
              <label htmlFor={companionInputId} className="field-label">
                Family member
              </label>
              <select
                id={companionInputId}
                value={companionId}
                onChange={(e) => setCompanionId(e.target.value)}
                className="input-field"
              >
                <option value="">General family event</option>
                {companions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={titleId} className="field-label">
                Milestone title *
              </label>
              <input
                id={titleId}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Moving to Vijayawada"
                className="input-field"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={typeId} className="field-label">
                  Category
                </label>
                <select
                  id={typeId}
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="input-field"
                >
                  {EVENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={dateId} className="field-label">
                  Exact date
                </label>
                <input
                  id={dateId}
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={approxId} className="field-label">
                  Approximate date
                </label>
                <input
                  id={approxId}
                  type="text"
                  value={approximateDate}
                  onChange={(e) => setApproximateDate(e.target.value)}
                  placeholder="e.g., Monsoon 1978"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor={locId} className="field-label">
                  Place
                </label>
                <input
                  id={locId}
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City or village"
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label htmlFor={partId} className="field-label">
                People present
              </label>
              <input
                id={partId}
                type="text"
                value={participantsText}
                onChange={(e) => setParticipantsText(e.target.value)}
                placeholder="Names separated by commas"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor={srcId} className="field-label">
                Source reference
              </label>
              <input
                id={srcId}
                type="text"
                value={sourceReference}
                onChange={(e) => setSourceReference(e.target.value)}
                placeholder="e.g., Family album inscription"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor={descId} className="field-label">
                Notes
              </label>
              <textarea
                id={descId}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="input-field"
              />
            </div>

            <button type="submit" disabled={saving} className="btn-primary w-full">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Add to timeline'}
            </button>
          </form>

          <div className="lg:col-span-8">
            {loading ? (
              <div className="space-y-4" role="status" aria-label="Loading timeline">
                <div className="skeleton-stone h-28" />
                <div className="skeleton-stone h-28" />
              </div>
            ) : events.length === 0 ? (
              <EmptyState
                title="No timeline milestones recorded yet"
                description="Add verified birthdays, anniversaries, homes, and family turning points on the left."
              />
            ) : (
              <ol className="relative space-y-6 border-l border-[#E4E5DC] pl-6">
                {events.map((ev) => (
                  <li key={ev.id} className="relative">
                    <span
                      className="absolute -left-[29px] top-6 h-2.5 w-2.5 rounded-full border border-[#FFFFFF] bg-[#304A39]"
                      aria-hidden="true"
                    />
                    <article className="paper-sheet space-y-3 p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <ArchiveLabel tone="olive">
                              {ev.event_date || ev.approximate_date || 'Undated'}
                            </ArchiveLabel>
                            <ArchiveLabel tone="stone">{ev.event_type}</ArchiveLabel>
                            {ev.companion_name && (
                              <span className="font-sans text-xs text-[#747B70]">{ev.companion_name}</span>
                            )}
                          </div>
                          <h3 className="font-editorial text-2xl font-normal text-[#28332B]">{ev.title}</h3>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(editingId === ev.id ? null : ev.id)
                              setEditDate(ev.event_date)
                              setEditDesc(ev.description)
                            }}
                            aria-label={`Edit ${ev.title}`}
                            className="rounded p-1.5 text-[#747B70] hover:text-[#28332B]"
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ev)}
                            aria-label={`Delete ${ev.title}`}
                            className="rounded p-1.5 text-[#747B70] hover:text-[#8E3F35]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {editingId === ev.id ? (
                        <div className="stone-panel space-y-3 p-4">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="input-field"
                          />
                          <textarea
                            rows={2}
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            className="input-field"
                          />
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditingId(null)} className="btn-secondary text-xs">
                              Cancel
                            </button>
                            <button type="button" onClick={() => void handleSaveEdit(ev)} className="btn-primary text-xs">
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {ev.description && (
                            <p className="font-sans text-sm leading-relaxed text-[#28332B]">{ev.description}</p>
                          )}
                          {(ev.location || ev.participants.length > 0 || ev.source_reference) && (
                            <p className="font-sans text-xs text-[#747B70]">
                              {[
                                ev.location,
                                ev.participants.length > 0 ? ev.participants.join(', ') : '',
                                ev.source_reference ? `Source: ${ev.source_reference}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </>
                      )}
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Remove "${deleteTarget.title}"` : 'Remove milestone'}
        description="Remove this event from the family timeline permanently?"
        confirmLabel="Remove"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
