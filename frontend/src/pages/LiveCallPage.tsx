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
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  buildConversationWsUrl,
  fetchCompanion,
  fetchCompanionTestAudioWav,
  fetchSettingsState,
  previewModelRoute,
  transliterateTextApi,
} from '../lib/api'
import { formatDuration } from '../lib/audioRecorder'
import {
  ALL_23_LANGUAGES,
  STT_LANGUAGE_OPTIONS,
  getLanguageDir,
  getLanguageLabel,
  getLanguageOption,
} from '../lib/languages'
import {
  RealtimePcmPlayer,
  listAudioDevices,
  startPcmMicStreamer,
  type ActivePcmMicStreamer,
} from '../lib/realtimeAudio'
import type { Companion, RoutePreviewResponse } from '../types'
import { AudioLevelVisualizer, type AudioVisualState } from '../components/AudioLevelVisualizer'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { PersonIdentity } from '../components/PersonIdentity'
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
  audioUrl?: string | null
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
  llm_model?: string
  pipeline_mode?: string
  translation_model?: string | null
  output_language?: string
  output_dir?: 'ltr' | 'rtl'
  tts_supported?: boolean
}

const STATE_LABELS: Record<CallState, string> = {
  connecting: 'Opening conversation room...',
  waiting_permission: 'Waiting for microphone permission',
  listening: 'Listening to you',
  transcribing: 'Listening carefully (Saaras)...',
  understanding: 'Reading context...',
  retrieving_memories: 'Checking saved family memories...',
  generating_response: 'Composing reply...',
  generating_cloned_speech: 'Preparing voice response...',
  playing_audio: 'Speaking (AI-generated voice)',
  interrupted: 'Paused — ready when you are',
  reconnecting: 'Reconnecting room...',
  ended: 'Conversation ended',
  error: 'Connection unavailable',
}

