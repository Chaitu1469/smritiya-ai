import { Link } from 'react-router-dom'
import { ArrowRight, Clock } from 'lucide-react'
import type { Memory } from '../../types'
import { formatDuration } from '../../lib/audioRecorder'
import { getLanguageLabel } from '../../lib/languages'
import { ArchiveLabel } from './ArchiveLabel'

interface MemoryTimelineProps {
  memories: Memory[]
  maxItems?: number
}

function formatArchiveDate(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return iso
  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function MemoryTimeline({ memories, maxItems = 6 }: MemoryTimelineProps) {
  if (memories.length === 0) return null

  const items = memories.slice(0, maxItems)

  return (
    <div className="relative pl-6 sm:pl-8">
      <div
        className="absolute bottom-2 left-2 top-2 w-px bg-gradient-to-b from-brass via-warmborder to-transparent sm:left-3"
        aria-hidden="true"
      />

      <ol className="space-y-5">
        {items.map((memory) => {
          const isComplete = memory.intelligence_status === 'completed'
          const isTranscribed = memory.transcription_status === 'completed'
          const isFailed =
            memory.transcription_status === 'failed' || memory.intelligence_status === 'failed'

          return (
            <li key={memory.id} className="relative">
              <span
                className={`absolute -left-[22px] top-6 flex h-3 w-3 items-center justify-center rounded-full border-2 border-paper shadow-soft sm:-left-[26px] ${
                  isComplete
                    ? 'bg-deepforest'
                    : isTranscribed
                      ? 'bg-brass'
                      : isFailed
                        ? 'bg-burgundy'
                        : 'bg-terracotta'
                }`}
                aria-hidden="true"
              />

              <Link
                to={`/memories/${memory.id}`}
                className="group block rounded-md border border-warmborder bg-paper p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-brass-dark hover:shadow-memoir"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-sans text-xs font-semibold uppercase tracking-[0.14em] tabular-nums text-walnut">
                      {formatArchiveDate(memory.created_at)}
                    </span>
                    <ArchiveLabel tone="paper">
                      {getLanguageLabel(memory.detected_language || memory.spoken_language)}
                    </ArchiveLabel>
                    <ArchiveLabel
                      tone={isComplete ? 'olive' : isFailed ? 'burgundy' : 'brass'}
                    >
                      {isComplete
                        ? 'Memoir Ready'
                        : isTranscribed
                          ? 'Transcribed'
                          : isFailed
                            ? 'Needs Retry'
                            : 'Audio Preserved'}
                    </ArchiveLabel>
                  </div>

                  <span className="inline-flex items-center gap-1.5 font-sans text-xs tabular-nums text-ink-muted">
                    <Clock className="h-3.5 w-3.5 text-brass-dark" />
                    {formatDuration(memory.duration_seconds)}
                  </span>
                </div>

                <h3 className="mt-2.5 break-words font-serif text-2xl font-semibold text-ink transition-colors group-hover:text-terracotta-dark">
                  {memory.title}
                </h3>

                {(memory.family_member_name || memory.relationship) && (
                  <p className="mt-0.5 font-hand text-base text-walnut">
                    {[memory.family_member_name, memory.relationship].filter(Boolean).join(' · ')}
                  </p>
                )}

                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                  {memory.short_summary ||
                    memory.edited_transcript ||
                    memory.transcript ||
                    'Original recording preserved in your private archive. Open to run Saaras transcription.'}
                </p>

                <span className="mt-3 inline-flex items-center gap-1.5 font-sans text-xs font-medium uppercase tracking-[0.12em] text-terracotta-dark group-hover:underline">
                  Open folio <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
