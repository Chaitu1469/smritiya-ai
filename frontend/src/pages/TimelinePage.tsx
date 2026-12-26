import { useEffect, useId, useState } from 'react'
import { CalendarClock, Edit3, MapPin, Plus, Search, Trash2, Users } from 'lucide-react'
import {
  createFamilyEvent,
  deleteFamilyEvent,
  fetchCompanions,
  fetchFamilyEvents,
  updateFamilyEvent,
} from '../lib/api'
import type { Companion, FamilyEvent } from '../types'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

const EVENT_TYPES = [
  { value: 'birthday', label: 'Birthday' },
  { value: 'education', label: 'Education' },
  { value: 'marriage', label: 'Marriage' },
  { value: 'career', label: 'Career' },
  { value: 'festival', label: 'Festival' },
  { value: 'travel', label: 'Travel' },
  { value: 'celebration', label: 'Family Celebration' },
  { value: 'milestone', label: 'Important Life Event' },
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

  const loadTimeline = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, evs] = await Promise.all([
        fetchCompanions(),
        fetchFamilyEvents({
          companion_id: filterCompanion,
          event_type: filterType,
          q: query.trim() || undefined,
        }),
      ])
      setCompanions(comps)
      setEvents(evs)
      if (!companionId && comps.length > 0) setCompanionId(comps[0].id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family timeline.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadTimeline()
  }, [filterCompanion, filterType, query])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim()) {
      setError('Enter an event title to record it on the family timeline.')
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
        participants: participantsText.split(',').map((s) => s.trim()).filter(Boolean),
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

  const handleDelete = async (ev: FamilyEvent) => {
    if (!window.confirm(`Remove "${ev.title}" from the Family Timeline?`)) return
    await deleteFamilyEvent(ev.id)
    setEvents((prev) => prev.filter((item) => item.id !== ev.id))
  }

  return (
    <div>
      <section className="band-forest archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 space-y-3">
          <ArchiveLabel tone="dark">Module IX-A · Chronological Heritage Archive</ArchiveLabel>
          <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
            Family Memory Timeline
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-ivory/90 sm:text-base">
            Preserve chronological milestones across birthdays, education, marriage, careers, festivals, and family travels—with editable dates, participants, and source references.
          </p>
        </div>
      </section>

      <section className="band-linen py-5">
        <div className="archive-container">
          <div role="search">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search timeline events"
                  placeholder="Search milestones, cities, or people..."
                  className="input-field pl-10"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  value={filterCompanion}
                  onChange={(e) => setFilterCompanion(e.target.value)}
                  aria-label="Filter timeline by companion"
                  className="input-field"
                >
                  <option value="all">All Family Members</option>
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
                  aria-label="Filter timeline by event category"
                  className="input-field"
                >
                  <option value="all">All Event Types</option>
                  {EVENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band-ivory py-12">
        <div className="archive-container grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleCreate} className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4 lg:col-span-5 sm:p-7">
            <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
              Add Family Milestone
            </h2>

            <div>
              <label htmlFor={titleId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Event Title
              </label>
              <input id={titleId} type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., First Day as Stationmaster in Warangal" className="input-field" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={typeId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Event Category
                </label>
                <select id={typeId} value={eventType} onChange={(e) => setEventType(e.target.value)} className="input-field">
                  {EVENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={companionInputId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Family Member
                </label>
                <select id={companionInputId} value={companionId} onChange={(e) => setCompanionId(e.target.value)} className="input-field">
                  <option value="">General Family Archive</option>
                  {companions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={dateId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Exact Date (Optional)
                </label>
                <input id={dateId} type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="input-field" />
              </div>
              <div>
                <label htmlFor={approxId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Or Approximate Year
                </label>
                <input id={approxId} type="text" value={approximateDate} onChange={(e) => setApproximateDate(e.target.value)} placeholder="e.g., Summer 1971" className="input-field" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={locId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Place / Town
                </label>
                <input id={locId} type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g., Rajahmundry" className="input-field" />
              </div>
              <div>
                <label htmlFor={partId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  People Present
                </label>
                <input id={partId} type="text" value={participantsText} onChange={(e) => setParticipantsText(e.target.value)} placeholder="Comma-separated names" className="input-field" />
              </div>
            </div>

            <div>
              <label htmlFor={srcId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Source Record / Letter Reference
              </label>
              <input id={srcId} type="text" value={sourceReference} onChange={(e) => setSourceReference(e.target.value)} placeholder="e.g., Back of 1971 wedding photograph" className="input-field" />
            </div>

            <div>
              <label htmlFor={descId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Story &amp; Context
              </label>
              <textarea id={descId} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what happened cleanly..." className="input-field" />
            </div>

            <ErrorAlert message={error} />

            <button type="submit" disabled={saving} className="btn-forest w-full">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Adding Milestone...' : 'Add Event to Timeline'}
            </button>
          </form>

          <div className="space-y-5 lg:col-span-7">
            <h2 className="font-serif text-3xl font-semibold text-ink">
              Chronological Events ({events.length})
            </h2>

            {loading ? (
              <div className="memoir-sheet p-6" role="status">
                <div className="skeleton-warm h-6 w-1/3 rounded-sm" />
              </div>
            ) : events.length === 0 ? (
              <div className="correspondence-paper p-9 text-center text-sm text-ink-muted">
                <CalendarClock className="mx-auto mb-2 h-6 w-6 text-brass-dark" aria-hidden="true" />
                No family timeline events recorded yet. Add your first verified milestone on the left.
              </div>
            ) : (
              <ol className="relative space-y-4 border-l border-brass pl-6">
                {events.map((ev) => (
                  <li key={ev.id} className="relative">
                    <span className="absolute -left-[31px] top-5 h-3 w-3 rounded-full border-2 border-paper bg-deepforest" aria-hidden="true" />
                    <article className="memoir-sheet p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-warmborder pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ArchiveLabel tone="brass">
                            {ev.event_date || ev.approximate_date || 'Date Unspecified'}
                          </ArchiveLabel>
                          <ArchiveLabel tone="olive">{ev.event_type}</ArchiveLabel>
                          {ev.companion_name && <ArchiveLabel tone="paper">{ev.companion_name}</ArchiveLabel>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(ev.id)
                              setEditDate(ev.event_date)
                              setEditDesc(ev.description)
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted hover:border-brass-dark"
                            aria-label={`Edit ${ev.title}`}
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(ev)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-inputborder bg-paper text-ink-muted hover:border-burgundy hover:text-burgundy-dark"
                            aria-label={`Delete ${ev.title}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-serif text-2xl font-semibold text-ink">{ev.title}</h3>

                      {editingId === ev.id ? (
                        <div className="space-y-2 rounded-sm border border-warmborder bg-ivory/75 p-3">
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            aria-label="Updated event date"
                            className="input-field text-xs"
                          />
                          <textarea
                            rows={2}
                            value={editDesc}
                            onChange={(e) => setEditDesc(e.target.value)}
                            aria-label="Updated event description"
                            className="input-field text-xs"
                          />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => void handleSaveEdit(ev)} className="btn-forest px-3 py-1.5 text-xs">
                              Save Changes
                            </button>
                            <button type="button" onClick={() => setEditingId(null)} className="btn-outline px-3 py-1.5 text-xs">
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        ev.description && <p className="text-sm leading-relaxed text-ink-muted">{ev.description}</p>
                      )}

                      <div className="flex flex-wrap gap-4 font-sans text-xs text-ink-muted">
                        {ev.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-terracotta-dark" aria-hidden="true" />
                            {ev.location}
                          </span>
                        )}
                        {ev.participants.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-deepforest" aria-hidden="true" />
                            {ev.participants.join(', ')}
                          </span>
                        )}
                        {ev.source_reference && <span>Source: {ev.source_reference}</span>}
                      </div>
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
