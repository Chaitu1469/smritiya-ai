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

function formatDateLabel(iso: string): string {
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
        className="absolute bottom-2 left-2 top-2 w-px bg-gradient-to-b from-[#8B7CFF] via-[#243047] to-transparent sm:left-3"
        aria-hidden="true"
      />

      <ol className="space-y-4">
        {items.map((memory) => {
          const isComplete = memory.intelligence_status === 'completed'
          const isTranscribed = memory.transcription_status === 'completed'
          const isFailed =
            memory.transcription_status === 'failed' || memory.intelligence_status === 'failed'

          return (
            <li key={memory.id} className="relative">
              <span
                className={`absolute -left-[22px] top-6 flex h-3 w-3 items-center justify-center rounded-full border-2 border-[#080B12] sm:-left-[26px] ${
                  isComplete
                    ? 'bg-[#4DD4A5]'
                    : isTranscribed
                      ? 'bg-[#46D9C6]'
                      : isFailed
                        ? 'bg-[#FF6B75]'
                        : 'bg-[#8B7CFF]'
                }`}
                aria-hidden="true"
              />

              <Link
                to={`/memories/${memory.id}`}
                className="group block rounded-xl border border-[#243047] bg-[#121A29] p-5 transition duration-200 hover:-translate-y-0.5 motion-reduce:transform-none hover:border-[#8B7CFF]/60 hover:bg-[#182235]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-data text-xs font-medium text-[#9AA7BA]">
                      {formatDateLabel(memory.created_at)}
                    </span>
                    <ArchiveLabel tone="muted">
                      {getLanguageLabel(memory.detected_language || memory.spoken_language)}
                    </ArchiveLabel>
                    <ArchiveLabel
                      tone={isComplete ? 'emerald' : isFailed ? 'danger' : 'accent'}
                    >
                      {isComplete
                        ? 'Analysis Ready'
                        : isTranscribed
                          ? 'Transcribed'
                          : isFailed
                            ? 'Needs Retry'
                            : 'Audio Stored'}
                    </ArchiveLabel>
                  </div>

                  <span className="inline-flex items-center gap-1.5 font-mono-data text-xs text-[#9AA7BA]">
                    <Clock className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                    {formatDuration(memory.duration_seconds)}
                  </span>
                </div>

                <h3 className="mt-2.5 break-words font-display text-xl font-semibold text-[#F4F6FC] transition-colors group-hover:text-[#A5F3E5]">
                  {memory.title}
                </h3>

                {(memory.family_member_name || memory.relationship) && (
                  <p className="mt-1 font-sans text-xs font-medium text-[#9AA7BA]">
                    {[memory.family_member_name, memory.relationship].filter(Boolean).join(' · ')}
                  </p>
                )}

                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#9AA7BA]">
                  {memory.short_summary ||
                    memory.edited_transcript ||
                    memory.transcript ||
                    'Original recording preserved securely in the vault. Open to run Saaras transcription.'}
                </p>

                <span className="mt-3 inline-flex items-center gap-1.5 font-mono-data text-xs font-medium uppercase tracking-[0.12em] text-[#8B7CFF] group-hover:text-[#A5F3E5]">
                  Inspect record <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
