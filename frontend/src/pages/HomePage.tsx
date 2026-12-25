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
    <div className="space-y-10">
      <StatusBanner capabilities={capabilities} />

      <section className="relative overflow-hidden rounded-3xl border border-sand bg-gradient-to-br from-cream via-ivory to-terracotta-soft/45 p-7 shadow-card sm:p-10">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-terracotta/25 bg-white/85 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-terracotta-dark">
            Resolution 06 · Call Family More
          </span>

          <h1 className="font-serif text-3xl font-semibold leading-tight text-espresso sm:text-5xl">
            Every Voice Holds a Memory.
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-umber sm:text-lg">
            Preserve the stories, voices, and moments that bring your family closer. Record a loved one&apos;s story in their language, understand every chapter across generations, and step into your next phone call with thoughtful questions.
          </p>

          <p className="text-sm font-semibold text-forest">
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
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-espresso">
              Recent Family Memories
            </h2>
            <p className="text-sm text-umber">
              Live memories stored in your private vault and their real processing state.
            </p>
          </div>
          {memories.length > 0 && (
            <Link
              to="/vault"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-terracotta-dark hover:underline"
            >
              Open full vault ({memories.length})
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {loading && (
          <div className="smritiya-surface p-8 text-center text-sm text-umber">
            Loading your family memories...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-terracotta/40 bg-terracotta-soft p-5 text-sm text-terracotta-dark">
            {error}
          </div>
        )}

        {!loading && !error && memories.length === 0 && (
          <div className="smritiya-surface flex flex-col items-center justify-center gap-4 p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-terracotta-soft text-terracotta-dark">
              <Mic className="h-6 w-6" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="font-serif text-xl font-semibold text-espresso">
                Your family vault is ready for its first story
              </h3>
              <p className="text-sm text-umber">
                Record a short story from a parent, grandparent, or friend—or upload an existing permitted audio clip to transcribe and preserve it.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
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
        )}

        {!loading && !error && memories.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {memories.slice(0, 6).map((m) => (
              <Link
                key={m.id}
                to={`/memories/${m.id}`}
                className="smritiya-card group flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-terracotta/40"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-cream px-2.5 py-1 text-xs font-semibold text-umber">
                      {getLanguageLabel(m.detected_language || m.spoken_language)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        m.intelligence_status === 'completed'
                          ? 'bg-forest-soft text-forest'
                          : m.transcription_status === 'failed' || m.intelligence_status === 'failed'
                            ? 'bg-terracotta-soft text-terracotta-dark'
                            : 'bg-cream text-umber'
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
                    <h3 className="font-serif text-lg font-semibold text-espresso group-hover:text-terracotta-dark">
                      {m.title}
                    </h3>
                    {(m.family_member_name || m.relationship) && (
                      <p className="mt-0.5 text-xs font-medium text-umber">
                        {[m.family_member_name, m.relationship].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <p className="line-clamp-3 text-sm leading-relaxed text-umber">
                    {m.short_summary ||
                      m.edited_transcript ||
                      m.transcript ||
                      'Original recording preserved. Open memory to run Saaras transcription or edit notes.'}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-sand/70 pt-3 text-xs text-umber">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDuration(m.duration_seconds)}
                  </span>
                  <span className="font-semibold text-terracotta-dark">Open memory →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
