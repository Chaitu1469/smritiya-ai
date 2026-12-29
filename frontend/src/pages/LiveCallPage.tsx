import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Hand,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  buildConversationWsUrl,
  createConversation,
  endConversation,
  fetchBackendHealth,
  fetchCompanion,
  fetchCompanionTestAudioWav,
  fetchSettingsState,
  sendHttpAudioTurn,
  sendHttpTextTurn,
} from '../lib/api'
import { formatDuration, startWavRecorder, type ActiveRecorder } from '../lib/audioRecorder'
import {
  ALL_23_LANGUAGES,
  STT_LANGUAGE_OPTIONS,
  getLanguageDir,
  getLanguageLabel,
} from '../lib/languages'
import {
  RealtimePcmPlayer,
  startPcmMicStreamer,
  type ActivePcmMicStreamer,
} from '../lib/realtimeAudio'
import type { Companion, HttpTurnResponse } from '../types'
import { AudioLevelVisualizer, type AudioVisualState } from '../components/AudioLevelVisualizer'
import { PersonIdentity } from '../components/PersonIdentity'

/**
 * Exact 11-state connection machine — every state reflects a real transport/session condition.
 */
type ConnectionState =
  | 'IDLE'
  | 'LOADING_COMPANION'
  | 'CREATING_ROOM'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'LISTENING'
  | 'PROCESSING'
  | 'SPEAKING'
  | 'RECONNECTING'
  | 'DISCONNECTED'
  | 'ERROR'
  | 'ENDING'
  | 'ENDED'

type TransportMode = 'websocket' | 'http'

interface LiveFeedEntry {
  id: string
  role: 'user' | 'companion'
  text: string
  language?: string
  voiceMode?: string
  fallbackUsed?: boolean
}

interface RetrievedCitation {
  id: string
  title: string
  category: string
  provenance: string
}

const STATE_LABELS: Record<ConnectionState, string> = {
  IDLE: 'Start talking',
  LOADING_COMPANION: 'Loading companion...',
  CREATING_ROOM: 'Connecting...',
  CONNECTING: 'Connecting...',
  CONNECTED: "You're ready to talk",
  LISTENING: 'Listening...',
  PROCESSING: 'Thinking...',
  SPEAKING: 'Speaking...',
  RECONNECTING: 'Connecting...',
  DISCONNECTED: 'Connection lost',
  ERROR: 'Unable to load companion',
  ENDING: 'Ending conversation...',
  ENDED: 'Conversation ended',
}

const MAX_AUTO_RETRIES = 3

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function toAudioVisualState(state: ConnectionState, micMuted: boolean): AudioVisualState {
  if (state === 'SPEAKING') return 'speaking'
  if (state === 'LISTENING' && !micMuted) return 'listening'
  if (state === 'PROCESSING' || state === 'CONNECTING' || state === 'CREATING_ROOM' || state === 'RECONNECTING') {
    return 'processing'
  }
  if (state === 'ERROR' || state === 'DISCONNECTED') return 'error'
  return 'idle'
}

