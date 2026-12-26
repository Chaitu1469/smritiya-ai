import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Hand,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { buildConversationWsUrl, fetchCompanion } from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import { getLanguageLabel, SUPPORTED_LANGUAGES } from '../lib/languages'
import {
  RealtimePcmPlayer,
  startPcmMicStreamer,
  type ActivePcmMicStreamer,
} from '../lib/realtimeAudio'
import type { Companion } from '../types'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

type CallState =
  | 'connecting'
  | 'waiting_permission'
  | 'listening'
  | 'transcribing'
  | 'understanding'
  | 'retrieving_memories'
  | 'generating_response'
  | 'generating_cloned_speech'
  | 'playing_audio'
  | 'interrupted'
  | 'reconnecting'
  | 'ended'
  | 'error'

interface LiveFeedEntry {
  id: string
  role: 'user' | 'companion' | 'system'
  text: string
  provider?: string
  language?: string
}

interface RetrievedCitation {
  id: string
  title: string
  category: string
  provenance: string
}

interface TurnMetrics {
  stt_latency_ms: number | null
  retrieval_ms: number | null
  llm_first_token_ms: number | null
  first_audio_ms: number | null
  total_turn_ms: number | null
  evidence_score: number | null
  evidence_sufficient: boolean
}

const STATE_LABELS: Record<CallState, string> = {
  connecting: 'Connecting to Sarvam Voice Pipeline...',
  waiting_permission: 'Waiting for Microphone Permission',
  listening: 'Listening (Turn-Based Streaming)',
  transcribing: 'Transcribing Speech (Saaras v4)',
  understanding: 'Understanding Context',
  retrieving_memories: 'Retrieving Isolated Family Memories',
  generating_response: 'Composing Grounded Reply (Sarvam 105B Conversations)',
  generating_cloned_speech: 'Synthesizing Speech',
  playing_audio: 'Playing AI-Generated Audio',
  interrupted: 'Interrupted — Listening',
  reconnecting: 'Reconnecting WebSocket...',
  ended: 'Conversation Ended',
  error: 'Setup Required / Error',
}

