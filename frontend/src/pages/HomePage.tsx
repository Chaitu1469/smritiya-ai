import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Mic, PhoneCall, Upload, Clock } from 'lucide-react'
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

      <section className="album-book-cover overflow-hidden p-7 sm:p-10 lg:p-12">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-card px-3.5 py-1 font-sans text-xs font-medium uppercase tracking-widest text-walnut">
              ✦ Family Memory Book · Resolution 06
            </span>

            <h1 className="font-serif text-4xl font-semibold leading-[1.1] text-ink sm:text-5xl">
              Every Voice Holds a Memory.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-sepia sm:text-lg">
              Preserve the stories, voices, and moments that bring your family closer. Record a loved one&apos;s story in their language, keep their words like treasured letters, and step into your next phone call with thoughtful questions.
            </p>

            <p className="font-serif text-lg italic font-medium text-olive-dark">
              Preserve their stories. Understand their voices. Stay closer.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/record" className="btn-primary">
                <Mic className="h-4 w-4" />
                Record a Memory
              </Link>
              <Link to="/record?tab=upload" className="btn-outline">
                <Upload className="h-4 w-4" />
                Upload Audio
              </Link>
              <Link to="/vault" className="btn-outline">
                <BookOpen className="h-4 w-4" />
                Explore Family Memories
              </Link>
              <Link to="/call-companion" className="btn-secondary">
                <PhoneCall className="h-4 w-4" />
                Prepare for a Family Call
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md lg:col-span-5">
            <div className="vintage-photo-frame rotate-[-1.25deg] transition hover:rotate-0">
              <img
                src="/assets/heirloom-grandfather.jpg"
                alt="Grandfather sharing stories with his granddaughter on a warm verandah"
                className="vintage-photo-img aspect-[4/3] rounded-[2px]"
              />
              <div className="mt-2.5 flex items-center justify-between px-1">
                <span className="font-hand text-base text-walnut">
                  Stories told on the afternoon verandah
                </span>
                <span className="font-sans text-[11px] uppercase tracking-wider text-sepia">
                  Family Archive
                </span>
              </div>
            </div>

            <div className="vintage-photo-frame mt-4 ml-auto w-60 rotate-[1.5deg] transition hover:rotate-0 sm:mt-4 sm:mr-1">
              <img
                src="/assets/heirloom-album.jpg"
                alt="Antique family memory book with sepia photographs and fountain pen"
                className="vintage-photo-img aspect-[16/10] rounded-[2px]"
              />
              <p className="mt-1.5 text-center font-hand text-sm text-sepia">
                Handwritten notes &amp; voices saved for tomorrow
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="heirloom-divider font-sans text-xs uppercase tracking-[0.2em]">
        <span>✦ Family Archive ✦</span>
      </div>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-3xl font-semibold text-ink">
              Recent Family Memories
            </h2>
            <p className="text-sm text-sepia">
              Live memories stored in your private album and their actual processing state.
            </p>
          </div>
          {memories.length > 0 && (
            <Link
              to="/vault"
              className="inline-flex items-center gap-1.5 font-sans text-sm font-medium text-terracotta-dark hover:underline"
            >
              Open full vault ({memories.length})
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {loading && (
          <div className="smritiya-surface p-8 text-center font-sans text-sm text-sepia">
            Opening your family memory album...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-terracotta/45 bg-terracotta-soft p-5 font-sans text-sm text-terracotta-dark">
            {error}
          </div>
        )}

        {!loading && !error && memories.length === 0 && (
          <div className="letter-paper grid items-center gap-8 p-8 sm:p-10 md:grid-cols-12">
            <div className="mx-auto w-full max-w-xs md:col-span-5">
              <div className="vintage-photo-frame rotate-[-1.5deg]">
                <img
                  src="/assets/heirloom-album.jpg"
                  alt="Open blank heirloom family album awaiting its first memory"
                  className="vintage-photo-img aspect-[4/3] rounded-[2px]"
                />
                <p className="mt-2 text-center font-hand text-base text-sepia">
                  Page one of your family archive
                </p>
              </div>
            </div>

            <div className="space-y-4 text-center md:col-span-7 md:text-left">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-terracotta/30 bg-terracotta-soft text-terracotta-dark">
                <Mic className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <h3 className="font-serif text-2xl font-semibold text-ink">
                  Your family vault is ready for its first story
                </h3>
                <p className="text-sm leading-relaxed text-sepia">
                  Record a short story from a parent, grandparent, or friend—or upload an existing permitted audio clip to transcribe and preserve it like a handwritten letter.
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
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {memories.slice(0, 6).map((m) => (
              <Link
                key={m.id}
                to={`/memories/${m.id}`}
                className="smritiya-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-gold"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-warmborder/60 pb-2.5">
                    <span className="rounded border border-warmborder bg-paper px-2.5 py-0.5 font-sans text-xs font-medium text-sepia">
                      {getLanguageLabel(m.detected_language || m.spoken_language)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-sans text-[11px] font-medium ${
                        m.intelligence_status === 'completed'
                          ? 'bg-olive-soft text-olive-dark'
                          : m.transcription_status === 'failed' || m.intelligence_status === 'failed'
                            ? 'bg-terracotta-soft text-terracotta-dark'
                            : 'bg-aged text-sepia'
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

                  <div>
                    <h3 className="font-serif text-xl font-semibold text-ink group-hover:text-terracotta-dark">
                      {m.title}
                    </h3>
                    {(m.family_member_name || m.relationship) && (
                      <p className="mt-0.5 font-hand text-base text-walnut">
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

                <div className="mt-4 flex items-center justify-between border-t border-warmborder/70 pt-3 font-sans text-xs text-sepia">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-gold-dark" />
                    {formatDuration(m.duration_seconds)}
                  </span>
                  <span className="font-medium text-terracotta-dark">Open memory →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