function toAudioVisualState(callState: CallState, micMuted: boolean): AudioVisualState {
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
  const [outputLang, setOutputLang] = useState('te-IN')
  const [useDeepReasoning, setUseDeepReasoning] = useState(false)
  const [routePreview, setRoutePreview] = useState<RoutePreviewResponse | null>(null)
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([])
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([])
  const [selectedMicId, setSelectedMicId] = useState('')
  const [selectedSpeakerId, setSelectedSpeakerId] = useState('')
  const [translitMap, setTranslitMap] = useState<Record<string, string>>({})
  const [responseLength, setResponseLength] = useState<'concise' | 'balanced' | 'detailed'>('balanced')
  const [autoVadEnabled, setAutoVadEnabled] = useState(true)
  const [autoBargeInEnabled, setAutoBargeInEnabled] = useState(true)
  const [micMuted, setMicMuted] = useState(false)
  const [speakerMuted, setSpeakerMuted] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [audioLevel, setAudioLevel] = useState(0)
  const [sessionSeed, setSessionSeed] = useState(0)

  const [partialText, setPartialText] = useState('')
  const [streamingReply, setStreamingReply] = useState('')
  const [feed, setFeed] = useState<LiveFeedEntry[]>([])
  const [citations, setCitations] = useState<RetrievedCitation[]>([])
  const [lastMetrics, setLastMetrics] = useState<TurnMetrics | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [typedInput, setTypedInput] = useState('')
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [audioBlockedReason, setAudioBlockedReason] = useState('')
  const [testingSpeaker, setTestingSpeaker] = useState(false)
  const [speakerTestNotice, setSpeakerTestNotice] = useState('')

  const wsRef = useRef<WebSocket | null>(null)
  const micRef = useRef<ActivePcmMicStreamer | null>(null)
  const playerRef = useRef<RealtimePcmPlayer | null>(null)
  const timerRef = useRef<number | null>(null)
  const callStateRef = useRef<CallState>('connecting')
  const micMutedRef = useRef(false)
  const autoVadRef = useRef(true)
  const autoBargeInRef = useRef(true)
  const retainAudioRef = useRef(true)
  const retainTranscriptRef = useRef(true)
  const playingAudioRef = useRef(false)
  const dropIncomingAudioRef = useRef(false)
  const pendingServerStateRef = useRef<CallState | null>(null)
  const streamingReplyRef = useRef('')
  const sttNeedsReconnectRef = useRef(false)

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
    setCompanion(null)
    setConversationId('')
    setFeed([])
    setCitations([])
    setElapsedSeconds(0)
    setLastMetrics(null)
    setPartialText('')
    setStreamingReply('')
    streamingReplyRef.current = ''
    setAudioBlocked(false)
    setAudioBlockedReason('')
    setSpeakerTestNotice('')
    setErrorMessage('')
    Promise.all([
      fetchCompanion(companionId),
      fetchSettingsState().catch(() => null),
    ])
      .then(([c, settings]) => {
        if (!active) return
        if (settings?.preferences) {
          setResponseLength(settings.preferences.default_response_length || 'balanced')
          setAutoVadEnabled(Boolean(settings.preferences.auto_vad_enabled))
          retainAudioRef.current = Boolean(settings.preferences.retain_conversation_audio)
          retainTranscriptRef.current = Boolean(settings.preferences.retain_conversation_transcripts)
        }
        setCompanion(c)
        const initLang = c.preferred_language || settings?.preferences?.default_language || 'te-IN'
        setSelectedLang(initLang)
        setOutputLang(initLang)
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to load family profile.')
          setCallState('error')
        }
      })
    return () => {
      active = false
    }
  }, [companionId])

  useEffect(() => {
    void listAudioDevices()
      .then(({ inputs, outputs }) => {
        setAudioInputs(inputs)
        setAudioOutputs(outputs)
      })
      .catch(() => {})
  }, [sessionSeed])

  useEffect(() => {
    if (!companion) return
    const inLang = selectedLang === 'unknown' ? companion.preferred_language || 'en-IN' : selectedLang
    void previewModelRoute({
      input_language: inLang,
      output_language: outputLang,
      voice_mode: companion.voice_mode,
      complexity: useDeepReasoning ? 'detailed' : responseLength,
      requested_model: useDeepReasoning ? 'sarvam-105b' : null,
    })
      .then(setRoutePreview)
      .catch(() => setRoutePreview(null))
  }, [companion, selectedLang, outputLang, responseLength, useDeepReasoning])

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
    playingAudioRef.current = false
    dropIncomingAudioRef.current = false
    pendingServerStateRef.current = null

    const player = new RealtimePcmPlayer({
      onPlaybackLevel: (lvl) => {
        if (!mounted || !playingAudioRef.current) return
        setAudioLevel(Math.max(0.03, Math.min(1, lvl)))
      },
      onPlaybackStateChange: (playing) => {
        if (!mounted) return
        playingAudioRef.current = playing
        if (playing) {
          setCallState('playing_audio')
        } else {
          setAudioLevel(0)
          const nextState = pendingServerStateRef.current || 'listening'
          pendingServerStateRef.current = null
          if (callStateRef.current === 'playing_audio') {
            setCallState(nextState)
          }
        }
      },
      onAudioBlockedChange: (blocked, reason) => {
        if (!mounted) return
        setAudioBlocked(blocked)
        setAudioBlockedReason(reason || '')
      },
      onError: (msg) => {
        if (!mounted) return
        setErrorMessage(msg)
      },
    })
    player.setSpeakerMuted(speakerMuted)
    playerRef.current = player

    const unlockFromInteraction = () => {
      void player.unlock()
    }
    window.addEventListener('pointerdown', unlockFromInteraction, { passive: true })
    window.addEventListener('keydown', unlockFromInteraction, { passive: true })

    const ws = new WebSocket(buildConversationWsUrl(companionId))
    wsRef.current = ws

    ws.onopen = async () => {
      if (!mounted) return
      ws.send(
        JSON.stringify({
          type: 'start',
          language_code: selectedLang || companion.preferred_language || 'te-IN',
          input_language: selectedLang || companion.preferred_language || 'te-IN',
          output_language: outputLang || companion.preferred_language || 'te-IN',
          requested_model: useDeepReasoning ? 'sarvam-105b' : null,
          response_length: responseLength,
          retain_audio: retainAudioRef.current,
          retain_transcript: retainTranscriptRef.current,
          auto_barge_in: autoBargeInRef.current,
        }),
      )
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1)
      }, 1000)

      setCallState('waiting_permission')
      try {
        const mic = await startPcmMicStreamer({
          deviceId: selectedMicId || undefined,
          isAiSpeaking: () => callStateRef.current === 'playing_audio' || playingAudioRef.current,
          bargeInThreshold: 0.085,
          bargeInFrames: 5,
          bargeInGraceMs: 500,
          onPcmBase64: (pcmB64) => {
            if (
              ws.readyState === WebSocket.OPEN &&
              !micMutedRef.current &&
              (!playingAudioRef.current || autoBargeInRef.current)
            ) {
              ws.send(JSON.stringify({ type: 'audio_input', audio: pcmB64 }))
            }
          },
          onLevel: (lvl) => {
            if (
              callStateRef.current === 'listening' &&
              !micMutedRef.current &&
              !playingAudioRef.current
            ) {
              setAudioLevel(Math.max(0, Math.min(1, lvl)))
            }
          },
          onSpeechStart: () => {
            if (
              autoBargeInRef.current &&
              !micMutedRef.current &&
              (callStateRef.current === 'playing_audio' || playingAudioRef.current) &&
              ws.readyState === WebSocket.OPEN
            ) {
              dropIncomingAudioRef.current = true
              pendingServerStateRef.current = null
              playingAudioRef.current = false
              player.interrupt()
              setAudioLevel(0)
              ws.send(JSON.stringify({ type: 'interrupt' }))
            }
          },
          onSpeechEnd: () => {
            if (
              autoVadRef.current &&
              !micMutedRef.current &&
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
        mic.setMuted(micMutedRef.current)
        micRef.current = mic
      } catch (micErr) {
        setErrorMessage(
          micErr instanceof Error
            ? `${micErr.message} You can still write below to continue the conversation.`
            : 'Microphone access unavailable. Use the message box below.',
        )
      }
    }

    ws.onmessage = (event) => {
      if (!mounted) return
      try {
        const payload = JSON.parse(event.data as string) as Record<string, unknown>
        const t = String(payload.type || '')

        if (t === 'session.ready') {
          sttNeedsReconnectRef.current = payload.stt_connected === false
          setConversationId(String(payload.conversation_id || ''))
          setCallState(String(payload.state || 'listening') as CallState)
        } else if (t === 'state') {
          const nextState = String(payload.state || 'listening') as CallState
          if (nextState === 'listening') {
            sttNeedsReconnectRef.current = false
          }
          if (
            nextState === 'understanding' ||
            nextState === 'retrieving_memories' ||
            nextState === 'generating_response' ||
            nextState === 'generating_cloned_speech'
          ) {
            dropIncomingAudioRef.current = false
          }
          if (nextState === 'listening' && (player.isPlaying() || playingAudioRef.current)) {
            pendingServerStateRef.current = 'listening'
          } else {
            pendingServerStateRef.current = null
            setCallState(nextState)
          }
        } else if (t === 'transcript.partial') {
          setPartialText(String(payload.text || ''))
        } else if (t === 'transcript.final') {
          const finalTxt = String(payload.text || '')
          setPartialText('')
          if (finalTxt) {
            dropIncomingAudioRef.current = false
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
          dropIncomingAudioRef.current = false
          const delta = String(payload.text || '')
          streamingReplyRef.current += delta
          setStreamingReply(streamingReplyRef.current)
        } else if (t === 'audio.chunk') {
          if (dropIncomingAudioRef.current) return
          const epoch = player.getEpoch()
          playingAudioRef.current = true
          pendingServerStateRef.current = null
          setCallState('playing_audio')
          const lvl = player.enqueuePcmBase64(
            String(payload.pcm_b64 || ''),
            Number(payload.sample_rate || 22050),
            epoch,
          )
          if (lvl > 0) {
            setAudioLevel((prev) => Math.max(prev, Math.min(1, lvl)))
          }
        } else if (t === 'interrupted') {
          dropIncomingAudioRef.current = false
          playingAudioRef.current = false
          pendingServerStateRef.current = null
          player.interrupt()
          setAudioLevel(0)
          const partial = streamingReplyRef.current.trim()
          if (partial) {
            setFeed((prev) => [
              ...prev,
              {
                id: `${Date.now()}-int`,
                role: 'companion',
                text: `${partial} (paused)`,
                provider: 'interrupted',
              },
            ])
          }
          streamingReplyRef.current = ''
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
            llm_model: payload.llm_model ? String(payload.llm_model) : undefined,
            pipeline_mode: payload.pipeline_mode ? String(payload.pipeline_mode) : undefined,
            translation_model: (payload.translation_model as string | null) ?? null,
            output_language: payload.output_language ? String(payload.output_language) : undefined,
            output_dir: (payload.output_dir as 'ltr' | 'rtl') || undefined,
            tts_supported: typeof payload.tts_supported === 'boolean' ? payload.tts_supported : undefined,
          })
        } else if (t === 'turn.complete') {
          if (!player.isPlaying() && !playingAudioRef.current) {
            setAudioLevel(0)
          }
          const turn = payload.assistant_turn as
            | { id?: string; text?: string; audio_provider?: string; audio_url?: string | null }
            | undefined
          if (turn?.text) {
            setFeed((prev) => [
              ...prev,
              {
                id: turn.id || `${Date.now()}-a`,
                role: 'companion',
                text: turn.text || '',
                provider: turn.audio_provider,
                audioUrl: turn.audio_url ?? null,
              },
            ])
          }
          streamingReplyRef.current = ''
          setStreamingReply('')
        } else if (t === 'error') {
          if (!player.isPlaying() && !playingAudioRef.current) {
            setAudioLevel(0)
          }
          const msg = String(payload.message || 'Voice conversation error')
          if (msg.includes('Saaras Realtime')) {
            sttNeedsReconnectRef.current = true
            if (micMutedRef.current && (msg.includes('1008') || msg.toLowerCase().includes('inactivity'))) {
              return
            }
          }
          setErrorMessage(msg)
          if (payload.recoverable === false) {
            setCallState('error')
          }
        }
      } catch {
        // Ignore malformed frame
      }
    }

    ws.onerror = () => {
      if (mounted) {
        setErrorMessage('WebSocket connection unavailable. Check that the backend is running.')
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
      window.removeEventListener('pointerdown', unlockFromInteraction)
      window.removeEventListener('keydown', unlockFromInteraction)
      void cleanupMediaAndSocket()
    }
  }, [companionId, companion?.id, sessionSeed])

  const handleUnlockAudio = async () => {
    setErrorMessage('')
    const ok = await playerRef.current?.unlock()
    if (!ok) {
      setErrorMessage('Browser blocked audio output. Click inside the page and try again.')
    }
  }

  const handleTestSpeakerAudio = async () => {
    if (!companion) return
    setTestingSpeaker(true)
    setSpeakerTestNotice('')
    setErrorMessage('')
    try {
      await playerRef.current?.unlock()
      const { buffer, provider, voiceId } = await fetchCompanionTestAudioWav(companion.id)
      await playerRef.current?.playWavArrayBuffer(buffer)
      setSpeakerTestNotice(
        `Audio test played via ${provider}${voiceId ? ` (${voiceId})` : ''}.`,
      )
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to test browser audio output.',
      )
    } finally {
      setTestingSpeaker(false)
    }
  }

  const handleToggleMic = () => {
    void playerRef.current?.unlock()
    const next = !micMuted
    setMicMuted(next)
    micRef.current?.setMuted(next)
    if (!next && sttNeedsReconnectRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      sttNeedsReconnectRef.current = false
      setErrorMessage('')
      wsRef.current.send(JSON.stringify({ type: 'reconnect_stt' }))
    }
  }

  const handleToggleSpeaker = () => {
    void playerRef.current?.unlock()
    const next = !speakerMuted
    setSpeakerMuted(next)
    playerRef.current?.setSpeakerMuted(next)
  }

  const handleInterrupt = () => {
    dropIncomingAudioRef.current = true
    pendingServerStateRef.current = null
    playingAudioRef.current = false
    playerRef.current?.interrupt()
    setAudioLevel(0)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'interrupt' }))
    }
  }

  const handleFlushSpeech = () => {
    void playerRef.current?.unlock()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'speech_end' }))
    }
  }

  const handleSendTextTurn = (e: React.FormEvent) => {
    e.preventDefault()
    void playerRef.current?.unlock()
    const clean = typedInput.trim()
    if (!clean) return
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMessage('Connection is not open right now.')
      return
    }
    dropIncomingAudioRef.current = false
    setErrorMessage('')
    setFeed((prev) => [...prev, { id: `${Date.now()}-tu`, role: 'user', text: clean }])
    wsRef.current.send(
      JSON.stringify({
        type: 'text_turn',
        text: clean,
        language_code: selectedLang,
        response_length: responseLength,
        retain_audio: retainAudioRef.current,
        retain_transcript: retainTranscriptRef.current,
      }),
    )
    setTypedInput('')
  }

  const handleLanguageOrLengthUpdate = (
    nextLang: string,
    nextLen: 'concise' | 'balanced' | 'detailed',
    nextBargeIn = autoBargeInEnabled,
  ) => {
    setSelectedLang(nextLang)
    setResponseLength(nextLen)
    setAutoBargeInEnabled(nextBargeIn)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'config',
          language_code: nextLang,
          input_language: nextLang,
          output_language: outputLang,
          requested_model: useDeepReasoning ? 'sarvam-105b' : null,
          response_length: nextLen,
          retain_audio: retainAudioRef.current,
          retain_transcript: retainTranscriptRef.current,
          auto_barge_in: nextBargeIn,
        }),
      )
    }
  }

  const handleOutputLangChange = (nextOut: string) => {
    setOutputLang(nextOut)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'config',
          input_language: selectedLang,
          output_language: nextOut,
          requested_model: useDeepReasoning ? 'sarvam-105b' : null,
          response_length: responseLength,
          retain_audio: retainAudioRef.current,
          retain_transcript: retainTranscriptRef.current,
          auto_barge_in: autoBargeInEnabled,
        }),
      )
    }
  }

  const handleDeepReasoningToggle = (checked: boolean) => {
    setUseDeepReasoning(checked)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'config',
          input_language: selectedLang,
          output_language: outputLang,
          requested_model: checked ? 'sarvam-105b' : null,
          response_length: responseLength,
          retain_audio: retainAudioRef.current,
          retain_transcript: retainTranscriptRef.current,
          auto_barge_in: autoBargeInEnabled,
        }),
      )
    }
  }

  const handleSpeakerDeviceChange = async (sinkId: string) => {
    setSelectedSpeakerId(sinkId)
    if (sinkId && playerRef.current) {
      try {
        const supported = await playerRef.current.setOutputDeviceId(sinkId)
        if (!supported) {
          setSpeakerTestNotice('Output device switching is not supported in this browser; using OS default speaker.')
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to switch audio output device.')
      }
    }
  }

  const handleTransliterateEntry = async (entry: LiveFeedEntry) => {
    const srcLang = entry.language || outputLang
    if (!getLanguageOption(srcLang)?.supportsTransliteration) return
    const target = srcLang === 'en-IN' ? outputLang : 'en-IN'
    try {
      const res = await transliterateTextApi({
        text: entry.text,
        source_language: srcLang,
        target_language: target,
      })
      setTranslitMap((prev) => ({ ...prev, [entry.id]: res.transliterated_text }))
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Transliteration failed.')
    }
  }

  const handleReconnectStt = () => {
    setErrorMessage('')
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reconnect_stt' }))
    } else {
      void handleReconnect()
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

  const visualState = toAudioVisualState(callState, micMuted)

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F3F0E9] pb-16 pt-6 sm:pt-8">
      <div className="archive-shell space-y-6">
        {/* Top quiet room bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9D5CA] pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={companion ? `/companions/${companion.id}` : '/call'}
              className="inline-flex min-h-[38px] items-center gap-1.5 font-sans text-xs font-medium text-[#77786E] hover:text-[#292D28]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to profile
            </Link>
            <ArchiveLabel tone="olive">AI companion simulation · Not the real person</ArchiveLabel>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-sans text-xs text-[#77786E]">
            <span className="tabular-nums">{formatDuration(elapsedSeconds)}</span>
            {companion && <span>{getLanguageLabel(selectedLang)}</span>}
            {companion && (
              <ArchiveLabel tone={companion.voice_status === 'active' ? 'forest' : 'olive'}>
                {companion.voice_mode === 'bulbul_preset'
                  ? `Bulbul narrator (${companion.bulbul_speaker || 'default'})`
                  : companion.sarvam_voice_id
                    ? `Cloned ID: ${companion.sarvam_voice_id.slice(0, 14)}`
                    : 'Voice clone not ready'}
              </ArchiveLabel>
            )}
          </div>
        </div>

        {/* Calm Central Listening Space */}
        <section className="paper-sheet space-y-6 p-6 sm:p-10">
          <div className="flex flex-col items-center text-center space-y-4">
            <PersonIdentity
              name={companion?.name || 'Family member'}
              photoUrl={companion?.photo_url}
              size="xl"
              tone="olive"
            />
            <div className="space-y-1">
              <h1 className="font-editorial text-3xl font-normal text-[#292D28] sm:text-4xl">
                {companion?.name || 'Connecting...'}
              </h1>
              {companion?.relationship && (
                <p className="font-sans text-sm text-[#77786E]">{companion.relationship}</p>
              )}
            </div>
          </div>

          <AudioLevelVisualizer
            mode={visualState}
            level={audioLevel}
            label={STATE_LABELS[callState]}
          />

          {(partialText || streamingReply) && (
            <div className="stone-panel space-y-2 p-4 font-sans text-sm">
              {partialText && (
                <p className="italic text-[#77786E]">You: {partialText}</p>
              )}
              {streamingReply && (
                <p className="text-[#292D28]">
                  <span className="font-medium">{companion?.name}:</span> {streamingReply}
                </p>
              )}
            </div>
          )}

          {audioBlocked && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#A38B62]/60 bg-[#A38B62]/15 p-3.5 font-sans text-xs text-[#5D4C2F]"
            >
              <span>
                {audioBlockedReason || 'Browser autoplay protection paused speaker output.'}
              </span>
              <button
                type="button"
                onClick={() => void handleUnlockAudio()}
                className="btn-primary px-3.5 py-1.5 text-xs"
              >
                Enable audio
              </button>
            </div>
          )}

          {speakerTestNotice && (
            <div
              role="status"
              className="rounded-lg border border-[#35483A]/35 bg-[#35483A]/10 p-3 font-sans text-xs text-[#35483A]"
            >
              {speakerTestNotice}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#A66D53]/45 bg-[#A66D53]/10 p-3.5 font-sans text-xs text-[#7D4730]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="flex-1 space-y-1">
                <p>{errorMessage}</p>
                {callState === 'error' || callState === 'ended' ? (
                  <button
                    type="button"
                    onClick={() => void handleReconnect()}
                    className="font-medium underline"
                  >
                    Reconnect room
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleReconnectStt}
                    className="font-medium underline"
                  >
                    Reconnect speech recognition
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tactile Call Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-[#D9D5CA] pt-5">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`btn-secondary text-xs ${micMuted ? 'border-[#A66D53] text-[#7D4730]' : ''}`}
            >
              {micMuted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              {micMuted ? 'Unmute mic' : 'Mute mic'}
            </button>

            <button
              type="button"
              onClick={handleFlushSpeech}
              disabled={callState !== 'listening'}
              className="btn-secondary text-xs"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Send speech
            </button>

            <button
              type="button"
              onClick={handleInterrupt}
              disabled={callState !== 'playing_audio'}
              className="btn-secondary text-xs"
            >
              <Hand className="h-3.5 w-3.5" aria-hidden="true" />
              Pause AI reply
            </button>

            <button type="button" onClick={handleToggleSpeaker} className="btn-secondary text-xs">
              {speakerMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
              {speakerMuted ? 'Speaker muted' : 'Speaker on'}
            </button>

            <button
              type="button"
              disabled={!companion || testingSpeaker}
              onClick={() => void handleTestSpeakerAudio()}
              className="btn-secondary text-xs"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              {testingSpeaker ? 'Testing audio...' : 'Test audio'}
            </button>

            <button type="button" onClick={() => void handleEndCall()} className="btn-terracotta text-xs">
              <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
              End conversation
            </button>
          </div>

          {/* Written input fallback / accessibility */}
          <form onSubmit={handleSendTextTurn} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder={`Write a message to ${companion?.name || 'companion'}...`}
              aria-label="Write a message"
              className="input-field flex-1"
            />
            <button type="submit" disabled={!typedInput.trim()} className="btn-primary">
              Send
            </button>
          </form>

          {/* Calm Preferences */}
          <div className="space-y-3 border-t border-[#D9D5CA] pt-4 font-sans text-xs text-[#77786E]">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1">
                <span>Input language (23 + Auto)</span>
                <select
                  value={selectedLang}
                  onChange={(e) => handleLanguageOrLengthUpdate(e.target.value, responseLength)}
                  aria-label="Conversation input language"
                  className="input-field py-1.5 text-xs"
                >
                  {STT_LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.code === 'unknown' ? 'Auto-Detect (Saaras v4)' : `${l.label} (${l.nativeName})`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Output language (23)</span>
                <select
                  value={outputLang}
                  onChange={(e) => handleOutputLangChange(e.target.value)}
                  aria-label="Conversation output language"
                  className="input-field py-1.5 text-xs"
                >
                  {ALL_23_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.nativeName}){l.availabilityTier === 'full' ? '' : ' — Assisted'}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Replies</span>
                <select
                  value={responseLength}
                  onChange={(e) =>
                    handleLanguageOrLengthUpdate(
                      selectedLang,
                      e.target.value as 'concise' | 'balanced' | 'detailed',
                    )
                  }
                  aria-label="Response length"
                  className="input-field py-1.5 text-xs"
                >
                  <option value="concise">Concise (1-2 sentences)</option>
                  <option value="balanced">Balanced (2-4 sentences)</option>
                  <option value="detailed">Detailed (4-7 sentences)</option>
                </select>
              </label>

              {audioInputs.length > 0 && (
                <label className="space-y-1">
                  <span>Microphone device</span>
                  <select
                    value={selectedMicId}
                    onChange={(e) => {
                      setSelectedMicId(e.target.value)
                      void handleReconnect()
                    }}
                    aria-label="Microphone device"
                    className="input-field py-1.5 text-xs"
                  >
                    <option value="">System default mic</option>
                    {audioInputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Microphone ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {routePreview && (
              <div className="stone-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px] text-[#292D28]">
                <div className="flex flex-wrap items-center gap-2">
                  <ArchiveLabel tone={routePreview.pipeline_mode === 'native' ? 'forest' : 'olive'}>
                    {routePreview.pipeline_mode === 'native' ? 'Native route' : 'Translation-assisted'}
                  </ArchiveLabel>
                  <span>
                    {routePreview.stt_model} → {routePreview.llm_model}
                    {routePreview.translation_model ? ` (+ ${routePreview.translation_model})` : ''}
                    {' → '}
                    {routePreview.tts_supported ? routePreview.tts_model : 'text-only'}
                  </span>
                </div>
                {routePreview.tts_limitation && (
                  <span className="text-[#7D4730]">{routePreview.tts_limitation}</span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoVadEnabled}
                    onChange={(e) => setAutoVadEnabled(e.target.checked)}
                  />
                  Auto pause detection
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoBargeInEnabled}
                    onChange={(e) =>
                      handleLanguageOrLengthUpdate(selectedLang, responseLength, e.target.checked)
                    }
                  />
                  Interrupt on speak
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={useDeepReasoning}
                    onChange={(e) => handleDeepReasoningToggle(e.target.checked)}
                  />
                  Deep reasoning (sarvam-105b)
                </label>
              </div>
              {audioOutputs.length > 0 && (
                <label className="flex items-center gap-1.5">
                  <span>Speaker</span>
                  <select
                    value={selectedSpeakerId}
                    onChange={(e) => void handleSpeakerDeviceChange(e.target.value)}
                    aria-label="Audio output device"
                    className="input-field w-auto py-1 text-[11px]"
                  >
                    <option value="">Default speaker</option>
                    {audioOutputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Speaker ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        </section>

        {/* Transcript & Referenced Family Memories */}
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="paper-sheet space-y-4 p-6 lg:col-span-8">
            <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-xl font-normal text-[#292D28]">
              Conversation transcript
            </h2>
            {feed.length === 0 ? (
              <p className="font-sans text-sm text-[#77786E]">
                Speak naturally or write a message above to begin.
              </p>
            ) : (
              <div className="space-y-4">
                {feed.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg border p-4 font-sans text-sm ${
                      entry.role === 'user'
                        ? 'border-[#D9D5CA] bg-[#F3F0E9]'
                        : 'border-[#A4AD96]/60 bg-[#FAF9F5]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs text-[#77786E]">
                      <span className="font-medium text-[#292D28]">
                        {entry.role === 'user' ? 'You' : `${companion?.name || 'Companion'} (AI simulation)`}
                      </span>
                      {entry.provider && <span>{entry.provider}</span>}
                    </div>
                    <p
                      dir={getLanguageDir(entry.language || (entry.role === 'companion' ? outputLang : selectedLang))}
                      className="leading-relaxed text-[#292D28]"
                    >
                      {entry.text}
                    </p>
                    {translitMap[entry.id] && (
                      <p className="mt-1.5 border-t border-[#D9D5CA] pt-1.5 font-sans text-xs italic text-[#77786E]">
                        Romanized: {translitMap[entry.id]}
                      </p>
                    )}
                    {entry.role === 'companion' &&
                      getLanguageOption(entry.language || outputLang)?.supportsTransliteration &&
                      (entry.language || outputLang) !== 'en-IN' && (
                        <button
                          type="button"
                          onClick={() => void handleTransliterateEntry(entry)}
                          className="mt-1.5 font-sans text-[11px] font-medium text-[#35483A] underline"
                        >
                          Show transliteration
                        </button>
                      )}
                    {entry.role === 'companion' && entry.audioUrl && (
                      <div className="mt-3">
                        <AudioWaveformPlayer
                          src={entry.audioUrl}
                          title="Spoken response"
                          isAiGenerated
                          providerLabel={entry.provider}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="paper-sheet space-y-4 p-6 lg:col-span-4">
            <div className="flex items-center gap-2 border-b border-[#D9D5CA] pb-2">
              <BookOpen className="h-4 w-4 text-[#35483A]" aria-hidden="true" />
              <h2 className="font-editorial text-xl font-normal text-[#292D28]">
                Grounded memories
              </h2>
            </div>
            {citations.length === 0 ? (
              <p className="font-sans text-xs text-[#77786E]">
                Memories referenced during replies appear here for transparency.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {citations.map((cit) => (
                  <li key={cit.id} className="stone-panel p-3">
                    <p className="font-sans text-xs font-medium text-[#292D28]">{cit.title}</p>
                    <p className="mt-0.5 font-sans text-[11px] text-[#77786E]">
                      {cit.category} · {cit.provenance.replace('_', ' ')}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {lastMetrics && (
              <p className="border-t border-[#D9D5CA] pt-3 font-sans text-[11px] text-[#77786E]">
                Last turn:{' '}
                {lastMetrics.total_turn_ms != null ? `${Math.round(lastMetrics.total_turn_ms)} ms` : '—'}
                {!lastMetrics.evidence_sufficient ? ' · Insufficient memory evidence noted' : ''}
              </p>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