export function LiveCallPage() {
  const { companionId } = useParams<{ companionId: string }>()
  const navigate = useNavigate()

  const [companion, setCompanion] = useState<Companion | null>(null)
  const [conversationId, setConversationId] = useState('')
  const [callState, setCallState] = useState<CallState>('connecting')
  const [selectedLang, setSelectedLang] = useState('te-IN')
  const [responseLength, setResponseLength] = useState<'concise' | 'balanced' | 'detailed'>('balanced')
  const [autoVadEnabled, setAutoVadEnabled] = useState(true)
  const [autoBargeInEnabled, setAutoBargeInEnabled] = useState(true)
  const [micMuted, setMicMuted] = useState(false)
  const [speakerMuted, setSpeakerMuted] = useState(false)
  const [retainAudio, setRetainAudio] = useState(true)
  const [retainTranscript, setRetainTranscript] = useState(true)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [waveBars, setWaveBars] = useState<number[]>(Array(24).fill(0.18))
  const [audioEngine, setAudioEngine] = useState<'audioworklet' | 'scriptprocessor' | 'none'>('none')
  const [sessionSeed, setSessionSeed] = useState(0)

  const [partialText, setPartialText] = useState('')
  const [streamingReply, setStreamingReply] = useState('')
  const [feed, setFeed] = useState<LiveFeedEntry[]>([])
  const [citations, setCitations] = useState<RetrievedCitation[]>([])
  const [lastMetrics, setLastMetrics] = useState<TurnMetrics | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [typedInput, setTypedInput] = useState('')

  const wsRef = useRef<WebSocket | null>(null)
  const micRef = useRef<ActivePcmMicStreamer | null>(null)
  const playerRef = useRef<RealtimePcmPlayer | null>(null)
  const timerRef = useRef<number | null>(null)
  const callStateRef = useRef<CallState>('connecting')
  const autoVadRef = useRef(true)
  const autoBargeInRef = useRef(true)

  useEffect(() => {
    callStateRef.current = callState
  }, [callState])

  useEffect(() => {
    autoVadRef.current = autoVadEnabled
  }, [autoVadEnabled])

  useEffect(() => {
    autoBargeInRef.current = autoBargeInEnabled
  }, [autoBargeInEnabled])

  useEffect(() => {
    let active = true
    if (!companionId) return
    fetchCompanion(companionId)
      .then((c) => {
        if (!active) return
        setCompanion(c)
        setSelectedLang(c.preferred_language || 'te-IN')
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to load companion profile.')
          setCallState('error')
        }
      })
    return () => {
      active = false
    }
  }, [companionId])

  const cleanupMediaAndSocket = async () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (micRef.current) {
      await micRef.current.stop()
      micRef.current = null
    }
    if (playerRef.current) {
      await playerRef.current.close()
      playerRef.current = null
    }
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'end' }))
      }
      wsRef.current.close()
      wsRef.current = null
    }
  }

  useEffect(() => {
    if (!companionId || !companion) return
    let mounted = true
    setCallState('connecting')
    setErrorMessage('')

    const player = new RealtimePcmPlayer()
    playerRef.current = player

    const ws = new WebSocket(buildConversationWsUrl(companionId))
    wsRef.current = ws

    ws.onopen = async () => {
      if (!mounted) return
      ws.send(
        JSON.stringify({
          type: 'start',
          language_code: companion.preferred_language || 'te-IN',
          response_length: responseLength,
          retain_audio: retainAudio,
          retain_transcript: retainTranscript,
        }),
      )
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1)
      }, 1000)

      setCallState('waiting_permission')
      try {
        const mic = await startPcmMicStreamer({
          onPcmBase64: (pcmB64) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'audio_input', audio: pcmB64 }))
            }
          },
          onLevel: (lvl) => {
            setWaveBars((prev) => [...prev.slice(1), Math.max(0.14, lvl)])
          },
          onSpeechStart: () => {
            if (
              autoBargeInRef.current &&
              callStateRef.current === 'playing_audio' &&
              ws.readyState === WebSocket.OPEN
            ) {
              player.interrupt()
              ws.send(JSON.stringify({ type: 'interrupt' }))
            }
          },
          onSpeechEnd: () => {
            if (
              autoVadRef.current &&
              callStateRef.current === 'listening' &&
              ws.readyState === WebSocket.OPEN
            ) {
              ws.send(JSON.stringify({ type: 'speech_end' }))
            }
          },
        })
        if (!mounted) {
          await mic.stop()
          return
        }
        micRef.current = mic
        setAudioEngine(mic.engine)
      } catch (micErr) {
        setErrorMessage(
          micErr instanceof Error
            ? `${micErr.message} You can still use the accessible text input below.`
            : 'Microphone access unavailable. Use text input below.',
        )
      }
    }

    ws.onmessage = (event) => {
      if (!mounted) return
      try {
        const payload = JSON.parse(event.data as string) as Record<string, unknown>
        const t = String(payload.type || '')

        if (t === 'session.ready') {
          setConversationId(String(payload.conversation_id || ''))
          const st = String(payload.state || 'listening') as CallState
          setCallState(st)
        } else if (t === 'state') {
          setCallState(String(payload.state || 'listening') as CallState)
        } else if (t === 'transcript.partial') {
          setPartialText(String(payload.text || ''))
        } else if (t === 'transcript.final') {
          const finalTxt = String(payload.text || '')
          setPartialText('')
          if (finalTxt) {
            setFeed((prev) => [
              ...prev,
              {
                id: `${Date.now()}-u`,
                role: 'user',
                text: finalTxt,
                language: String(payload.language || ''),
              },
            ])
          }
        } else if (t === 'memories.retrieved') {
          setCitations((payload.items as RetrievedCitation[]) || [])
        } else if (t === 'assistant.delta') {
          setStreamingReply((prev) => prev + String(payload.text || ''))
        } else if (t === 'audio.chunk') {
          setCallState('playing_audio')
          const level = player.enqueuePcmBase64(
            String(payload.pcm_b64 || ''),
            Number(payload.sample_rate || 22050),
          )
          setWaveBars((prev) => [...prev.slice(1), Math.max(0.18, level)])
        } else if (t === 'interrupted') {
          player.interrupt()
          setStreamingReply('')
          setCallState('interrupted')
        } else if (t === 'turn.metrics') {
          setLastMetrics({
            stt_latency_ms: (payload.stt_latency_ms as number | null) ?? null,
            retrieval_ms: (payload.retrieval_ms as number | null) ?? null,
            llm_first_token_ms: (payload.llm_first_token_ms as number | null) ?? null,
            first_audio_ms: (payload.first_audio_ms as number | null) ?? null,
            total_turn_ms: (payload.total_turn_ms as number | null) ?? null,
            evidence_score: (payload.evidence_score as number | null) ?? null,
            evidence_sufficient: Boolean(payload.evidence_sufficient ?? true),
          })
        } else if (t === 'turn.complete') {
          const turn = payload.assistant_turn as { id?: string; text?: string; audio_provider?: string } | undefined
          if (turn?.text) {
            setFeed((prev) => [
              ...prev,
              {
                id: turn.id || `${Date.now()}-a`,
                role: 'companion',
                text: turn.text || '',
                provider: turn.audio_provider,
              },
            ])
          }
          setStreamingReply('')
        } else if (t === 'error') {
          setErrorMessage(String(payload.message || 'Voice call error'))
          if (payload.recoverable === false) {
            setCallState('error')
          }
        }
      } catch {
        // Ignore non-JSON frames
      }
    }

    ws.onerror = () => {
      if (mounted) {
        setErrorMessage('WebSocket connection lost. Check backend server availability.')
        setCallState('error')
      }
    }

    ws.onclose = () => {
      if (mounted) {
        setCallState((prev) => (prev === 'error' ? 'error' : 'ended'))
      }
    }

    return () => {
      mounted = false
      void cleanupMediaAndSocket()
    }
  }, [companionId, companion?.id, sessionSeed])

  const handleToggleMic = () => {
    const next = !micMuted
    setMicMuted(next)
    micRef.current?.setMuted(next)
  }

  const handleToggleSpeaker = () => {
    const next = !speakerMuted
    setSpeakerMuted(next)
    playerRef.current?.setSpeakerMuted(next)
  }

  const handleInterrupt = () => {
    playerRef.current?.interrupt()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'interrupt' }))
    }
  }

  const handleFlushSpeech = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'speech_end' }))
    }
  }

  const handleSendTextTurn = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = typedInput.trim()
    if (!clean) return
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMessage('WebSocket is not open right now.')
      return
    }
    setFeed((prev) => [...prev, { id: `${Date.now()}-tu`, role: 'user', text: clean }])
    wsRef.current.send(
      JSON.stringify({
        type: 'text_turn',
        text: clean,
        language_code: selectedLang,
        response_length: responseLength,
      }),
    )
    setTypedInput('')
  }

  const handleLanguageOrLengthUpdate = (nextLang: string, nextLen: 'concise' | 'balanced' | 'detailed') => {
    setSelectedLang(nextLang)
    setResponseLength(nextLen)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'config',
          language_code: nextLang,
          response_length: nextLen,
          retain_audio: retainAudio,
          retain_transcript: retainTranscript,
        }),
      )
    }
  }

  const handleReconnect = async () => {
    setCallState('reconnecting')
    await cleanupMediaAndSocket()
    setSessionSeed((n) => n + 1)
  }

  const handleEndCall = async () => {
    await cleanupMediaAndSocket()
    setCallState('ended')
    if (conversationId) {
      navigate(`/conversations?selected=${conversationId}`)
    } else if (companion) {
      navigate(`/companions/${companion.id}`)
    } else {
      navigate('/')
    }
  }

  return (
    <div className="band-midnight min-h-[calc(100vh-70px)] text-warmwhite flex flex-col justify-between">
      {/* Top Disclosure & Status Telemetry */}
      <div className="border-b border-brass/30 bg-midnight/90 px-4 py-4 sm:px-6">
        <div className="archive-container flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={companion ? `/companions/${companion.id}` : '/'}
              className="inline-flex min-h-[44px] items-center gap-1.5 font-sans text-xs uppercase tracking-[0.16em] text-brass-soft hover:text-warmwhite"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Profile
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <ArchiveLabel tone="burgundy">
                AI-Generated Memory Companion · Not the actual person
              </ArchiveLabel>
              {companion?.voice_mode === 'bulbul_preset' && (
                <ArchiveLabel tone="paper">Bulbul Preset Voice (Non-Cloned)</ArchiveLabel>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-sans text-xs">
            <span className="inline-flex items-center gap-1.5 text-brass-soft tabular-nums">
              <Radio className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
              {formatDuration(elapsedSeconds)}
            </span>
            <select
              value={selectedLang}
              onChange={(e) => handleLanguageOrLengthUpdate(e.target.value, responseLength)}
              aria-label="Conversation language"
              className="min-h-[38px] rounded-sm border border-brass/45 bg-walnut px-2.5 py-1 text-xs text-warmwhite"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} ({l.nativeName})
                </option>
              ))}
            </select>
            <select
              value={responseLength}
              onChange={(e) =>
                handleLanguageOrLengthUpdate(
                  selectedLang,
                  e.target.value as 'concise' | 'balanced' | 'detailed',
                )
              }
              aria-label="Response length"
              className="min-h-[38px] rounded-sm border border-brass/45 bg-walnut px-2.5 py-1 text-xs text-warmwhite"
            >
              <option value="concise">Concise Reply</option>
              <option value="balanced">Balanced Warmth</option>
              <option value="detailed">Detailed Story</option>
            </select>
            <button
              type="button"
              onClick={() => void handleReconnect()}
              className="min-h-[38px] rounded-sm border border-brass/45 bg-midnight px-3 py-1 text-xs text-brass-soft hover:border-brass hover:text-warmwhite"
            >
              Reconnect
            </button>
          </div>
        </div>
      </div>

      {/* Main Immersive Studio Stage */}
      <div className="archive-container grid flex-1 items-start gap-8 py-8 lg:grid-cols-12">
        {/* Left / Center Stage: Companion Portrait, Status, Waveform, Call Controls */}
        <div className="flex flex-col items-center space-y-6 rounded-md border border-brass/35 bg-walnut/55 p-6 text-center shadow-exhibition lg:col-span-6 sm:p-8">
          {companion?.photo_url ? (
            <img
              src={companion.photo_url}
              alt={`${companion.name} portrait`}
              className="h-32 w-32 rounded-full border-2 border-brass object-cover shadow-exhibition"
            />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-full border-2 border-brass bg-midnight font-serif text-4xl font-semibold text-brass-soft">
              {(companion?.name || 'FC').slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="space-y-1">
            <h1 className="font-serif text-4xl font-semibold text-warmwhite">
              {companion?.name || 'Family Companion'}
            </h1>
            <p className="font-sans text-xs uppercase tracking-[0.18em] text-brass-soft">
              {[companion?.relationship, getLanguageLabel(selectedLang)].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-sm border border-brass/40 bg-midnight/90 px-4 py-2 font-sans text-xs font-medium text-ivory">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                callState === 'error'
                  ? 'bg-burgundy'
                  : callState === 'playing_audio' || callState === 'listening'
                    ? 'bg-olive-soft'
                    : 'bg-brass'
              }`}
              aria-hidden="true"
            />
            <span>{STATE_LABELS[callState]}</span>
          </div>

          {/* Live Reactive Audio Waveform */}
          <div
            role="img"
            aria-label="Live voice call audio waveform"
            className="flex h-20 w-full max-w-md items-center justify-center gap-1 rounded-sm border border-brass/25 bg-midnight/85 px-4"
          >
            {waveBars.map((lv, idx) => (
              <div
                key={idx}
                className={`w-1.5 rounded-full transition-all duration-75 ${
                  callState === 'playing_audio'
                    ? 'bg-terracotta'
                    : micMuted
                      ? 'bg-ivory/25'
                      : 'bg-brass'
                }`}
                style={{ height: `${Math.round(lv * 100)}%` }}
              />
            ))}
          </div>

          {errorMessage && (
            <div role="alert" className="flex w-full items-start gap-2 rounded-sm border border-brass/45 bg-burgundy-dark/90 p-3.5 text-left font-sans text-xs text-warmwhite">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brass-soft" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Call Hardware & Pipeline Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-md border px-4 py-2.5 font-sans text-xs font-semibold transition ${
                micMuted
                  ? 'border-brass/45 bg-burgundy-dark text-warmwhite'
                  : 'border-brass bg-brass text-midnight'
              }`}
            >
              {micMuted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              {micMuted ? 'Mic Muted' : 'Mic Active'}
            </button>

            <button
              type="button"
              onClick={handleFlushSpeech}
              className="btn-outline-light px-4 py-2.5 text-xs"
            >
              Send Utterance Now
            </button>

            <button
              type="button"
              onClick={handleInterrupt}
              className="btn-outline-light px-4 py-2.5 text-xs"
            >
              <Hand className="h-4 w-4 text-brass" aria-hidden="true" />
              Interrupt
            </button>

            <button
              type="button"
              onClick={handleToggleSpeaker}
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-md border border-brass/45 bg-midnight/60 px-3 text-warmwhite hover:border-brass"
              aria-label={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
              title={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
            >
              {speakerMuted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => void handleEndCall()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-burgundy bg-burgundy-dark px-5 py-2.5 font-sans text-xs font-semibold text-warmwhite hover:bg-burgundy"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              End Call
            </button>
          </div>

          <div className="flex flex-wrap justify-center gap-4 pt-1 font-sans text-[11px] text-ivory/80">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={autoVadEnabled} onChange={(e) => setAutoVadEnabled(e.target.checked)} />
              Auto silence send (VAD)
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={autoBargeInEnabled} onChange={(e) => setAutoBargeInEnabled(e.target.checked)} />
              Auto voice interrupt
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={retainAudio} onChange={(e) => setRetainAudio(e.target.checked)} />
              Retain AI turn audio
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={retainTranscript} onChange={(e) => setRetainTranscript(e.target.checked)} />
              Retain conversation transcript
            </label>
          </div>
          {audioEngine !== 'none' && (
            <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-ivory/65">
              Mic capture: {audioEngine === 'audioworklet' ? 'AudioWorklet 16kHz PCM' : 'ScriptProcessor Fallback'}
            </p>
          )}
        </div>

        {/* Right Stage: Live Transcript, Grounded Memory Citations, and Keyboard Fallback */}
        <div className="space-y-5 lg:col-span-6">
          <div className="rounded-md border border-brass/35 bg-walnut/45 p-5 shadow-exhibition space-y-4">
            <h2 className="border-b border-brass/25 pb-2 font-serif text-2xl font-semibold text-warmwhite">
              Live Conversation &amp; Grounded Context
            </h2>

            <div className="max-h-80 space-y-3 overflow-y-auto pr-1 text-sm">
              {feed.length === 0 && !partialText && !streamingReply && (
                <p className="font-sans text-xs text-ivory/75">
                  Speak naturally when listening is active, or type a message below to talk with {companion?.name || 'your companion'} using their isolated memories.
                </p>
              )}

              {feed.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-sm border p-3.5 ${
                    entry.role === 'user'
                      ? 'border-brass/35 bg-midnight/75 text-ivory'
                      : 'border-olive/50 bg-deepforest/85 text-warmwhite'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 font-sans text-[11px] uppercase tracking-[0.14em] text-brass-soft">
                    <span>{entry.role === 'user' ? 'You' : `${companion?.name || 'Companion'} (AI Recreation)`}</span>
                    {entry.provider && <span>{entry.provider}</span>}
                  </div>
                  <p className="leading-relaxed">{entry.text}</p>
                </div>
              ))}

              {partialText && (
                <div className="rounded-sm border border-dashed border-brass/40 bg-midnight/60 p-3 text-xs italic text-brass-soft">
                  Hearing: {partialText}...
                </div>
              )}

              {streamingReply && (
                <div className="rounded-sm border border-olive/50 bg-deepforest/70 p-3.5 text-sm text-warmwhite">
                  <p className="mb-1 font-sans text-[11px] uppercase tracking-[0.14em] text-brass-soft">
                    {companion?.name} (Composing...)
                  </p>
                  <p className="leading-relaxed">{streamingReply}</p>
                </div>
              )}
            </div>

            <form onSubmit={handleSendTextTurn} className="flex gap-2 border-t border-brass/25 pt-3">
              <input
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                    e.preventDefault()
                  }
                }}
                aria-label="Send spoken prompt via text"
                placeholder="Ask a follow-up question (e.g., Tell me about your childhood village)..."
                className="min-h-[44px] flex-1 rounded-sm border border-brass/45 bg-midnight/85 px-3.5 py-2 font-sans text-sm text-warmwhite placeholder:text-ivory/60"
              />
              <button type="submit" className="btn-brass shrink-0 px-4">
                <Send className="h-4 w-4" aria-hidden="true" />
                Send
              </button>
            </form>
          </div>

          {/* Grounded Memories Retrieved & Real Measured Latency */}
          <div className="rounded-md border border-brass/30 bg-midnight/75 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-brass-soft">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Memories Grounding Current Turn ({citations.length})</span>
              </div>
              {lastMetrics && !lastMetrics.evidence_sufficient && (
                <ArchiveLabel tone="burgundy">Low Match · Honest Uncertainty Guard Active</ArchiveLabel>
              )}
            </div>
            {citations.length === 0 ? (
              <p className="font-sans text-xs text-ivory/75">
                Relevant verified facts and original recordings from {companion?.name}&apos;s isolated archive will appear here as you talk.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {citations.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded-sm border border-brass/25 bg-walnut/65 px-3 py-2">
                    <span className="font-semibold text-warmwhite">{c.title}</span>
                    <span className="text-brass-soft">{c.provenance}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-2 border-t border-brass/20 pt-3 font-sans text-[11px] sm:grid-cols-4">
              <div className="rounded-sm bg-walnut/50 px-2.5 py-2">
                <p className="text-ivory/65">Memory RAG</p>
                <p className="font-semibold tabular-nums text-warmwhite">
                  {lastMetrics?.retrieval_ms != null ? `${lastMetrics.retrieval_ms} ms` : '—'}
                </p>
              </div>
              <div className="rounded-sm bg-walnut/50 px-2.5 py-2">
                <p className="text-ivory/65">105B 1st Token</p>
                <p className="font-semibold tabular-nums text-warmwhite">
                  {lastMetrics?.llm_first_token_ms != null ? `${lastMetrics.llm_first_token_ms} ms` : '—'}
                </p>
              </div>
              <div className="rounded-sm bg-walnut/50 px-2.5 py-2">
                <p className="text-ivory/65">1st Audio Chunk</p>
                <p className="font-semibold tabular-nums text-warmwhite">
                  {lastMetrics?.first_audio_ms != null ? `${lastMetrics.first_audio_ms} ms` : '—'}
                </p>
              </div>
              <div className="rounded-sm bg-walnut/50 px-2.5 py-2">
                <p className="text-ivory/65">Total Turn</p>
                <p className="font-semibold tabular-nums text-warmwhite">
                  {lastMetrics?.total_turn_ms != null ? `${lastMetrics.total_turn_ms} ms` : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
