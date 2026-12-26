import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Languages, Mic, PhoneCall, Upload } from 'lucide-react'
import { fetchMemories } from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Memory } from '../types'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { EditorialDivider } from '../components/archive/EditorialDivider'
import { MemoryTimeline } from '../components/archive/MemoryTimeline'
import { PhotoFrame } from '../components/archive/PhotoFrame'
import { StoryQuote } from '../components/archive/StoryQuote'

interface HomePageProps {
  capabilities: CapabilitiesStatus | null
}

const ARCHIVE_JOURNEY = [
  {
    step: '01',
    product: 'Saaras Speech-to-Text',
    title: 'Capture & Transcribe',
    detail: 'Record or upload audio in Indian languages and preserve every spoken nuance alongside editable text.',
  },
  {
    step: '02',
    product: 'Sarvam 105B',
    title: 'Shape the Memoir',
    detail: 'Distill chapters, places, people explicitly mentioned, and grounded details without inventing history.',
  },
  {
    step: '03',
    product: 'Content Studio / Bulbul',
    title: 'Bridge Across Languages',
    detail: 'Listen in another supported Indian language with explicit consent checks and AI-generated audio provenance.',
  },
  {
    step: '04',
    product: 'Call Companion',
    title: 'Make the Next Call Matter',
    detail: 'Walk into Sunday calls with thoughtful conversation questions grounded directly in real saved memories.',
  },
]