export function LiveCallPage() {
  const { companionId } = useParams<{ companionId: string }>()
  const navigate = useNavigate()

  const [companion, setCompanion] = useState<Companion | null>(null)
  const [connState, setConnState] = useState<ConnectionState>('IDLE')
  const [transport, setTransport] = useState<TransportMode>('http')
  const [roomId, setRoomId] = useState('')
  const [selectedLang, setSelectedLang] = useState('en-IN')
  const [outputLang, setOutputLang] = useState('en-IN')
  const [responseLength, setResponseLength] = useState<'concise' | 'balanced' | 'detailed'>('balanced')
  const [autoVadEnabled, setAutoVadEnabled] = useState(true)
  const [micMuted, setMicMuted] = useState(false)
  const [speakerMuted, setSpeakerMuted] = useState(false)
  const [isHttpRecording, setIsHttpRecording] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [audioLevel, setAudioLevel] = useState(0)

  const [partialText, setPartialText] = useState('')
  const [streamingReply, setStreamingReply] = useState('')
  const [feed, setFeed] = useState<LiveFeedEntry[]>([])
  const [citations, setCitations] = useState<RetrievedCitation[]>([])
  const [statusNotice, setStatusNotice] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [typedInput, setTypedInput] = useState('')
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [testingSpeaker, setTestingSpeaker] = useState(false)
  const [activeVoiceLabel, setActiveVoiceLabel] = useState('')
  const [sessionSeed, setSessionSeed] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const wsMicRef = useRef<ActivePcmMicStreamer | null>(null)
  const httpRecRef = useRef<ActiveRecorder | null>(null)
  const playerRef = useRef<RealtimePcmPlayer | null>(null)
  const timerRef = useRef<number | null>(null)
  const abortTurnRef = useRef<AbortController | null>(null)
  const reconnectTimerRef = useRef<number | null>(null)
  const reconnectAttemptsRef = useRef(0)
  const mountedRef = useRef(true)
  const endingRef = useRef(false)
  const micMutedRef = useRef(false)
  const connStateRef = useRef<ConnectionState>('IDLE')
  const roomIdRef = useRef('')
  const transportRef = useRef<TransportMode>('http')
  const streamingReplyRef = useRef('')
  const autoVadRef = useRef(true)
  const creatingRoomRef = useRef(false)

  useEffect(() => {
    connStateRef.current = connState
    if (connState !== 'LISTENING' && connState !== 'SPEAKING') {
      setAudioLevel(0)
    }
  }, [connState])

  useEffect(() => {
    micMutedRef.current = micMuted
  }, [micMuted])

  useEffect(() => {
    autoVadRef.current = autoVadEnabled
  }, [autoVadEnabled])

  useEffect(() => {
    roomIdRef.current = roomId
  }, [roomId])

  useEffect(() => {
    transportRef.current = transport
  }, [transport])

  // Load companion profile & saved preferences once
  useEffect(() => {
    mountedRef.current = true
    endingRef.current = false
    if (!companionId) return
    const controller = new AbortController()
    setConnState('LOADING_COMPANION')
    setErrorMessage('')
    Promise.all([
      fetchCompanion(companionId),
      fetchSettingsState().catch(() => null),
    ])
      .then(([comp, settings]) => {
        if (controller.signal.aborted) return
        setCompanion(comp)
        const initLang = comp.preferred_language || settings?.preferences?.default_language || 'en-IN'
        setSelectedLang(initLang)
        setOutputLang(initLang)
        if (settings?.preferences) {
          setResponseLength(settings.preferences.default_response_length || 'balanced')
          setAutoVadEnabled(Boolean(settings.preferences.auto_vad_enabled))
        }
        setActiveVoiceLabel(
          comp.voice_routing_mode === 'CLONED'
            ? 'Cloned voice'
            : comp.voice_routing_mode === 'STANDARD'
              ? 'Standard voice'
              : 'Written replies',
        )
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorMessage("We couldn't load this family member's profile. Please return to Family and try again.")
          setConnState('ERROR')
        }
      })
    return () => {
      mountedRef.current = false
      controller.abort()
    }
  }, [companionId])

  const stopAllMedia = useCallback(async () => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (abortTurnRef.current) {
      abortTurnRef.current.abort()
      abortTurnRef.current = null
    }
    if (httpRecRef.current) {
      httpRecRef.current.cancel()
      httpRecRef.current = null
      setIsHttpRecording(false)
    }
    if (wsMicRef.current) {
      await wsMicRef.current.stop().catch(() => {})
      wsMicRef.current = null
    }
    if (wsRef.current) {
      wsRef.current.onopen = null
      wsRef.current.onmessage = null
      wsRef.current.onerror = null
      wsRef.current.onclose = null
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end' }))
        }
        wsRef.current.close()
      } catch {
        // ignore
      }
      wsRef.current = null
    }
    setAudioLevel(0)
  }, [])

  const ensurePlayer = useCallback(() => {
    if (!playerRef.current) {
      playerRef.current = new RealtimePcmPlayer({
        onPlaybackLevel: (lvl) => {
          if (!mountedRef.current) return
          if (connStateRef.current === 'SPEAKING') {
            setAudioLevel(Math.max(0.03, Math.min(1, lvl)))
          }
        },
        onPlaybackStateChange: (playing) => {
          if (!mountedRef.current) return
          if (playing) {
            setConnState('SPEAKING')
          } else if (connStateRef.current === 'SPEAKING') {
            setAudioLevel(0)
            setConnState(transportRef.current === 'websocket' ? 'LISTENING' : 'CONNECTED')
          }
        },
        onAudioBlockedChange: (blocked) => {
          if (mountedRef.current) setAudioBlocked(blocked)
        },
        onError: () => {
          if (mountedRef.current) {
            setErrorMessage("Audio could not be played. Check your device's sound settings or tap Test audio.")
          }
        },
      })
      playerRef.current.setSpeakerMuted(speakerMuted)
    }
    return playerRef.current
  }, [speakerMuted])

  // Real dual-transport connection lifecycle
  useEffect(() => {
    if (!companionId || !companion) return
    let cancelled = false

    const startElapsedClock = () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = window.setInterval(() => {
        if (mountedRef.current) setElapsedSeconds((s) => s + 1)
      }, 1000)
    }

    const connectHttpRoom = async (existingRoomId?: string) => {
      if (cancelled || endingRef.current) return
      setTransport('http')
      setConnState('CREATING_ROOM')
      setErrorMessage('')
      setStatusNotice('')

      let cid = existingRoomId || roomIdRef.current || ''
      if (!cid) {
        if (creatingRoomRef.current) return
        creatingRoomRef.current = true
        try {
          const room = await createConversation({
            companion_id: companionId,
            language_code: selectedLang || companion.preferred_language || 'en-IN',
            retain_audio: false,
            retain_transcript: true,
          })
          cid = room.id
        } finally {
          creatingRoomRef.current = false
        }
      }
      if (cancelled || endingRef.current) return
      setRoomId(cid)
      setConnState('CONNECTED')
      reconnectAttemptsRef.current = 0
      startElapsedClock()
    }

    const connectWebsocket = async (): Promise<boolean> => {
      if (cancelled || endingRef.current) return false
      setTransport('websocket')
      setConnState('CONNECTING')
      ensurePlayer()

      return new Promise<boolean>((resolve) => {
        let settled = false
        let ready = false
        const finish = (ok: boolean) => {
          if (!settled) {
            settled = true
            window.clearTimeout(handshakeTimeout)
            resolve(ok)
          }
        }

        const ws = new WebSocket(buildConversationWsUrl(companionId))
        wsRef.current = ws

        const handshakeTimeout = window.setTimeout(() => {
          if (!ready) {
            ws.close()
            finish(false)
          }
        }, 4500)

        ws.onopen = () => {
          if (cancelled || endingRef.current) {
            ws.close()
            finish(false)
            return
          }
          ws.send(
            JSON.stringify({
              type: 'start',
              language_code: selectedLang || companion.preferred_language || 'en-IN',
              input_language: selectedLang || companion.preferred_language || 'en-IN',
              output_language: outputLang || companion.preferred_language || 'en-IN',
              response_length: responseLength,
              retain_audio: true,
              retain_transcript: true,
              auto_barge_in: true,
            }),
          )
        }

        ws.onmessage = async (event) => {
          if (cancelled || endingRef.current) return
          try {
            const payload = JSON.parse(event.data as string) as Record<string, unknown>
            const t = String(payload.type || '')

            if (t === 'session.ready') {
              ready = true
              setRoomId(String(payload.conversation_id || ''))
              setConnState(payload.stt_connected === false ? 'CONNECTED' : 'LISTENING')
              reconnectAttemptsRef.current = 0
              startElapsedClock()
              finish(true)

              if (payload.stt_connected !== false) {
                try {
                  const mic = await startPcmMicStreamer({
                    isAiSpeaking: () => connStateRef.current === 'SPEAKING',
                    onPcmBase64: (b64) => {
                      if (ws.readyState === WebSocket.OPEN && !micMutedRef.current) {
                        ws.send(JSON.stringify({ type: 'audio_input', audio: b64 }))
                      }
                    },
                    onLevel: (lvl) => {
                      if (connStateRef.current === 'LISTENING' && !micMutedRef.current) {
                        setAudioLevel(lvl)
                      }
                    },
                    onSpeechStart: () => {
                      if (connStateRef.current === 'SPEAKING' && ws.readyState === WebSocket.OPEN) {
                        playerRef.current?.interrupt()
                        ws.send(JSON.stringify({ type: 'interrupt' }))
                      }
                    },
                    onSpeechEnd: () => {
                      if (autoVadRef.current && !micMutedRef.current && connStateRef.current === 'LISTENING' && ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ type: 'speech_end' }))
                      }
                    },
                  })
                  if (cancelled) {
                    await mic.stop()
                  } else {
                    mic.setMuted(micMutedRef.current)
                    wsMicRef.current = mic
                  }
                } catch {
                  setStatusNotice('Microphone access is unavailable. You can still type messages below.')
                }
              }
            } else if (t === 'state') {
              const s = String(payload.state || '')
              if (s === 'listening') setConnState('LISTENING')
              else if (s === 'transcribing' || s === 'understanding' || s === 'retrieving_memories' || s === 'generating_response' || s === 'generating_cloned_speech') {
                setConnState('PROCESSING')
              } else if (s === 'playing_audio') setConnState('SPEAKING')
              else if (s === 'interrupted') setConnState('CONNECTED')
            } else if (t === 'transcript.partial') {
              setPartialText(String(payload.text || ''))
            } else if (t === 'transcript.final') {
              const txt = String(payload.text || '')
              setPartialText('')
              if (txt) {
                setFeed((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', text: txt }])
              }
            } else if (t === 'memories.retrieved') {
              setCitations((payload.items as RetrievedCitation[]) || [])
            } else if (t === 'assistant.delta') {
              streamingReplyRef.current += String(payload.text || '')
              setStreamingReply(streamingReplyRef.current)
            } else if (t === 'audio.chunk') {
              const p = ensurePlayer()
              setConnState('SPEAKING')
              p.enqueuePcmBase64(String(payload.pcm_b64 || ''), Number(payload.sample_rate || 22050))
            } else if (t === 'interrupted') {
              playerRef.current?.interrupt()
              streamingReplyRef.current = ''
              setStreamingReply('')
              setConnState('LISTENING')
            } else if (t === 'turn.complete') {
              const turn = payload.assistant_turn as
                | { id?: string; text?: string; detected_language?: string; voice_mode_used?: string; fallback_used?: boolean }
                | undefined
              if (turn?.text) {
                setFeed((prev) => [
                  ...prev,
                  {
                    id: turn.id || `${Date.now()}-a`,
                    role: 'companion',
                    text: turn.text || '',
                    language: turn.detected_language,
                    voiceMode: turn.voice_mode_used,
                    fallbackUsed: turn.fallback_used,
                  },
                ])
                if (turn.voice_mode_used === 'CLONED') setActiveVoiceLabel('Cloned voice')
                else if (turn.voice_mode_used === 'STANDARD') setActiveVoiceLabel('Standard voice')
              }
              streamingReplyRef.current = ''
              setStreamingReply('')
              if (payload.warning) {
                setStatusNotice(String(payload.warning))
              }
            } else if (t === 'error') {
              if (payload.recoverable === false) {
                setErrorMessage("We couldn't connect to the conversation. Check your internet connection and try again.")
                setConnState('ERROR')
              } else {
                setStatusNotice(String(payload.message || 'Please try again.'))
              }
            }
          } catch {
            // ignore malformed frame
          }
        }

        ws.onerror = () => {
          if (!ready) finish(false)
        }

        ws.onclose = () => {
          if (!ready) {
            finish(false)
            return
          }
          if (!cancelled && !endingRef.current) {
            setConnState('DISCONNECTED')
            if (reconnectAttemptsRef.current < MAX_AUTO_RETRIES) {
              const delayMs = 1000 * 2 ** reconnectAttemptsRef.current
              reconnectAttemptsRef.current += 1
              setConnState('RECONNECTING')
              reconnectTimerRef.current = window.setTimeout(() => {
                if (mountedRef.current && !endingRef.current) {
                  setSessionSeed((n) => n + 1)
                }
              }, delayMs)
            }
          }
        }
      })
    }

    const initialize = async () => {
      await stopAllMedia()
      setConnState('CONNECTING')
      setErrorMessage('')
      setStatusNotice('')

      try {
        const health = await fetchBackendHealth()
        if (cancelled || endingRef.current) return
        if (!health.database_available) {
          setErrorMessage(
            health.database_note ||
              'Persistent database is not configured yet. Family profiles cannot be loaded reliably until PostgreSQL is connected.',
          )
          setConnState('ERROR')
          return
        }
        if (!health.sarvam_api_configured) {
          setErrorMessage('Voice service is not connected yet. Check your server configuration and try again.')
          setConnState('ERROR')
          return
        }

        if (health.websocket_supported) {
          const wsOk = await connectWebsocket()
          if (wsOk || cancelled || endingRef.current) return
        }

        // Seamless genuine HTTP room transport (used on Vercel Serverless & WS fallback)
        await connectHttpRoom()
      } catch {
        if (!cancelled && !endingRef.current) {
          setConnState('DISCONNECTED')
          setErrorMessage("We couldn't connect to the conversation. Check your internet connection and try again.")
        }
      }
    }

    void initialize()

    return () => {
      cancelled = true
      void stopAllMedia()
    }
  }, [companionId, companion?.id, sessionSeed])

  useEffect(() => {
    return () => {
      void stopAllMedia()
      void playerRef.current?.close()
      playerRef.current = null
    }
  }, [stopAllMedia])

  const isConnected =
    connState === 'CONNECTED' ||
    connState === 'LISTENING' ||
    connState === 'PROCESSING' ||
    connState === 'SPEAKING'

  const isDisconnected = connState === 'DISCONNECTED' || connState === 'ERROR'
  const canSendInput =
    Boolean(roomId) &&
    (connState === 'CONNECTED' || connState === 'LISTENING') &&
    (transport === 'http' || wsRef.current?.readyState === WebSocket.OPEN)

  const handleReconnect = () => {
    reconnectAttemptsRef.current = 0
    setErrorMessage('')
    setStatusNotice('')
    setConnState('RECONNECTING')
    setSessionSeed((n) => n + 1)
  }

  const playTurnAudio = async (res: HttpTurnResponse) => {
    const b64 = res.audio_b64 || res.assistant_turn?.audio_b64
    if (!b64) return
    const p = ensurePlayer()
    try {
      setConnState('SPEAKING')
      await p.playWavArrayBuffer(base64ToArrayBuffer(b64))
    } catch {
      setAudioBlocked(true)
      setStatusNotice("Audio could not be played automatically. Tap Enable audio or Test audio.")
    } finally {
      if (mountedRef.current && connStateRef.current === 'SPEAKING') {
        setConnState('CONNECTED')
      }
    }
  }

  const appendHttpTurn = (res: HttpTurnResponse) => {
    if (res.user_transcript) {
      setFeed((prev) => [
        ...prev,
        { id: `${Date.now()}-u`, role: 'user', text: res.user_transcript || '' },
      ])
    }
    const turn = res.assistant_turn
    if (turn?.text) {
      setFeed((prev) => [
        ...prev,
        {
          id: turn.id || `${Date.now()}-a`,
          role: 'companion',
          text: turn.text,
          language: turn.detected_language,
          voiceMode: turn.voice_mode_used || res.voice_mode_used,
          fallbackUsed: turn.fallback_used ?? res.fallback_used,
        },
      ])
    }
    const usedMode = res.voice_mode_used || turn?.voice_mode_used
    if (usedMode === 'CLONED') setActiveVoiceLabel('Cloned voice')
    else if (usedMode === 'STANDARD') setActiveVoiceLabel('Standard voice')
    if (res.warning) {
      setStatusNotice(res.warning)
    }
  }

  const handleHttpToggleRecord = async () => {
    if (!canSendInput && !isHttpRecording) return
    const p = ensurePlayer()
    void p.unlock()

    if (!isHttpRecording) {
      setErrorMessage('')
      setStatusNotice('')
      try {
        const rec = await startWavRecorder((lvl) => {
          if (!micMutedRef.current) setAudioLevel(lvl)
        })
        httpRecRef.current = rec
        setIsHttpRecording(true)
        setConnState('LISTENING')
      } catch {
        setErrorMessage('Microphone access is unavailable. Please allow microphone access in your browser settings.')
      }
      return
    }

    // Stop & send genuine WAV clip to backend Saaras STT + Sarvam 105B + TTS
    const rec = httpRecRef.current
    httpRecRef.current = null
    setIsHttpRecording(false)
    setAudioLevel(0)
    if (!rec || !roomIdRef.current) return

    try {
      const stopped = await rec.stop()
      if (stopped.file.size === 0) {
        setConnState('CONNECTED')
        setStatusNotice("We couldn't detect speech in that recording. Please try speaking again.")
        return
      }
      setConnState('PROCESSING')
      abortTurnRef.current?.abort()
      const ctrl = new AbortController()
      abortTurnRef.current = ctrl

      const fd = new FormData()
      fd.append('file', stopped.file)
      fd.append('language_code', selectedLang)
      fd.append('output_language', outputLang)
      fd.append('response_length', responseLength)

      const res = await sendHttpAudioTurn(roomIdRef.current, fd, ctrl.signal)
      if (!mountedRef.current || ctrl.signal.aborted) return
      appendHttpTurn(res)
      await playTurnAudio(res)
      if (mountedRef.current && connStateRef.current !== 'SPEAKING') setConnState('CONNECTED')
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (mountedRef.current) setConnState('CONNECTED')
        return
      }
      setStatusNotice(
        err instanceof Error
          ? err.message
          : "We couldn't process that recording. Try again or type a message.",
      )
      if (mountedRef.current) setConnState('CONNECTED')
    }
  }

  const handleSendTextTurn = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = typedInput.trim()
    if (!clean || !canSendInput) return
    const p = ensurePlayer()
    void p.unlock()
    setTypedInput('')
    setErrorMessage('')
    setStatusNotice('')

    if (transport === 'websocket' && wsRef.current?.readyState === WebSocket.OPEN) {
      setFeed((prev) => [...prev, { id: `${Date.now()}-tu`, role: 'user', text: clean }])
      wsRef.current.send(
        JSON.stringify({
          type: 'text_turn',
          text: clean,
          language_code: selectedLang,
          response_length: responseLength,
        }),
      )
      return
    }

    // Genuine HTTP room turn
    setFeed((prev) => [...prev, { id: `${Date.now()}-tu`, role: 'user', text: clean }])
    setConnState('PROCESSING')
    abortTurnRef.current?.abort()
    const ctrl = new AbortController()
    abortTurnRef.current = ctrl
    try {
      const res = await sendHttpTextTurn(
        roomIdRef.current,
        {
          text: clean,
          language_code: selectedLang,
          output_language: outputLang,
          response_length: responseLength,
        },
        ctrl.signal,
      )
      if (!mountedRef.current || ctrl.signal.aborted) return
      appendHttpTurn(res)
      await playTurnAudio(res)
      if (mountedRef.current && connStateRef.current !== 'SPEAKING') setConnState('CONNECTED')
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        if (mountedRef.current) setConnState('CONNECTED')
        return
      }
      setConnState('CONNECTED')
      setStatusNotice(err instanceof Error ? err.message : 'Unable to send message right now.')
    }
  }

  const handleFlushSpeech = () => {
    if (transport === 'http') {
      void handleHttpToggleRecord()
      return
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'speech_end' }))
    }
  }

  const handleToggleMic = () => {
    const next = !micMuted
    setMicMuted(next)
    wsMicRef.current?.setMuted(next)
  }

  const handleToggleSpeaker = () => {
    const next = !speakerMuted
    setSpeakerMuted(next)
    playerRef.current?.setSpeakerMuted(next)
  }

  const handlePauseReply = () => {
    abortTurnRef.current?.abort()
    abortTurnRef.current = null
    playerRef.current?.interrupt()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'interrupt' }))
    }
    setConnState(transport === 'websocket' ? 'LISTENING' : 'CONNECTED')
  }

  const handleTestAudio = async () => {
    if (!companion) return
    setTestingSpeaker(true)
    setStatusNotice('')
    setErrorMessage('')
    try {
      const p = ensurePlayer()
      await p.unlock()
      const { buffer, voiceMode, fallbackUsed } = await fetchCompanionTestAudioWav(companion.id)
      await p.playWavArrayBuffer(buffer)
      setStatusNotice(
        fallbackUsed
          ? 'Speaker check played using a standard voice (saved voice clone is temporarily unavailable).'
          : voiceMode === 'CLONED'
            ? 'Speaker check played using the saved cloned voice.'
            : 'Speaker check played using the standard voice.',
      )
    } catch {
      setErrorMessage("Audio could not be played. Check your device's sound settings or tap Test audio.")
    } finally {
      setTestingSpeaker(false)
    }
  }

  const handleEndCall = async () => {
    endingRef.current = true
    setConnState('ENDING')
    await stopAllMedia()
    if (roomIdRef.current) {
      await endConversation(roomIdRef.current).catch(() => {})
    }
    navigate(companion ? `/companions/${companion.id}` : '/companions')
  }

  const haloScale =
    (connState === 'LISTENING' && !micMuted) || connState === 'SPEAKING'
      ? 1 + Math.min(0.18, audioLevel * 0.24)
      : 1

  return (
    <div className="call-sanctuary min-h-[calc(100vh-4.25rem)] pb-24 pt-6 text-[#F6F5F0] sm:pt-8 md:pb-16">
      <div className="archive-shell space-y-6">
        {/* Top tranquil room bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F6F5F0]/15 pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={companion ? `/companions/${companion.id}` : '/call'}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#F6F5F0]/25 bg-[#FFFFFF]/10 px-4 py-1.5 font-sans text-sm font-medium text-[#FFFFFF] transition hover:bg-[#FFFFFF]/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to profile
            </Link>
            <span className="inline-flex items-center rounded-full border border-[#D78F77]/45 bg-[#D78F77]/15 px-3.5 py-1 text-xs font-semibold text-[#F3DCD0]">
              AI companion · Not the real person
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-sans text-xs text-[#B7C3A9]">
            <span className="tabular-nums font-semibold text-[#FFFFFF]">{formatDuration(elapsedSeconds)}</span>
            <span>{getLanguageLabel(outputLang)}</span>
            {activeVoiceLabel && (
              <span className="inline-flex items-center rounded-full border border-[#F6F5F0]/20 bg-[#FFFFFF]/10 px-3 py-0.5 font-semibold text-[#EEF0E8]">
                {activeVoiceLabel}
              </span>
            )}
          </div>
        </div>

        {/* Listening Sanctuary */}
        <section className="space-y-5 rounded-[2.25rem] border border-[#F6F5F0]/15 bg-[#FFFFFF]/[0.07] p-5 shadow-floating backdrop-blur-md sm:p-8">
          <div className="flex flex-col items-center space-y-4 text-center">
            <div className="relative flex items-center justify-center p-2.5">
              <div
                aria-hidden="true"
                style={{
                  transform: `scale(${haloScale})`,
                  opacity: audioLevel > 0.02 ? 0.35 + audioLevel * 0.5 : 0.16,
                }}
                className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                  connState === 'SPEAKING' ? 'bg-[#D78F77]' : 'bg-[#B7C3A9]'
                }`}
              />
              <PersonIdentity
                name={companion?.name || 'Family member'}
                photoUrl={companion?.photo_url}
                variant="circle"
                size="xl"
                tone="peach"
                className="relative z-10 h-28 w-28 border-4 border-[#F6F5F0]/25 text-4xl sm:h-32 sm:w-32 sm:text-5xl"
              />
            </div>

            <div className="space-y-1">
              <h1 className="font-editorial text-3xl font-normal text-[#FFFFFF] sm:text-5xl">
                {companion?.name || (isDisconnected ? 'Unable to load companion' : 'Loading companion...')}
              </h1>
              {companion?.relationship && (
                <p className="font-sans text-sm text-[#B7C3A9]">{companion.relationship}</p>
              )}
            </div>
          </div>

          <AudioLevelVisualizer
            theme="dark"
            mode={toAudioVisualState(connState, micMuted)}
            level={audioLevel}
            label={STATE_LABELS[connState]}
          />

          {(partialText || streamingReply) && (
            <div className="space-y-2 rounded-2xl border border-[#F6F5F0]/15 bg-[#213529]/70 p-4 font-sans text-sm">
              {partialText && <p className="italic text-[#B7C3A9]">You: {partialText}</p>}
              {streamingReply && (
                <p className="text-[#FFFFFF]">
                  <span className="font-semibold text-[#F3DCD0]">{companion?.name}:</span> {streamingReply}
                </p>
              )}
            </div>
          )}

          {audioBlocked && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D78F77]/55 bg-[#D78F77]/20 p-4 font-sans text-xs text-[#F3DCD0]"
            >
              <span>Tap Enable audio so your browser allows sound playback.</span>
              <button
                type="button"
                onClick={() => void ensurePlayer().unlock()}
                className="btn-coral px-4 py-1.5 text-xs"
              >
                Enable audio
              </button>
            </div>
          )}

          {statusNotice && !isDisconnected && (
            <div
              role="status"
              className="rounded-2xl border border-[#B7C3A9]/45 bg-[#B7C3A9]/15 p-3.5 font-sans text-xs text-[#EEF0E8]"
            >
              {statusNotice}
            </div>
          )}

          {isDisconnected ? (
            <div
              role="alert"
              className="space-y-4 rounded-2xl border border-[#D78F77]/60 bg-[#D78F77]/15 p-6 text-center"
            >
              <AlertCircle className="mx-auto h-6 w-6 text-[#F3DCD0]" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-[#FFFFFF]">
                  {companion
                    ? 'We lost the connection. Your saved memories are safe. Please reconnect to continue.'
                    : "We couldn't load this family member right now."}
                </p>
                {errorMessage && <p className="text-xs text-[#F3DCD0]/90">{errorMessage}</p>}
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!companion) {
                      window.location.reload()
                    } else {
                      handleReconnect()
                    }
                  }}
                  className="btn-coral px-7"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  {companion ? 'Reconnect' : 'Try again'}
                </button>
                <button type="button" onClick={() => void handleEndCall()} className="btn-ghost-light">
                  Back to Family
                </button>
              </div>
            </div>
          ) : (
            <>
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-[#D78F77]/60 bg-[#D78F77]/20 p-3.5 text-xs text-[#F3DCD0]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Active Controls — enabled ONLY when room & transport are truly ready */}
              <div className="flex flex-wrap items-center justify-center gap-3 border-t border-[#F6F5F0]/15 pt-5">
                {transport === 'http' ? (
                  <button
                    type="button"
                    disabled={!canSendInput && !isHttpRecording}
                    onClick={() => void handleHttpToggleRecord()}
                    className={isHttpRecording ? 'btn-coral text-sm' : 'btn-ghost-light text-sm'}
                  >
                    {isHttpRecording ? (
                      <>
                        <Square className="h-4 w-4" aria-hidden="true" />
                        Stop &amp; send speech
                      </>
                    ) : connState === 'PROCESSING' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        Thinking...
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        Start speaking
                      </>
                    )}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!isConnected}
                      onClick={handleToggleMic}
                      className={`btn-ghost-light text-sm ${micMuted ? 'border-[#D78F77] bg-[#D78F77]/25 text-[#F3DCD0]' : ''}`}
                    >
                      {micMuted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
                      {micMuted ? 'Unmute mic' : 'Mute mic'}
                    </button>
                    <button
                      type="button"
                      disabled={!canSendInput}
                      onClick={handleFlushSpeech}
                      className="btn-ghost-light text-sm"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Send speech
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={connState !== 'SPEAKING' && connState !== 'PROCESSING'}
                  onClick={handlePauseReply}
                  className="btn-ghost-light text-sm"
                >
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  Pause AI reply
                </button>

                <button type="button" onClick={handleToggleSpeaker} className="btn-ghost-light text-sm">
                  {speakerMuted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
                  {speakerMuted ? 'Speaker muted' : 'Speaker on'}
                </button>

                <button
                  type="button"
                  disabled={!companion || testingSpeaker}
                  onClick={() => void handleTestAudio()}
                  className="btn-ghost-light text-sm"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  {testingSpeaker ? 'Testing...' : 'Test audio'}
                </button>

                <button type="button" onClick={() => void handleEndCall()} className="btn-coral text-sm">
                  <PhoneOff className="h-4 w-4" aria-hidden="true" />
                  End conversation
                </button>
              </div>

              {/* Message input (also works hands-free when mic is unavailable) */}
              <form onSubmit={(e) => void handleSendTextTurn(e)} className="flex flex-wrap gap-2.5">
                <input
                  type="text"
                  disabled={!canSendInput}
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  placeholder={
                    canSendInput
                      ? `Write a message to ${companion?.name || 'companion'}...`
                      : 'Connecting to conversation...'
                  }
                  aria-label="Write a message"
                  className="min-h-[48px] flex-1 rounded-full border border-[#F6F5F0]/25 bg-[#213529]/75 px-5 py-2.5 text-sm text-[#FFFFFF] placeholder:text-[#B7C3A9]/80 focus:border-[#D78F77] focus:outline-none disabled:opacity-55"
                />
                <button type="submit" disabled={!canSendInput || !typedInput.trim()} className="btn-coral px-7">
                  Send
                </button>
              </form>
            </>
          )}

          {/* Collapsible preferences */}
          <details className="rounded-2xl border border-[#F6F5F0]/15 bg-[#213529]/50 px-5 py-3.5 font-sans text-sm text-[#EEF0E8]">
            <summary className="cursor-pointer list-none font-semibold text-[#FFFFFF] hover:text-[#F3DCD0]">
              Language &amp; sound options
            </summary>
            <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
              <label className="space-y-1">
                <span>Language you speak</span>
                <select
                  value={selectedLang}
                  onChange={(e) => setSelectedLang(e.target.value)}
                  className="input-field py-2 text-xs"
                >
                  {STT_LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.code === 'unknown' ? 'Auto-detect language' : getLanguageLabel(l.code)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Reply language</span>
                <select
                  value={outputLang}
                  onChange={(e) => setOutputLang(e.target.value)}
                  className="input-field py-2 text-xs"
                >
                  {ALL_23_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {getLanguageLabel(l.code)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Reply length</span>
                <select
                  value={responseLength}
                  onChange={(e) => setResponseLength(e.target.value as 'concise' | 'balanced' | 'detailed')}
                  className="input-field py-2 text-xs"
                >
                  <option value="concise">Short (1–2 sentences)</option>
                  <option value="balanced">Normal (2–4 sentences)</option>
                  <option value="detailed">Detailed (4–7 sentences)</option>
                </select>
              </label>
            </div>
          </details>
        </section>

        {/* Transcript & Referenced Memories */}
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-[2rem] border border-[#F6F5F0]/15 bg-[#FFFFFF]/[0.06] p-6 lg:col-span-8">
            <h2 className="border-b border-[#F6F5F0]/15 pb-3 font-editorial text-2xl font-normal text-[#FFFFFF]">
              Conversation transcript
            </h2>
            {feed.length === 0 ? (
              <p className="font-sans text-sm text-[#B7C3A9]">
                Speak naturally or write a message above to begin.
              </p>
            ) : (
              <div className="space-y-4">
                {feed.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-2xl border p-4 font-sans text-sm ${
                      entry.role === 'user'
                        ? 'border-[#F6F5F0]/15 bg-[#213529]/65 text-[#F6F5F0]'
                        : 'border-[#D78F77]/30 bg-[#FFFFFF] text-[#28332B]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs opacity-75">
                      <span className="font-semibold">
                        {entry.role === 'user' ? 'You' : `${companion?.name || 'Companion'} (AI)`}
                      </span>
                      {entry.role === 'companion' && entry.voiceMode && (
                        <span>
                          {entry.voiceMode === 'CLONED'
                            ? 'Cloned voice'
                            : entry.fallbackUsed
                              ? 'Standard voice (backup)'
                              : 'Standard voice'}
                        </span>
                      )}
                    </div>
                    <p dir={getLanguageDir(entry.language || outputLang)} className="leading-relaxed">
                      {entry.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="space-y-4 rounded-[2rem] border border-[#F6F5F0]/15 bg-[#FFFFFF]/[0.06] p-6 lg:col-span-4">
            <div className="flex items-center gap-2 border-b border-[#F6F5F0]/15 pb-3">
              <BookOpen className="h-4 w-4 text-[#D78F77]" aria-hidden="true" />
              <h2 className="font-editorial text-2xl font-normal text-[#FFFFFF]">
                Grounded memories
              </h2>
            </div>
            {citations.length === 0 ? (
              <p className="font-sans text-sm text-[#B7C3A9]">
                Saved memories used during replies appear here for transparency.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {citations.map((cit) => (
                  <li key={cit.id} className="rounded-2xl border border-[#F6F5F0]/15 bg-[#213529]/70 p-3.5">
                    <p className="font-sans text-xs font-semibold text-[#FFFFFF]">{cit.title}</p>
                    <p className="mt-0.5 font-sans text-[11px] text-[#B7C3A9]">{cit.category}</p>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
