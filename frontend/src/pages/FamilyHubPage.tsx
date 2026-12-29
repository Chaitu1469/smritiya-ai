import { useEffect, useId, useState } from 'react'
import { CheckCircle2, Plus, Trash2, Upload, XCircle } from 'lucide-react'
import {
  createContribution,
  createFamilyRelationship,
  deleteContribution,
  deleteFamilyRelationship,
  fetchCompanions,
  fetchContributions,
  fetchFamilyGraph,
  reviewContribution,
} from '../lib/api'
import type { Companion, FamilyGraphData, MemoryContribution } from '../types'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { SearchField } from '../components/SearchField'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function FamilyHubPage() {
  const [activeTab, setActiveTab] = useState<'connections' | 'contributions'>('connections')
  const [companions, setCompanions] = useState<Companion[]>([])
  const [graph, setGraph] = useState<FamilyGraphData>({ nodes: [], edges: [], relationships: [] })
  const [contributions, setContributions] = useState<MemoryContribution[]>([])
  const [companionFilter, setCompanionFilter] = useState('all')
  const [graphQuery, setGraphQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [relCompanion, setRelCompanion] = useState('')
  const [sourceKind, setSourceKind] = useState('person')
  const [sourceLabel, setSourceLabel] = useState('')
  const [relationLabel, setRelationLabel] = useState('')
  const [targetKind, setTargetKind] = useState('place')
  const [targetLabel, setTargetLabel] = useState('')
  const [savingRel, setSavingRel] = useState(false)

  const contribCompId = useId()
  const contribNameId = useId()
  const contribRelId = useId()
  const contribTitleId = useId()
  const contribDateId = useId()
  const contribBodyId = useId()

  const [cComp, setCComp] = useState('')
  const [cAuthor, setCAuthor] = useState('')
  const [cRelation, setCRelation] = useState('')
  const [cType, setCType] = useState('story')
  const [cTitle, setCTitle] = useState('')
  const [cContent, setCContent] = useState('')
  const [cDate, setCDate] = useState('')
  const [cPhoto, setCPhoto] = useState<File | null>(null)
  const [cConsent, setCConsent] = useState(false)
  const [savingContrib, setSavingContrib] = useState(false)

  const loadAll = async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    try {
      const [comps, g, contribs] = await Promise.all([
        fetchCompanions(true, signal),
        fetchFamilyGraph({ companion_id: companionFilter, q: graphQuery.trim() || undefined }, signal),
        fetchContributions({ companion_id: companionFilter }, signal),
      ])
      if (signal?.aborted) return
      setCompanions(comps)
      setGraph(g)
      setContributions(contribs)
      if (!cComp && comps.length > 0) {
        setCComp(comps[0].id)
        setRelCompanion(comps[0].id)
      }
    } catch (err) {
      if (signal?.aborted) return
      setError(err instanceof Error ? err.message : 'Unable to load family connections.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadAll(controller.signal)
    }, 180)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [companionFilter, graphQuery])

  const handleAddRelationship = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!sourceLabel.trim() || !relationLabel.trim() || !targetLabel.trim()) {
      setError('Enter source, connection description, and target labels.')
      return
    }
    setSavingRel(true)
    try {
      await createFamilyRelationship({
        companion_id: relCompanion || null,
        source_kind: sourceKind,
        source_label: sourceLabel.trim(),
        relation_label: relationLabel.trim(),
        target_kind: targetKind,
        target_label: targetLabel.trim(),
      })
      setSourceLabel('')
      setRelationLabel('')
      setTargetLabel('')
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save family connection.')
    } finally {
      setSavingRel(false)
    }
  }

  const handleAddContribution = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!cComp || !cAuthor.trim() || !cTitle.trim() || !cContent.trim()) {
      setError('Select a family member and enter contributor name, title, and story.')
      return
    }
    if (!cConsent) {
      setError('Please confirm contributor authorization before submitting.')
      return
    }
    setSavingContrib(true)
    try {
      const fd = new FormData()
      fd.append('companion_id', cComp)
      fd.append('contributor_name', cAuthor.trim())
      fd.append('contributor_relation', cRelation.trim())
      fd.append('contribution_type', cType)
      fd.append('title', cTitle.trim())
      fd.append('content', cContent.trim())
      fd.append('important_date', cDate.trim())
      fd.append('consent_confirmed', String(cConsent))
      if (cPhoto) fd.append('photo', cPhoto)
      await createContribution(fd)
      setCTitle('')
      setCContent('')
      setCDate('')
      setCPhoto(null)
      setCConsent(false)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit contribution.')
    } finally {
      setSavingContrib(false)
    }
  }

  const handleReview = async (id: string, action: 'approve' | 'reject') => {
    setError('')
    try {
      await reviewContribution(id, { action })
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update contribution review status.')
    }
  }

  const positionedNodes = graph.nodes.slice(0, 18).map((node, i, arr) => {
    const angle = (2 * Math.PI * i) / Math.max(1, arr.length) - Math.PI / 2
    const rx = 225
    const ry = 130
    return {
      ...node,
      x: 320 + Math.round(rx * Math.cos(angle)),
      y: 185 + Math.round(ry * Math.sin(angle)),
    }
  })
  const posMap = new Map(positionedNodes.map((n) => [n.id, n]))

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-8">
        <PageHeader
          eyebrow="Lineage & Contributors"
          title="Family connections"
          description="Map real relationships between family members, places, and milestones, and review stories contributed by relatives."
          actions={
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Family connection sections">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'connections'}
                onClick={() => setActiveTab('connections')}
                className={activeTab === 'connections' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
              >
                Connections ({graph.nodes.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'contributions'}
                onClick={() => setActiveTab('contributions')}
                className={activeTab === 'contributions' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
              >
                Family contributions ({contributions.length})
              </button>
            </div>
          }
        />

        <div className="grid gap-3 border-b border-[#E4E5DC] pb-5 md:grid-cols-12" role="search">
          <div className="md:col-span-7">
            <SearchField
              value={graphQuery}
              onChange={setGraphQuery}
              placeholder="Filter connections by name, place, or topic..."
              ariaLabel="Filter connections"
            />
          </div>
          <div className="md:col-span-5">
            <select
              value={companionFilter}
              onChange={(e) => setCompanionFilter(e.target.value)}
              aria-label="Filter by family person"
              className="input-field"
            >
              <option value="all">All family profiles</option>
              {companions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ErrorAlert message={error} />

        {activeTab === 'connections' ? (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Botanical / Paper Relationship Diagram */}
            <div className="space-y-6 lg:col-span-8">
              <div className="paper-sheet p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E5DC] pb-3">
                  <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
                    Relationship map
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <ArchiveLabel tone="forest">People</ArchiveLabel>
                    <ArchiveLabel tone="olive">Places</ArchiveLabel>
                    <ArchiveLabel tone="brass">Events</ArchiveLabel>
                  </div>
                </div>

                {loading ? (
                  <div className="skeleton-stone h-72" role="status" aria-label="Loading map" />
                ) : graph.nodes.length === 0 ? (
                  <EmptyState
                    title="No family connections recorded yet"
                    description="Add people, memories, timeline events, or explicit links on the right to map how your family connects."
                  />
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-[#E4E5DC] bg-[#F6F5F0] p-3">
                    <svg
                      viewBox="0 0 640 370"
                      className="h-auto w-full min-w-[460px]"
                      role="img"
                      aria-label="Family relationship diagram"
                    >
                      {graph.edges.map((edge) => {
                        const s = posMap.get(edge.source)
                        const t = posMap.get(edge.target)
                        if (!s || !t) return null
                        return (
                          <g key={edge.id}>
                            <line
                              x1={s.x}
                              y1={s.y}
                              x2={t.x}
                              y2={t.y}
                              stroke="#B7C3A9"
                              strokeWidth="1.5"
                            />
                            <text
                              x={(s.x + t.x) / 2}
                              y={(s.y + t.y) / 2 - 4}
                              fill="#747B70"
                              fontSize="9"
                              textAnchor="middle"
                            >
                              {edge.label.slice(0, 18)}
                            </text>
                          </g>
                        )
                      })}

                      {positionedNodes.map((n) => {
                        const fill =
                          n.kind === 'person'
                            ? '#304A39'
                            : n.kind === 'place'
                              ? '#304A39'
                              : '#A38B62'
                        return (
                          <g key={n.id}>
                            <circle
                              cx={n.x}
                              cy={n.y}
                              r="17"
                              fill="#FFFFFF"
                              stroke={fill}
                              strokeWidth="2"
                            />
                            <circle cx={n.x} cy={n.y} r="5" fill={fill} />
                            <text
                              x={n.x}
                              y={n.y + 30}
                              fill="#28332B"
                              fontSize="11"
                              fontWeight="500"
                              textAnchor="middle"
                            >
                              {n.label.slice(0, 20)}
                            </text>
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                )}
              </div>

              {graph.relationships.length > 0 && (
                <div className="paper-sheet divide-y divide-[#E4E5DC]">
                  <div className="px-6 py-4">
                    <h3 className="font-editorial text-xl font-normal text-[#28332B]">
                      Explicit links ({graph.relationships.length})
                    </h3>
                  </div>
                  {graph.relationships.map((rel) => (
                    <div key={rel.id} className="flex items-center justify-between gap-3 px-6 py-3 font-sans text-sm">
                      <p className="text-[#28332B]">
                        <span className="font-medium">{rel.source_label}</span>{' '}
                        <span className="text-[#747B70]">— {rel.relation_label} →</span>{' '}
                        <span className="font-medium">{rel.target_label}</span>
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteFamilyRelationship(rel.id)
                          await loadAll()
                        }}
                        aria-label="Remove connection"
                        className="rounded p-1 text-[#747B70] hover:text-[#8E3F35]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add link form */}
            <form onSubmit={(e) => void handleAddRelationship(e)} className="paper-sheet h-fit space-y-4 p-6 lg:col-span-4">
              <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-2xl font-normal text-[#28332B]">
                Add a connection
              </h2>
              <select
                value={relCompanion}
                onChange={(e) => setRelCompanion(e.target.value)}
                aria-label="Family profile"
                className="input-field"
              >
                <option value="">General archive</option>
                {companions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={sourceKind}
                  onChange={(e) => setSourceKind(e.target.value)}
                  aria-label="From kind"
                  className="input-field"
                >
                  <option value="person">Person</option>
                  <option value="place">Place</option>
                  <option value="event">Event</option>
                </select>
                <input
                  type="text"
                  value={sourceLabel}
                  onChange={(e) => setSourceLabel(e.target.value)}
                  placeholder="From name"
                  aria-label="From name"
                  className="input-field"
                />
              </div>
              <input
                type="text"
                value={relationLabel}
                onChange={(e) => setRelationLabel(e.target.value)}
                placeholder="Relationship (e.g., grew up in)"
                aria-label="Relationship label"
                className="input-field"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={targetKind}
                  onChange={(e) => setTargetKind(e.target.value)}
                  aria-label="To kind"
                  className="input-field"
                >
                  <option value="place">Place</option>
                  <option value="person">Person</option>
                  <option value="event">Event</option>
                  <option value="story">Story</option>
                </select>
                <input
                  type="text"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  placeholder="To name"
                  aria-label="To name"
                  className="input-field"
                />
              </div>
              <button type="submit" disabled={savingRel} className="btn-primary w-full">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {savingRel ? 'Saving...' : 'Save connection'}
              </button>
            </form>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            <form onSubmit={(e) => void handleAddContribution(e)} className="paper-sheet space-y-4 p-6 lg:col-span-4">
              <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-2xl font-normal text-[#28332B]">
                Submit family story
              </h2>
              <div>
                <label htmlFor={contribCompId} className="field-label">
                  For which profile *
                </label>
                <select
                  id={contribCompId}
                  value={cComp}
                  onChange={(e) => setCComp(e.target.value)}
                  className="input-field"
                >
                  <option value="">Choose person...</option>
                  {companions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor={contribNameId} className="field-label">
                    Your name *
                  </label>
                  <input
                    id={contribNameId}
                    type="text"
                    value={cAuthor}
                    onChange={(e) => setCAuthor(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor={contribRelId} className="field-label">
                    Relationship
                  </label>
                  <input
                    id={contribRelId}
                    type="text"
                    value={cRelation}
                    onChange={(e) => setCRelation(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label htmlFor={contribTitleId} className="field-label">
                  Story title *
                </label>
                <input
                  id={contribTitleId}
                  type="text"
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={cType}
                  onChange={(e) => setCType(e.target.value)}
                  aria-label="Contribution type"
                  className="input-field"
                >
                  <option value="story">Story</option>
                  <option value="childhood">Childhood memory</option>
                  <option value="photo">Photograph story</option>
                  <option value="recipe">Family recipe</option>
                </select>
                <input
                  id={contribDateId}
                  type="text"
                  value={cDate}
                  onChange={(e) => setCDate(e.target.value)}
                  placeholder="Approximate year"
                  aria-label="Approximate date"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor={contribBodyId} className="field-label">
                  Details *
                </label>
                <textarea
                  id={contribBodyId}
                  rows={3}
                  value={cContent}
                  onChange={(e) => setCContent(e.target.value)}
                  className="input-field"
                />
              </div>
              <label className="btn-secondary w-full cursor-pointer text-xs">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {cPhoto ? cPhoto.name : 'Attach photo (optional)'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setCPhoto(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
              <label className="flex items-start gap-2 font-sans text-xs text-[#28332B]">
                <input
                  type="checkbox"
                  checked={cConsent}
                  onChange={(e) => setCConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>I confirm permission to contribute this memory for review.</span>
              </label>
              <button type="submit" disabled={savingContrib} className="btn-primary w-full">
                {savingContrib ? 'Submitting...' : 'Submit for review'}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-8">
              {contributions.length === 0 ? (
                <EmptyState
                  title="No family contributions submitted yet"
                  description="Invite relatives to share first-hand stories or photographs on the left; entries require review before joining the biography."
                />
              ) : (
                <div className="paper-sheet divide-y divide-[#E4E5DC]">
                  {contributions.map((item) => (
                    <article key={item.id} className="space-y-3 p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-editorial text-xl text-[#28332B]">{item.title}</h3>
                            <ArchiveLabel
                              tone={
                                item.status === 'approved'
                                  ? 'forest'
                                  : item.status === 'rejected'
                                    ? 'terracotta'
                                    : 'brass'
                              }
                            >
                              {item.status}
                            </ArchiveLabel>
                          </div>
                          <p className="font-sans text-xs text-[#747B70]">
                            Shared by {item.contributor_name}
                            {item.contributor_relation ? ` (${item.contributor_relation})` : ''} · For{' '}
                            {item.companion_name}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {item.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleReview(item.id, 'approve')}
                                className="btn-primary px-3 py-1.5 text-xs"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleReview(item.id, 'reject')}
                                className="btn-secondary px-3 py-1.5 text-xs"
                              >
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Decline
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteContribution(item.id)
                              setContributions((prev) => prev.filter((c) => c.id !== item.id))
                            }}
                            aria-label={`Delete ${item.title}`}
                            className="rounded p-1.5 text-[#747B70] hover:text-[#8E3F35]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <p className="font-sans text-sm leading-relaxed text-[#28332B]">{item.content}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