export function HomePage({ capabilities }: HomePageProps) {
  const [memories, setMemories] = useState<Memory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchMemories()
      .then((data) => {
        if (active) setMemories(data)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load saved memories.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const leadMemory = memories[0] ?? null
  const leadExcerpt =
    leadMemory?.short_summary || leadMemory?.edited_transcript || leadMemory?.transcript || ''

  return (
    <div>
      {/* Band 1: Full-bleed Midnight Walnut Documentary Hero */}
      <section className="band-midnight archive-grain border-b border-brass/30 py-14 sm:py-20 lg:py-24">
        <div className="archive-container relative z-10">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Editorial Statement & Primary Actions */}
            <div className="space-y-6 lg:col-span-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <ArchiveLabel tone="dark">Every Voice Holds a Memory.</ArchiveLabel>
                  <span className="font-sans text-[11px] uppercase tracking-[0.2em] text-brass-soft">
                    Resolution 06 · Call Family More
                  </span>
                </div>
                <h1 className="font-serif text-4xl font-semibold leading-[1.08] text-warmwhite sm:text-5xl lg:text-[3.55rem]">
                  Some voices deserve to stay with us forever.
                </h1>
              </div>

              <p className="max-w-xl text-base leading-relaxed text-ivory/90 sm:text-lg">
                Preserve the stories, voices and memories that bring generations closer—held carefully like heirloom letters and carried into your next call home.
              </p>

              <StoryQuote
                dark
                quote="Preserve their stories. Understand their voices. Stay closer."
              />

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link to="/record" className="btn-brass">
                  <Mic className="h-4 w-4" />
                  Preserve a Memory
                </Link>
                <Link to="/vault" className="btn-outline-light">
                  <BookOpen className="h-4 w-4 text-brass" />
                  Explore the Archive
                </Link>
              </div>
            </div>

            {/* Asymmetric Archival Photographic Exhibition */}
            <div className="lg:col-span-6">
              <div className="grid gap-4 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-12">
                  <PhotoFrame
                    variant="dark"
                    src="/assets/heirloom-grandfather.jpg"
                    alt="Elder grandfather speaking warmly with his granddaughter on an afternoon verandah"
                    caption="Stories told before sunset on the verandah"
                    plateLabel="Plate I · Heritage"
                    aspectClassName="aspect-[16/10]"
                  />
                </div>

                <div className="sm:col-span-6">
                  <PhotoFrame
                    variant="dark"
                    src="/assets/heritage-parlor.jpg"
                    alt="Quiet listening room with antique brass ribbon microphone and open linen notebook"
                    caption="Quiet listening room"
                    plateLabel="Plate II · Studio"
                    aspectClassName="aspect-[4/3]"
                  />
                </div>

                <div className="sm:col-span-6">
                  <PhotoFrame
                    variant="dark"
                    src="/assets/heirloom-gathering.jpg"
                    alt="Three generations sharing tea and conversation together in a warm courtyard"
                    caption="Three generations"
                    plateLabel="Plate III · Kinship"
                    aspectClassName="aspect-[4/3]"
                  />
                </div>
              </div>
              <p className="mt-2.5 text-right font-sans text-[11px] tracking-wide text-ivory/80">
                Illustrative heritage photography · Stored family records remain private and separate
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Contrasting Soft Linen Editorial Doorways Band */}
      <section className="band-linen py-10 sm:py-12">
        <div className="archive-container space-y-8">
          <StatusBanner capabilities={capabilities} />

          <div className="grid gap-5 lg:grid-cols-12">
            <Link
              to="/record"
              className="group flex flex-col justify-between gap-4 rounded-sm border border-warmborder bg-paper p-7 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-terracotta-dark lg:col-span-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-sm border border-terracotta/30 bg-terracotta-soft text-terracotta-dark">
                  <Mic className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="font-sans text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                  Listening Parlor · Primary
                </span>
              </div>
              <div className="space-y-1.5">
                <h2 className="font-serif text-3xl font-semibold text-ink group-hover:text-terracotta-dark">
                  Record a Memory
                </h2>
                <p className="font-body text-sm leading-relaxed text-ink-muted">
                  Sit together and capture a live family story with studio waveform metering, quiet acoustic focus, and explicit permission controls.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-terracotta-dark">
                Enter listening studio <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>

            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              <Link
                to="/record?tab=upload"
                className="group flex items-start justify-between gap-4 rounded-sm border border-warmborder bg-paper p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-brass-dark"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-brass/40 bg-brass-soft text-walnut">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-ink group-hover:text-brass-dark">
                      Upload Audio
                    </h2>
                    <p className="mt-0.5 font-sans text-xs leading-relaxed text-ink-muted">
                      Archive existing voice messages (WAV, MP3, WebM, OGG, M4A) with untouched originals.
                    </p>
                  </div>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-1 group-hover:text-brass-dark" aria-hidden="true" />
              </Link>

              <Link
                to="/call-companion"
                className="group flex items-start justify-between gap-4 rounded-sm border border-warmborder bg-paper p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-deepforest"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-olive/40 bg-olive-soft text-deepforest">
                    <PhoneCall className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-ink group-hover:text-deepforest">
                      Prepare for a Family Call
                    </h2>
                    <p className="mt-0.5 font-sans text-xs leading-relaxed text-ink-muted">
                      Turn preserved stories into personal conversation questions before you dial home.
                    </p>
                  </div>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-1 group-hover:text-deepforest" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Transparent 4-Step Sarvam Integration Journey */}
          <div className="border-t border-warmborder/80 pt-7">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-serif text-2xl font-semibold text-walnut">
                From Spoken Story to Your Next Phone Call
              </h2>
              <span className="font-sans text-xs uppercase tracking-[0.18em] text-ink-muted">
                Four integrated Sarvam capabilities
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {ARCHIVE_JOURNEY.map((item) => (
                <div
                  key={item.step}
                  className="border-l border-brass/70 pl-4 py-1"
                >
                  <div className="flex items-center gap-2 font-sans text-[11px] font-semibold uppercase tracking-[0.16em] text-terracotta-dark">
                    <span>{item.step}</span>
                    <span>·</span>
                    <span>{item.product}</span>
                  </div>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1 font-sans text-xs leading-relaxed text-ink-muted">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Band 3: Antique Ivory Live Family Archive Exhibition & Timeline */}
      <section className="band-ivory py-14 sm:py-16">
        <div className="archive-container space-y-8">
          <EditorialDivider label="Folio · Live Family Archive" />

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-3xl font-semibold text-ink sm:text-4xl">
                Saved in Your Family Vault
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Genuine recordings stored locally in SQLite alongside their true transcription and analysis status.
              </p>
            </div>
            {memories.length > 0 && (
              <Link
                to="/vault"
                className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-burgundy hover:text-terracotta-dark hover:underline"
              >
                Explore Family Memories ({memories.length})
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {loading && (
            <div className="grid gap-5 md:grid-cols-2" role="status" aria-label="Loading family memories">
              {[0, 1].map((idx) => (
                <div key={idx} className="memoir-sheet space-y-3 p-6">
                  <div className="skeleton-warm h-4 w-28 rounded-sm" />
                  <div className="skeleton-warm h-7 w-3/4 rounded-sm" />
                  <div className="skeleton-warm h-16 w-full rounded-sm" />
                </div>
              ))}
            </div>
          )}

          {!loading && error && <ErrorAlert message={error} />}

          {!loading && !error && memories.length === 0 && (
            <div className="correspondence-paper grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12">
              <div className="mx-auto w-full max-w-xs md:col-span-5">
                <PhotoFrame
                  src="/assets/heirloom-album.jpg"
                  alt="Open linen family memory album with handwritten letters and fountain pen"
                  caption="Page one awaits your family's voice"
                  plateLabel="Archive Volume I"
                  aspectClassName="aspect-[4/3]"
                />
              </div>

              <div className="space-y-4 text-center md:col-span-7 md:pl-4 md:text-left">
                <ArchiveLabel tone="brass">Empty Archive · Ready</ArchiveLabel>
                <div className="space-y-2">
                  <h3 className="font-serif text-3xl font-semibold text-ink sm:text-[2.1rem]">
                    Your family vault is ready for its first story
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    Record a quiet story from a grandparent, parent, or relative—or upload an existing permitted voice note to transcribe, preserve across languages, and revisit before your next call.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-1 md:justify-start">
                  <Link to="/record" className="btn-primary">
                    <Mic className="h-4 w-4" />
                    Record First Memory
                  </Link>
                  <Link to="/record?tab=upload" className="btn-outline">
                    <Upload className="h-4 w-4" />
                    Upload Audio File
                  </Link>
                </div>
              </div>
            </div>
          )}

          {!loading && !error && memories.length > 0 && leadMemory && (
            <div className="grid gap-8 lg:grid-cols-12">
              {/* Featured Lead Memory Dispatch */}
              <div className="lg:col-span-5">
                <article className="memoir-sheet flex h-full flex-col justify-between overflow-hidden">
                  <div className="band-walnut space-y-4 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ArchiveLabel tone="dark">Latest Folio</ArchiveLabel>
                      <span className="font-sans text-xs tabular-nums text-brass-soft">
                        {formatDuration(leadMemory.duration_seconds)}
                      </span>
                    </div>
                    <h3 className="font-serif text-3xl font-semibold leading-tight text-warmwhite">
                      {leadMemory.title}
                    </h3>
                    {(leadMemory.family_member_name || leadMemory.relationship) && (
                      <p className="font-hand text-lg text-brass-soft">
                        {[leadMemory.family_member_name, leadMemory.relationship]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex-1 space-y-5 p-6">
                    <div className="flex flex-wrap gap-2">
                      <ArchiveLabel tone="paper">
                        {getLanguageLabel(leadMemory.detected_language || leadMemory.spoken_language)}
                      </ArchiveLabel>
                      {leadMemory.topics.slice(0, 3).map((topic) => (
                        <ArchiveLabel key={topic} tone="brass">
                          {topic}
                        </ArchiveLabel>
                      ))}
                    </div>

                    {leadExcerpt ? (
                      <StoryQuote quote={leadExcerpt} />
                    ) : (
                      <p className="text-sm leading-relaxed text-ink-muted">
                        Original voice clip preserved safely. Open the folio to transcribe via Saaras or enrich chapters with Sarvam 105B.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-warmborder bg-ivory/60 px-6 py-4">
                    <Link to={`/memories/${leadMemory.id}`} className="btn-forest flex-1">
                      <BookOpen className="h-4 w-4 text-brass" aria-hidden="true" />
                      Open Story Memoir
                    </Link>
                    <Link to={`/voice-bridge/${leadMemory.id}`} className="btn-outline">
                      <Languages className="h-4 w-4" aria-hidden="true" />
                      Voice Bridge
                    </Link>
                  </div>
                </article>
              </div>

              {/* Chronological Editorial Timeline */}
              <div className="lg:col-span-7">
                <MemoryTimeline memories={memories} maxItems={5} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Band 4: Deep Forest Call Family More Closing Section */}
      <section className="band-forest archive-grain border-t border-brass/30 py-14 sm:py-16">
        <div className="archive-container relative z-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <ArchiveLabel tone="dark">Call Family More · Track 06</ArchiveLabel>
            <h2 className="font-serif text-3xl font-semibold text-warmwhite sm:text-4xl">
              Technology fades into the background. Only the voice you love remains.
            </h2>
            <p className="text-sm leading-relaxed text-ivory/85 sm:text-base">
              Keep your recordings private, honor explicit voice consent before dubbing, and step into every weekend call ready to listen deeper.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/call-companion" className="btn-brass">
              <PhoneCall className="h-4 w-4" />
              Open Your Call Companion
            </Link>
            <Link to="/privacy" className="btn-outline-light">
              Review Privacy Ledger
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
