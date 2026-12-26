import { useEffect, useId, useState } from 'react'
import {
  CheckCircle2,
  GitBranch,
  Network,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  XCircle,
} from 'lucide-react'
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
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function FamilyHubPage() {
  const [activeTab, setActiveTab] = useState<'graph' | 'contributions'>('graph')
  const [companions, setCompanions] = useState<Companion[]>([])
  const [graph, setGraph] = useState<FamilyGraphData>({ nodes: [], edges: [], relationships: [] })
  const [contributions, setContributions] = useState<MemoryContribution[]>([])
  const [companionFilter, setCompanionFilter] = useState('all')
  const [graphQuery, setGraphQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Relationship builder
  const [relCompanion, setRelCompanion] = useState('')
  const [sourceKind, setSourceKind] = useState('person')
  const [sourceLabel, setSourceLabel] = useState('')
  const [relationLabel, setRelationLabel] = useState('')
  const [targetKind, setTargetKind] = useState('place')
  const [targetLabel, setTargetLabel] = useState('')
  const [savingRel, setSavingRel] = useState(false)

  // Contribution builder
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

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, g, contribs] = await Promise.all([
        fetchCompanions(),
        fetchFamilyGraph({ companion_id: companionFilter, q: graphQuery.trim() || undefined }),
        fetchContributions({ companion_id: companionFilter }),
      ])
      setCompanions(comps)
      setGraph(g)
      setContributions(contribs)
      if (!cComp && comps.length > 0) {
        setCComp(comps[0].id)
        setRelCompanion(comps[0].id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load family connections.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [companionFilter, graphQuery])

  const handleAddRelationship = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!sourceLabel.trim() || !relationLabel.trim() || !targetLabel.trim()) {
      setError('Enter source, relationship, and target labels to link records.')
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
      setError(err instanceof Error ? err.message : 'Could not save graph relationship.')
    } finally {
      setSavingRel(false)
    }
  }

  const handleAddContribution = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!cComp || !cAuthor.trim() || !cTitle.trim() || !cContent.trim()) {
      setError('Select a companion and enter contributor name, title, and story.')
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
    await reviewContribution(id, { action })
    await loadAll()
  }

  // Deterministic circular layout for real persisted graph nodes
  const positionedNodes = graph.nodes.slice(0, 18).map((node, i, arr) => {
    const angle = (2 * Math.PI * i) / Math.max(1, arr.length) - Math.PI / 2
    const rx = 240
    const ry = 140
    return {
      ...node,
      x: 320 + Math.round(rx * Math.cos(angle)),
      y: 190 + Math.round(ry * Math.sin(angle)),
    }
  })
  const posMap = new Map(positionedNodes.map((n) => [n.id, n]))

  return (
    <div>
      <section className="band-walnut archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-3">
            <ArchiveLabel tone="dark">Module IX-B &amp; D · Family Graph &amp; Contributions</ArchiveLabel>
            <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
              Family Connections &amp; Contributions
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-ivory/90 sm:text-base">
              Explore connections linking people, places, milestones, photographs, and voice stories, and review contributions submitted by authorized relatives before merging into isolated archives.
            </p>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Family connection views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'graph'}
              onClick={() => setActiveTab('graph')}
              className={activeTab === 'graph' ? 'btn-brass' : 'btn-outline-light'}
            >
              <Network className="h-4 w-4" aria-hidden="true" />
              Memory Graph ({graph.nodes.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'contributions'}
              onClick={() => setActiveTab('contributions')}
              className={activeTab === 'contributions' ? 'btn-brass' : 'btn-outline-light'}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Contributions &amp; Review ({contributions.length})
            </button>
          </div>
        </div>
      </section>

      <section className="band-linen py-5">
        <div className="archive-container">
          <div role="search">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-7">
                <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={graphQuery}
                  onChange={(e) => setGraphQuery(e.target.value)}
                  aria-label="Query connected memory graph"
                  placeholder="Query connected people, places, photos, or stories..."
                  className="input-field pl-10"
                />
              </div>
              <div className="md:col-span-5">
                <select
                  value={companionFilter}
                  onChange={(e) => setCompanionFilter(e.target.value)}
                  aria-label="Filter family connections by companion"
                  className="input-field"
                >
                  <option value="all">All Family Companions</option>
                  {companions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band-ivory py-12">
        <div className="archive-container space-y-8">
          <ErrorAlert message={error} onRetry={() => void loadAll()} />

          {activeTab === 'graph' ? (
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                <div className="memoir-sheet p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-warmborder pb-3">
                    <h2 className="font-serif text-2xl font-semibold text-ink">
                      Connected Archive Graph ({graph.nodes.length} nodes · {graph.edges.length} links)
                    </h2>
                    <ArchiveLabel tone="brass">Live Database Records</ArchiveLabel>
                  </div>

                  {loading ? (
                    <div className="skeleton-warm h-64 w-full rounded-sm" />
                  ) : graph.nodes.length === 0 ? (
                    <div className="correspondence-paper p-8 text-center text-sm text-ink-muted">
                      <GitBranch className="mx-auto mb-2 h-6 w-6 text-brass-dark" aria-hidden="true" />
                      No connected records yet. Save companion profiles, timeline events, photographs, or manual links on the right to populate the real family memory graph.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-sm border border-warmborder bg-midnight p-3">
                      <svg
                        viewBox="0 0 640 380"
                        className="mx-auto block w-full max-w-[640px]"
                        role="img"
                        aria-label="Visual network of preserved family memory connections"
                      >
                        {graph.edges.map((edge) => {
                          const s = posMap.get(edge.source)
                          const t = posMap.get(edge.target)
                          if (!s || !t) return null
                          const mx = (s.x + t.x) / 2
                          const my = (s.y + t.y) / 2
                          return (
                            <g key={edge.id}>
                              <line
                                x1={s.x}
                                y1={s.y}
                                x2={t.x}
                                y2={t.y}
                                stroke="#B99A62"
                                strokeOpacity="0.45"
                                strokeWidth="1.5"
                              />
                              <text
                                x={mx}
                                y={my - 4}
                                textAnchor="middle"
                                fill="#D8BD8A"
                                fontSize="9"
                              >
                                {edge.label}
                              </text>
                            </g>
                          )
                        })}
                        {positionedNodes.map((n) => (
                          <g key={n.id}>
                            <circle
                              cx={n.x}
                              cy={n.y}
                              r="18"
                              fill={
                                n.kind === 'companion'
                                  ? '#B99A62'
                                  : n.kind === 'event'
                                    ? '#74765A'
                                    : n.kind === 'photograph'
                                      ? '#A8664B'
                                      : '#34261F'
                              }
                              stroke="#F7F0E5"
                              strokeWidth="1.5"
                            />
                            <text
                              x={n.x}
                              y={n.y + 30}
                              textAnchor="middle"
                              fill="#F7F0E5"
                              fontSize="10"
                              fontWeight="600"
                            >
                              {n.label.slice(0, 22)}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>
                  )}
                </div>

                {graph.relationships.length > 0 && (
                  <div className="memoir-sheet p-5 space-y-3">
                    <h3 className="font-serif text-xl font-semibold text-ink">
                      Explicit Family Connections ({graph.relationships.length})
                    </h3>
                    <ul className="divide-y divide-warmborder text-sm">
                      {graph.relationships.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                          <div>
                            <span className="font-semibold text-ink">{r.source_label}</span>{' '}
                            <span className="font-sans text-xs uppercase tracking-wider text-terracotta-dark">
                              [{r.relation_label}]
                            </span>{' '}
                            <span className="font-semibold text-ink">{r.target_label}</span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteFamilyRelationship(r.id)
                              await loadAll()
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-inputborder text-ink-muted hover:border-burgundy hover:text-burgundy-dark"
                            aria-label="Delete relationship link"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <form onSubmit={handleAddRelationship} className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4 lg:col-span-4">
                <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
                  Connect Memory Records
                </h2>
                <div>
                  <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Scope Companion (Optional)
                  </label>
                  <select value={relCompanion} onChange={(e) => setRelCompanion(e.target.value)} className="input-field">
                    <option value="">Shared Family Tree</option>
                    {companions.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Source Type</label>
                    <select value={sourceKind} onChange={(e) => setSourceKind(e.target.value)} className="input-field text-xs">
                      <option value="person">Person</option>
                      <option value="companion">Companion</option>
                      <option value="story">Story</option>
                      <option value="event">Event</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Source Name</label>
                    <input type="text" value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} placeholder="e.g., Thatha" className="input-field text-xs" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Relationship
                  </label>
                  <input type="text" value={relationLabel} onChange={(e) => setRelationLabel(e.target.value)} placeholder="e.g., lived_in, worked_with" className="input-field text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Target Type</label>
                    <select value={targetKind} onChange={(e) => setTargetKind(e.target.value)} className="input-field text-xs">
                      <option value="place">Place</option>
                      <option value="person">Person</option>
                      <option value="event">Event</option>
                      <option value="photograph">Photo</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Target Name</label>
                    <input type="text" value={targetLabel} onChange={(e) => setTargetLabel(e.target.value)} placeholder="e.g., Vijayawada" className="input-field text-xs" />
                  </div>
                </div>
                <button type="submit" disabled={savingRel} className="btn-forest w-full">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {savingRel ? 'Linking...' : 'Save Graph Link'}
                </button>
              </form>
            </div>
          ) : (
            <div className="grid gap-8 lg:grid-cols-12">
              <form onSubmit={handleAddContribution} className="rounded-md border border-warmborder bg-linen p-6 shadow-soft space-y-4 lg:col-span-5">
                <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
                  Submit Family Contribution
                </h2>
                <div>
                  <label htmlFor={contribCompId} className="mb-1 block font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Companion Archive
                  </label>
                  <select id={contribCompId} value={cComp} onChange={(e) => setCComp(e.target.value)} className="input-field">
                    <option value="">Select companion...</option>
                    {companions.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={contribNameId} className="mb-1 block font-sans text-xs font-semibold text-ink-muted">
                      Your Name
                    </label>
                    <input id={contribNameId} type="text" value={cAuthor} onChange={(e) => setCAuthor(e.target.value)} placeholder="e.g., Kavitha Aunt" className="input-field" />
                  </div>
                  <div>
                    <label htmlFor={contribRelId} className="mb-1 block font-sans text-xs font-semibold text-ink-muted">
                      Relationship
                    </label>
                    <input id={contribRelId} type="text" value={cRelation} onChange={(e) => setCRelation(e.target.value)} placeholder="e.g., Daughter" className="input-field" />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={contribTitleId} className="mb-1 block font-sans text-xs font-semibold text-ink-muted">
                      Story / Note Title
                    </label>
                    <input id={contribTitleId} type="text" value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="e.g., 1978 Pongal Train" className="input-field" />
                  </div>
                  <div>
                    <label htmlFor={contribDateId} className="mb-1 block font-sans text-xs font-semibold text-ink-muted">
                      Approximate Date
                    </label>
                    <input id={contribDateId} type="text" value={cDate} onChange={(e) => setCDate(e.target.value)} placeholder="e.g., Jan 1978" className="input-field" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-sans text-xs font-semibold text-ink-muted">Type</label>
                  <select value={cType} onChange={(e) => setCType(e.target.value)} className="input-field">
                    <option value="story">Story</option>
                    <option value="tradition">Tradition / Recipe</option>
                    <option value="photograph">Photograph</option>
                    <option value="fact">Verified Fact</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={contribBodyId} className="mb-1 block font-sans text-xs font-semibold text-ink-muted">
                    Contributed Memory
                  </label>
                  <textarea id={contribBodyId} rows={3} value={cContent} onChange={(e) => setCContent(e.target.value)} placeholder="Share firsthand details faithfully..." className="input-field" />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-sm border-2 border-dashed border-inputborder bg-paper p-3 text-xs">
                  <Upload className="h-4 w-4 text-terracotta-dark" aria-hidden="true" />
                  <span className="truncate">{cPhoto ? cPhoto.name : 'Attach photograph (optional)'}</span>
                  <input type="file" accept="image/*" onChange={(e) => setCPhoto(e.target.files?.[0] ?? null)} className="sr-only" />
                </label>
                <label className="flex items-start gap-2.5 rounded-sm border border-warmborder bg-paper p-3 text-xs">
                  <input type="checkbox" checked={cConsent} onChange={(e) => setCConsent(e.target.checked)} className="mt-0.5 h-4 w-4" />
                  <span>Family permission granted to attribute and review this memory for the companion archive.</span>
                </label>
                <button type="submit" disabled={savingContrib} className="btn-primary w-full">
                  {savingContrib ? 'Submitting...' : 'Submit for Steward Review'}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-7">
                <h2 className="font-serif text-3xl font-semibold text-ink">
                  Contribution Review Queue ({contributions.length})
                </h2>
                {contributions.length === 0 ? (
                  <div className="correspondence-paper p-8 text-center text-sm text-ink-muted">
                    No family contributions submitted yet. Relatives can share stories, photos, and context with full attribution on the left.
                  </div>
                ) : (
                  contributions.map((c) => (
                    <article key={c.id} className="memoir-sheet p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ArchiveLabel tone={c.status === 'approved' ? 'olive' : c.status === 'rejected' ? 'burgundy' : 'brass'}>
                            {c.status}
                          </ArchiveLabel>
                          <ArchiveLabel tone="paper">{c.companion_name}</ArchiveLabel>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteContribution(c.id)
                            await loadAll()
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-inputborder text-ink-muted hover:border-burgundy"
                          aria-label={`Delete contribution ${c.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <h3 className="font-serif text-2xl font-semibold text-ink">{c.title}</h3>
                      <p className="font-sans text-xs text-ink-muted">
                        Submitted by <strong>{c.contributor_name}</strong>{c.contributor_relation ? ` (${c.contributor_relation})` : ''}
                      </p>
                      <p className="text-sm leading-relaxed text-ink">{c.content}</p>
                      {c.media_url && (
                        <img src={c.media_url} alt={c.title} className="max-h-48 rounded-sm border border-warmborder object-cover" />
                      )}
                      {c.status === 'pending' && (
                        <div className="flex flex-wrap gap-2 pt-2">
                          <button type="button" onClick={() => void handleReview(c.id, 'approve')} className="btn-forest px-4 text-xs">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Approve into Archive
                          </button>
                          <button type="button" onClick={() => void handleReview(c.id, 'reject')} className="btn-outline px-4 text-xs hover:border-burgundy hover:text-burgundy-dark">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Decline
                          </button>
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
