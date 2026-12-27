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
    <div className="relative pl-6 sm:pl-7">
      <div
        className="absolute bottom-2 left-2 top-2 w-px bg-[#D9D5CA] sm:left-2.5"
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
                className={`absolute -left-[22px] top-6 h-2.5 w-2.5 rounded-full border-2 border-[#F3F0E9] sm:-left-[23px] ${
                  isComplete
                    ? 'bg-[#35483A]'
                    : isTranscribed
                      ? 'bg-[#414B3B]'
                      : isFailed
                        ? 'bg-[#A66D53]'
                        : 'bg-[#A38B62]'
                }`}
                aria-hidden="true"
              />

              <Link
                to={`/memories/${memory.id}`}
                className="group paper-sheet block p-5 transition duration-150 hover:border-[#A38B62]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-[#77786E]">
                      {formatDateLabel(memory.created_at)}
                    </span>
                    <ArchiveLabel tone="muted">
                      {getLanguageLabel(memory.detected_language || memory.spoken_language)}
                    </ArchiveLabel>
                    <ArchiveLabel
                      tone={isComplete ? 'forest' : isFailed ? 'terracotta' : 'brass'}
                    >
                      {isComplete
                        ? 'Story ready'
                        : isTranscribed
                          ? 'Transcribed'
                          : isFailed
                            ? 'Needs retry'
                            : 'Recording preserved'}
                    </ArchiveLabel>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs tabular-nums text-[#77786E]">
                    <Clock className="h-3.5 w-3.5 text-[#A38B62]" aria-hidden="true" />
                    {formatDuration(memory.duration_seconds)}
                  </span>
                </div>

                <h3 className="mt-2.5 break-words font-editorial text-xl text-[#292D28] transition-colors group-hover:text-[#35483A]">
                  {memory.title}
                </h3>

                {(memory.family_member_name || memory.relationship) && (
                  <p className="mt-0.5 text-xs text-[#77786E]">
                    {[memory.family_member_name, memory.relationship].filter(Boolean).join(' · ')}
                  </p>
                )}

                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#77786E]">
                  {memory.short_summary ||
                    memory.edited_transcript ||
                    memory.transcript ||
                    'Original recording preserved securely in the archive.'}
                </p>

                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#35483A] group-hover:underline">
                  Read memory <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
