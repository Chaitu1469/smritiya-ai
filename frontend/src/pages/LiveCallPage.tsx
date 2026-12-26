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
import { VoiceAvatar } from '../components/VoiceAvatar'
import { VoiceVisualizer, type VisualizerMode } from '../components/VoiceVisualizer'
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
  listening: 'Listening (16kHz PCM Streaming)',
  transcribing: 'Transcribing Speech (Saaras v4)',
  understanding: 'Understanding Context',
  retrieving_memories: 'Retrieving Isolated Family Memories',
  generating_response: 'Composing Reply (Sarvam 105B)',
  generating_cloned_speech: 'Synthesizing Voice',
  playing_audio: 'Playing AI-Generated Audio',
  interrupted: 'Interrupted — Ready to Listen',
  reconnecting: 'Reconnecting WebSocket...',
  ended: 'Conversation Ended',
  error: 'Setup Required / Error',
}

function toVisualizerMode(callState: CallState, micMuted: boolean): VisualizerMode {
  if (callState === 'playing_audio') return 'speaking'
  if (callState === 'listening' && !micMuted) return 'listening'
  if (
    callState === 'transcribing' ||
    callState === 'understanding' ||
    callState === 'retrieving_memories' ||
    callState === 'generating_response' ||
    callState === 'generating_cloned_speech'
  ) {
    return 'processing'
  }
  if (callState === 'interrupted') return 'interrupted'
  if (callState === 'error') return 'error'
  return 'idle'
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
  const [audioLevel, setAudioLevel] = useState(0)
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
  const micMutedRef = useRef(false)
  const autoVadRef = useRef(true)
  const autoBargeInRef = useRef(true)

  useEffect(() => {
    callStateRef.current = callState
    if (callState !== 'listening' && callState !== 'playing_audio') {
      setAudioLevel(0)
    }
  }, [callState])

  useEffect(() => {
    micMutedRef.current = micMuted
    if (micMuted && callStateRef.current === 'listening') {
      setAudioLevel(0)
    }
  }, [micMuted])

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
    setAudioLevel(0)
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
    setAudioLevel(0)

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
            if (callStateRef.current === 'listening' && !micMutedRef.current) {
              setAudioLevel(Math.max(0, Math.min(1, lvl)))
            }
          },
          onSpeechStart: () => {
            if (
              autoBargeInRef.current &&
              callStateRef.current === 'playing_audio' &&
              ws.readyState === WebSocket.OPEN
            ) {
              player.interrupt()
              setAudioLevel(0)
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
          const lvl = player.enqueuePcmBase64(
            String(payload.pcm_b64 || ''),
            Number(payload.sample_rate || 22050),
          )
          setAudioLevel(Math.max(0.05, Math.min(1, lvl)))
        } else if (t === 'interrupted') {
          player.interrupt()
          setAudioLevel(0)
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
          setAudioLevel(0)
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
          setAudioLevel(0)
          setErrorMessage(String(payload.message || 'Voice call error'))
          if (payload.recoverable === false) {
            setCallState('error')
          }
        }
      } catch {
        // Ignore malformed non-JSON frames
      }
    }

    ws.onerror = () => {
      if (mounted) {
        setErrorMessage('WebSocket connection lost. Check backend server availability.')
        setCallState('error')
        setAudioLevel(0)
      }
    }

    ws.onclose = () => {
      if (mounted) {
        setAudioLevel(0)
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
    setAudioLevel(0)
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

  const vizMode = toVisualizerMode(callState, micMuted)

  return (
    <div className="relative min-h-[calc(100vh-70px)] bg-[#080B12] text-[#F4F6FC] flex flex-col justify-between">
      <div className="voice-grid-overlay pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />

      {/* Top Disclosure & Pipeline Controls */}
      <div className="relative z-10 border-b border-[#243047] bg-[#0D1220]/95 px-4 py-3.5 sm:px-6">
        <div className="studio-container flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={companion ? `/companions/${companion.id}` : '/'}
              className="inline-flex min-h-[42px] items-center gap-1.5 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6] hover:text-[#A5F3E5]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Profile
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <ArchiveLabel tone="accent">
                AI Companion Simulation · Not the Actual Person
              </ArchiveLabel>
              {companion?.voice_mode === 'bulbul_preset' && (
                <ArchiveLabel tone="muted">Bulbul Preset Voice (Non-Cloned)</ArchiveLabel>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 font-sans text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#243047] bg-[#080B12] px-2.5 py-1.5 font-mono-data text-[#46D9C6]">
              <Radio className="h-3.5 w-3.5 text-[#FF6B75]" aria-hidden="true" />
              {formatDuration(elapsedSeconds)}
            </span>
            <select
              value={selectedLang}
              onChange={(e) => handleLanguageOrLengthUpdate(e.target.value, responseLength)}
              aria-label="Conversation language"
              className="min-h-[38px] rounded-lg border border-[#243047] bg-[#121A29] px-2.5 py-1 text-xs text-[#F4F6FC]"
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
              className="min-h-[38px] rounded-lg border border-[#243047] bg-[#121A29] px-2.5 py-1 text-xs text-[#F4F6FC]"
            >
              <option value="concise">Concise Reply</option>
              <option value="balanced">Balanced Depth</option>
              <option value="detailed">Detailed Narrative</option>
            </select>
            <button
              type="button"
              onClick={() => void handleReconnect()}
              className="btn-outline min-h-[38px] px-3 py-1 text-xs"
            >
              Reconnect
            </button>
          </div>
        </div>
      </div>

      {/* Main Immersive Workspace */}
      <div className="studio-container relative z-10 grid flex-1 items-start gap-8 py-8 lg:grid-cols-12">
        {/* Left: Companion Identity + Genuine Canvas Audio Visualizer + Hardware Controls */}
        <div className="surface-elevated flex flex-col items-center space-y-5 p-6 text-center lg:col-span-6 sm:p-8">
          <div className="flex items-center gap-4">
            <VoiceAvatar
              id={companion?.id || companionId || 'live'}
              name={companion?.name || 'Voice Companion'}
              photoUrl={companion?.photo_url}
              size="lg"
            />
            <div className="text-left">
              <h1 className="font-display text-2xl font-bold text-[#F4F6FC] sm:text-3xl">
                {companion?.name || 'Voice Companion'}
              </h1>
              <p className="font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6]">
                {[companion?.relationship, getLanguageLabel(selectedLang)].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-lg border border-[#243047] bg-[#0D1220] px-4 py-2 font-mono-data text-xs text-[#F4F6FC]">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                callState === 'error'
                  ? 'bg-[#FF6B75]'
                  : callState === 'playing_audio'
                    ? 'bg-[#8B7CFF]'
                    : callState === 'listening'
                      ? 'bg-[#46D9C6]'
                      : 'bg-[#A5F3E5]'
              }`}
              aria-hidden="true"
            />
            <span>{STATE_LABELS[callState]}</span>
          </div>

          <div className="w-full rounded-xl border border-[#243047] bg-[#080B12] py-3">
            <VoiceVisualizer
              mode={vizMode}
              level={audioLevel}
              label={`Real-time audio visualizer in ${vizMode} state`}
            />
          </div>

          {errorMessage && (
            <div role="alert" className="flex w-full items-start gap-2.5 rounded-lg border border-[#FF6B75]/45 bg-[#FF6B75]/10 p-3.5 text-left text-xs text-[#FF9BA2]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B75]" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Call Hardware Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleToggleMic}
              className={micMuted ? 'btn-danger min-h-[46px]' : 'btn-voice min-h-[46px]'}
            >
              {micMuted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              {micMuted ? 'Mic Muted' : 'Mic Active'}
            </button>

            <button type="button" onClick={handleFlushSpeech} className="btn-outline min-h-[46px] text-xs">
              Send Utterance
            </button>

            <button type="button" onClick={handleInterrupt} className="btn-outline min-h-[46px] text-xs">
              <Hand className="h-4 w-4 text-[#8B7CFF]" aria-hidden="true" />
              Interrupt
            </button>

            <button
              type="button"
              onClick={handleToggleSpeaker}
              className="btn-outline min-h-[46px] min-w-[46px] px-3"
              aria-label={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
              title={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
            >
              {speakerMuted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => void handleEndCall()}
              className="btn-danger min-h-[46px] px-5 font-semibold"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              End Call
            </button>
          </div>

          <div className="flex flex-wrap justify-center gap-4 pt-1 font-sans text-[11px] text-[#9AA7BA]">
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
              Retain transcript
            </label>
          </div>
          {audioEngine !== 'none' && (
            <p className="font-mono-data text-[10px] uppercase tracking-[0.16em] text-[#64748B]">
              Capture Engine: {audioEngine === 'audioworklet' ? 'AudioWorklet 16kHz PCM' : 'ScriptProcessor Fallback'}
            </p>
          )}
        </div>

        {/* Right: Transcript Feed + Citations + Real Latency Telemetry */}
        <div className="space-y-5 lg:col-span-6">
          <div className="surface-card space-y-4 p-5">
            <h2 className="border-b border-[#243047] pb-2.5 font-display text-xl font-semibold text-[#F4F6FC]">
              Live Conversation &amp; Transcript
            </h2>

            <div className="max-h-80 space-y-3 overflow-y-auto pr-1 text-sm">
              {feed.length === 0 && !partialText && !streamingReply && (
                <p className="text-xs text-[#9AA7BA]">
                  Speak naturally when listening is active, or type a follow-up question below to converse using {companion?.name || 'their'} isolated memories.
                </p>
              )}

              {feed.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-lg border p-3.5 ${
                    entry.role === 'user'
                      ? 'border-[#243047] bg-[#0D1220] text-[#F4F6FC]'
                      : 'border-[#8B7CFF]/40 bg-[#182235] text-[#F4F6FC]'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#46D9C6]">
                    <span>{entry.role === 'user' ? 'You' : `${companion?.name || 'Companion'} (AI Simulation)`}</span>
                    {entry.provider && <span className="text-[#8B7CFF]">{entry.provider}</span>}
                  </div>
                  <p className="leading-relaxed">{entry.text}</p>
                </div>
              ))}

              {partialText && (
                <div className="rounded-lg border border-dashed border-[#46D9C6]/45 bg-[#0D1220] p-3 text-xs italic text-[#A5F3E5]">
                  Hearing: {partialText}...
                </div>
              )}

              {streamingReply && (
                <div className="rounded-lg border border-[#8B7CFF]/45 bg-[#182235] p-3.5 text-sm text-[#F4F6FC]">
                  <p className="mb-1 font-mono-data text-[11px] uppercase tracking-[0.12em] text-[#8B7CFF]">
                    {companion?.name} (Composing...)
                  </p>
                  <p className="leading-relaxed">{streamingReply}</p>
                </div>
              )}
            </div>

            <form onSubmit={handleSendTextTurn} className="flex gap-2 border-t border-[#243047] pt-3">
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
                className="input-field flex-1"
              />
              <button type="submit" className="btn-primary shrink-0 px-4">
                <Send className="h-4 w-4" aria-hidden="true" />
                Send
              </button>
            </form>
          </div>

          <div className="surface-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono-data text-xs uppercase tracking-[0.14em] text-[#46D9C6]">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Memories Grounding Current Turn ({citations.length})</span>
              </div>
              {lastMetrics && !lastMetrics.evidence_sufficient && (
                <ArchiveLabel tone="danger">Low Match · Uncertainty Guard Active</ArchiveLabel>
              )}
            </div>
            {citations.length === 0 ? (
              <p className="text-xs text-[#9AA7BA]">
                Verified facts and original recordings retrieved from {companion?.name}&apos;s isolated vault will appear here per turn.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {citations.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#243047] bg-[#0D1220] px-3 py-2">
                    <span className="font-medium text-[#F4F6FC]">{c.title}</span>
                    <span className="font-mono-data text-[#8B7CFF]">{c.provenance}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-2 border-t border-[#243047] pt-3 font-mono-data text-[11px] sm:grid-cols-4">
              <div className="rounded-lg bg-[#0D1220] px-3 py-2">
                <p className="text-[#64748B]">Memory RAG</p>
                <p className="font-semibold text-[#F4F6FC]">
                  {lastMetrics?.retrieval_ms != null ? `${lastMetrics.retrieval_ms} ms` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D1220] px-3 py-2">
                <p className="text-[#64748B]">105B 1st Token</p>
                <p className="font-semibold text-[#F4F6FC]">
                  {lastMetrics?.llm_first_token_ms != null ? `${lastMetrics.llm_first_token_ms} ms` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D1220] px-3 py-2">
                <p className="text-[#64748B]">1st Audio Chunk</p>
                <p className="font-semibold text-[#F4F6FC]">
                  {lastMetrics?.first_audio_ms != null ? `${lastMetrics.first_audio_ms} ms` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-[#0D1220] px-3 py-2">
                <p className="text-[#64748B]">Total Turn</p>
                <p className="font-semibold text-[#46D9C6]">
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
