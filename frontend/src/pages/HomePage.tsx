import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Clock, Mic, PhoneCall, Upload } from 'lucide-react'
import { fetchMemories } from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Memory } from '../types'
import { StatusBanner } from '../components/StatusBanner'

interface HomePageProps {
  capabilities: CapabilitiesStatus | null
}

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

  return (
    <div className="space-y-12">
      <StatusBanner capabilities={capabilities} />

      {/* Editorial Dark Walnut Exhibition Hero */}
      <section className="exhibition-panel overflow-hidden p-7 sm:p-10 lg:p-12">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="space-y-2">
              <p className="font-sans text-xs font-medium uppercase tracking-[0.22em] text-gold">
                ✦ Some memories deserve to live forever ✦
              </p>
              <h1 className="font-serif text-4xl font-semibold leading-[1.06] text-paper sm:text-5xl lg:text-[3.35rem]">
                Every Voice Holds a Memory.
              </h1>
            </div>

            <p className="max-w-xl text-base leading-relaxed text-antique/95 sm:text-lg">
              Preserve the stories, voices, and moments that bring your family closer—recorded like heirloom letters, understood across generations, and carried into every call home.
            </p>

            <p className="border-l-2 border-gold/60 pl-4 font-serif text-lg italic text-gold-soft">
              Preserve their stories. Understand their voices. Stay closer.
            </p>

            {/* Primary & Secondary Editorial Hierarchy */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link to="/record" className="btn-primary">
                <Mic className="h-4 w-4" />
                Record a Memory
              </Link>
              <Link to="/vault" className="btn-outline-light">
                <BookOpen className="h-4 w-4 text-gold" />
                Explore Family Memories
              </Link>
            </div>
          </div>

          {/* Layered Archival Exhibition Collage */}
          <div className="lg:col-span-6">
            <div className="grid gap-4 sm:grid-cols-12 sm:items-start">
              <div className="sm:col-span-12">
                <div className="archival-photo-frame group">
                  <div className="relative overflow-hidden rounded-[2px]">
                    <img
                      src="/assets/heirloom-grandfather.jpg"
                      alt="Grandfather sharing stories with his granddaughter on a warm verandah"
                      className="archival-photo-img aspect-[16/10] group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-walnut/35 via-transparent to-transparent" />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between px-1">
                    <span className="font-hand text-base text-espresso">
                      Stories told on the afternoon verandah
                    </span>
                    <span className="font-sans text-[11px] uppercase tracking-widest text-sepia">
                      Plate I · Archive
                    </span>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-6">
                <div className="archival-photo-frame group">
                  <img
                    src="/assets/heirloom-gathering.jpg"
                    alt="Three generations gathered together sharing tea and stories"
                    className="archival-photo-img aspect-[4/3] rounded-[2px] group-hover:scale-[1.02]"
                  />
                  <p className="mt-2 font-hand text-sm text-sepia">
                    Three generations together
                  </p>
                </div>
              </div>

              <div className="sm:col-span-6">
                <div className="archival-photo-frame group">
                  <img
                    src="/assets/heirloom-album.jpg"
                    alt="Open linen family memory album with handwritten letters and fountain pen"
                    className="archival-photo-img aspect-[4/3] rounded-[2px] group-hover:scale-[1.02]"
                  />
                  <p className="mt-2 font-hand text-sm text-sepia">
                    Kept like handwritten letters
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Archival Doorways — Smooth Visual Transition Band */}
      <section className="antique-folio grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <Link
          to="/record?tab=upload"
          className="group flex items-center justify-between gap-4 rounded-xl border border-warmborder bg-paper p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-copper"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-copper/30 bg-copper-soft text-copper-dark">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif text-xl font-semibold text-ink group-hover:text-copper-dark">
                Upload Audio
              </span>
              <p className="mt-0.5 font-sans text-xs leading-relaxed text-sepia">
                Archive existing voice notes or cherished recordings from family members.
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-sepia transition-transform group-hover:translate-x-1 group-hover:text-copper-dark" />
        </Link>

        <Link
          to="/call-companion"
          className="group flex items-center justify-between gap-4 rounded-xl border border-warmborder bg-paper p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-olive"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-olive/35 bg-olive-soft text-olive-dark">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif text-xl font-semibold text-ink group-hover:text-olive-dark">
                Prepare for a Family Call
              </span>
              <p className="mt-0.5 font-sans text-xs leading-relaxed text-sepia">
                Turn saved family stories into warm conversation prompts before you dial.
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-sepia transition-transform group-hover:translate-x-1 group-hover:text-olive-dark" />
        </Link>
      </section>

      <div className="heirloom-divider font-sans text-xs uppercase tracking-[0.22em]">
        <span>✦ Family Memory Archive ✦</span>
      </div>

      {/* Live Preserved Memories Section */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-3xl font-semibold text-ink">
              Recent Family Memories
            </h2>
            <p className="text-sm text-sepia">
              Live memories stored in your private archive and their actual processing state.
            </p>
          </div>
          {memories.length > 0 && (
            <Link
              to="/vault"
              className="inline-flex items-center gap-1.5 font-sans text-sm font-medium text-burgundy hover:text-copper-dark hover:underline"
            >
              Open full vault ({memories.length})
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {loading && (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading family memories">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="memoir-sheet space-y-3 p-6">
                <div className="skeleton-warm h-4 w-24 rounded" />
                <div className="skeleton-warm h-6 w-3/4 rounded" />
                <div className="skeleton-warm h-16 w-full rounded" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-burgundy/40 bg-burgundy-soft p-5 font-sans text-sm text-burgundy-dark">
            {error}
          </div>
        )}

        {!loading && !error && memories.length === 0 && (
          <div className="correspondence-paper grid items-center gap-8 p-8 sm:p-10 md:grid-cols-12">
            <div className="mx-auto w-full max-w-xs md:col-span-5">
              <div className="archival-photo-frame">
                <img
                  src="/assets/heirloom-album.jpg"
                  alt="Open heirloom album ready for your first family story"
                  className="archival-photo-img aspect-[4/3] rounded-[2px]"
                />
                <p className="mt-2 text-center font-hand text-base text-sepia">
                  Page one awaits your family&apos;s voice
                </p>
              </div>
            </div>

            <div className="space-y-4 text-center md:col-span-7 md:text-left">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-copper/35 bg-copper-soft text-copper-dark">
                <Mic className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <h3 className="font-serif text-3xl font-semibold text-ink">
                  Your family vault is ready for its first story
                </h3>
                <p className="text-sm leading-relaxed text-sepia">
                  Record a short story from a parent, grandparent, or friend—or upload an existing permitted audio clip to transcribe and preserve it like a treasured keepsake.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 md:justify-start">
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

        {!loading && !error && memories.length > 0 && (
          <div className="grid gap-5 md:grid-cols-12">
            {memories.slice(0, 6).map((m, idx) => {
              const isLead = idx === 0
              return (
                <Link
                  key={m.id}
                  to={`/memories/${m.id}`}
                  className={`memoir-sheet group flex flex-col justify-between overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:border-gold ${
                    isLead ? 'md:col-span-12 lg:col-span-7' : 'md:col-span-6 lg:col-span-5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-warmborder/80 bg-antique/55 px-5 py-3">
                    <span className="font-sans text-xs font-medium text-espresso">
                      {getLanguageLabel(m.detected_language || m.spoken_language)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-sans text-[11px] font-medium ${
                        m.intelligence_status === 'completed'
                          ? 'bg-olive-soft text-olive-dark'
                          : m.transcription_status === 'failed' || m.intelligence_status === 'failed'
                            ? 'bg-burgundy-soft text-burgundy-dark'
                            : 'bg-paper text-sepia border border-warmborder'
                      }`}
                    >
                      {m.intelligence_status === 'completed'
                        ? 'Story Ready'
                        : m.transcription_status === 'completed'
                          ? 'Transcribed'
                          : m.transcription_status === 'failed'
                            ? 'Needs Retry'
                            : 'Audio Saved'}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2.5 p-5">
                    <div>
                      <h3 className={`font-serif font-semibold text-ink group-hover:text-copper-dark ${isLead ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>
                        {m.title}
                      </h3>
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
                        'Original recording preserved. Open memory to run Saaras transcription or edit notes.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-warmborder/70 px-5 py-3 font-sans text-xs text-sepia">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-gold-dark" />
                      {formatDuration(m.duration_seconds)}
                    </span>
                    <span className="font-medium text-copper-dark">Read memory →</span>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
