import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Download, Loader2, Mic, Volume2 } from 'lucide-react'
import {
  fetchSettingsState,
  fetchSystemTestAudioWav,
  updateSettingsState,
} from '../lib/api'
import { playWavThroughAudioContext } from '../lib/realtimeAudio'
import { ALL_23_LANGUAGES, getLanguageLabel } from '../lib/languages'
import { applyAccessibilityPrefs } from '../App'
import type { SettingsState } from '../types'
import { PageHeader } from '../components/PageHeader'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function SettingsPage() {
  const [state, setState] = useState<SettingsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testingAudio, setTestingAudio] = useState(false)
  const [micState, setMicState] = useState<'unknown' | 'granted' | 'denied' | 'prompt'>('unknown')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadSettings = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchSettingsState()
      setState(data)
      if (data?.preferences) {
        applyAccessibilityPrefs({
          larger_text: Boolean(data.preferences.larger_text),
          simplified_mode: Boolean(data.preferences.simplified_mode),
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadSettings()
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => setMicState(res.state as 'granted' | 'denied' | 'prompt'))
        .catch(() => setMicState('unknown'))
    }
  }, [])

  const handlePrefChange = async (patch: Partial<SettingsState['preferences']>) => {
    if (!state) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await updateSettingsState(patch)
      setState(updated)
      applyAccessibilityPrefs({
        larger_text: Boolean(updated.preferences.larger_text),
        simplified_mode: Boolean(updated.preferences.simplified_mode),
      })
      setNotice('Preferences saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.')
    } finally {
      setSaving(false)
    }
  }

  const handleRequestMic = async () => {
    setError('')
    setNotice('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('This browser does not support microphone access.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      setMicState('granted')
      setNotice('Microphone access is allowed and ready.')
    } catch {
      setMicState('denied')
      setError('Microphone permission was blocked. Allow microphone access in your browser site settings.')
    }
  }

  const handleTestSpeaker = async () => {
    setTestingAudio(true)
    setError('')
    setNotice('')
    try {
      const wavBuf = await fetchSystemTestAudioWav()
      await playWavThroughAudioContext(wavBuf)
      setNotice('Speaker check played successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not play speaker check.')
    } finally {
      setTestingAudio(false)
    }
  }

  const selectedLangObj = ALL_23_LANGUAGES.find(
    (l) => l.code === (state?.preferences?.default_language || 'te-IN'),
  )

  return (
    <div className="pb-20">
      <section className="band-sage border-b border-[#E4E5DC] pb-10 pt-10 sm:pt-12">
        <div className="archive-shell">
          <PageHeader
            eyebrow="Preferences"
            title="Settings"
            description="Choose your language, sound, accessibility, and privacy preferences."
          />
        </div>
      </section>

      <div className="archive-shell mt-8 space-y-6">
        <ErrorAlert message={error} onRetry={() => void loadSettings()} />

        {notice && (
          <div role="status" className="paper-sheet flex items-center gap-2 border-[#B7C3A9] bg-[#EEF0E8]/65 px-4 py-3 text-sm text-[#28332B]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#304A39]" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {loading || !state ? (
          <div className="space-y-4" role="status" aria-label="Loading settings">
            <div className="skeleton-stone h-28 rounded-2xl" />
            <div className="skeleton-stone h-28 rounded-2xl" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* 1. Language */}
            <section className="paper-sheet space-y-3 p-6">
              <h2 className="font-editorial text-2xl text-[#28332B]">Language</h2>
              <label htmlFor="setting-lang" className="field-label">
                Preferred language
              </label>
              <select
                id="setting-lang"
                disabled={saving}
                value={state.preferences.default_language || 'te-IN'}
                onChange={(e) => void handlePrefChange({ default_language: e.target.value })}
                className="input-field max-w-md"
              >
                {ALL_23_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {getLanguageLabel(l.code)}
                  </option>
                ))}
              </select>
              {selectedLangObj && !selectedLangObj.supportsCloning && (
                <p className="text-xs text-[#8E4C35]">
                  {selectedLangObj.label} supports stories and written translation. Spoken replies are not yet available in this language.
                </p>
              )}
            </section>

            {/* 2. Voice playback preferences */}
            <section className="paper-sheet space-y-4 p-6">
              <h2 className="font-editorial text-2xl text-[#28332B]">Voice playback</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="setting-reply-length" className="field-label">
                    How long replies should be
                  </label>
                  <select
                    id="setting-reply-length"
                    disabled={saving}
                    value={state.preferences.default_response_length}
                    onChange={(e) =>
                      void handlePrefChange({
                        default_response_length: e.target.value as 'concise' | 'balanced' | 'detailed',
                      })
                    }
                    className="input-field"
                  >
                    <option value="concise">Short (1–2 sentences)</option>
                    <option value="balanced">Normal (2–4 sentences)</option>
                    <option value="detailed">Storytelling (4–7 sentences)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="setting-speed" className="field-label">
                    Playback speed
                  </label>
                  <select
                    id="setting-speed"
                    disabled={saving}
                    value={state.preferences.playback_speed || '1.0'}
                    onChange={(e) => void handlePrefChange({ playback_speed: e.target.value })}
                    className="input-field"
                  >
                    <option value="0.9">Slower &amp; clearer (0.9x)</option>
                    <option value="1.0">Natural (1.0x)</option>
                    <option value="1.15">Slightly faster (1.15x)</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={testingAudio || !state.sarvam_api_configured}
                onClick={() => void handleTestSpeaker()}
                className="btn-secondary"
              >
                {testingAudio ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                {testingAudio ? 'Playing speaker check...' : 'Test speaker sound'}
              </button>
              {!state.sarvam_api_configured && (
                <p className="text-xs text-[#747B70]">
                  Speaker voice testing becomes available once voice services are connected.
                </p>
              )}
            </section>

            {/* 3. Microphone permissions */}
            <section className="paper-sheet space-y-3 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-2xl text-[#28332B]">Microphone</h2>
                <ArchiveLabel
                  tone={micState === 'granted' ? 'forest' : micState === 'denied' ? 'terracotta' : 'stone'}
                >
                  {micState === 'granted'
                    ? 'Allowed'
                    : micState === 'denied'
                      ? 'Blocked'
                      : 'Not checked yet'}
                </ArchiveLabel>
              </div>
              <p className="text-sm text-[#747B70]">
                Needed when recording a story or talking with a family companion.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void handleRequestMic()} className="btn-secondary">
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Allow microphone
                </button>
                <label className="inline-flex items-center gap-2.5 text-sm text-[#28332B]">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={state.preferences.auto_vad_enabled}
                    onChange={(e) => void handlePrefChange({ auto_vad_enabled: e.target.checked })}
                  />
                  Automatically detect when I finish speaking
                </label>
              </div>
            </section>

            {/* 4. Notifications */}
            <section className="paper-sheet space-y-3 p-6">
              <h2 className="font-editorial text-2xl text-[#28332B]">Notifications</h2>
              <label className="flex items-start gap-3 text-sm text-[#28332B]">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={state.preferences.notifications_enabled ?? true}
                  onChange={(e) => void handlePrefChange({ notifications_enabled: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  Show gentle in-app reminders for family contributions waiting for review.
                </span>
              </label>
            </section>

            {/* 5. Accessibility preferences */}
            <section className="paper-sheet space-y-3 p-6">
              <h2 className="font-editorial text-2xl text-[#28332B]">Accessibility</h2>
              <div className="space-y-3">
                <label className="flex items-start gap-3 text-sm text-[#28332B]">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={Boolean(state.preferences.larger_text)}
                    onChange={(e) => void handlePrefChange({ larger_text: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium">Larger readable text</span>
                    <span className="block text-xs text-[#747B70]">
                      Increases text and button size across Smritiya AI.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-3 text-sm text-[#28332B]">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={Boolean(state.preferences.simplified_mode)}
                    onChange={(e) => void handlePrefChange({ simplified_mode: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium">Simplified view</span>
                    <span className="block text-xs text-[#747B70]">
                      Hides extra secondary controls for a calmer screen.
                    </span>
                  </span>
                </label>
              </div>
            </section>

            {/* 6. Privacy and data management */}
            <section className="paper-sheet space-y-4 p-6">
              <h2 className="font-editorial text-2xl text-[#28332B]">Privacy &amp; data</h2>
              <div className="space-y-3">
                <label className="flex items-start gap-3 text-sm text-[#28332B]">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={state.preferences.retain_conversation_audio}
                    onChange={(e) =>
                      void handlePrefChange({ retain_conversation_audio: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <span>Save conversation voice clips so I can replay them later.</span>
                </label>
                <label className="flex items-start gap-3 text-sm text-[#28332B]">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={state.preferences.retain_conversation_transcripts}
                    onChange={(e) =>
                      void handlePrefChange({ retain_conversation_transcripts: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <span>Save written conversation transcripts.</span>
                </label>
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <a href="/api/privacy/export" className="btn-secondary">
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download my family data
                </a>
                <Link to="/privacy" className="btn-quiet">
                  Voice consent &amp; deletion
                </Link>
              </div>
            </section>

            {/* 7. Help and support */}
            <section className="paper-sheet space-y-3 p-6">
              <h2 className="font-editorial text-2xl text-[#28332B]">Help &amp; support</h2>
              <div className="space-y-3 text-sm text-[#747B70]">
                <div>
                  <p className="font-semibold text-[#28332B]">Can&apos;t hear sound?</p>
                  <p>Check that your device volume is up, click anywhere inside the page, and press &ldquo;Test speaker sound&rdquo; above.</p>
                </div>
                <div>
                  <p className="font-semibold text-[#28332B]">How does voice permission work?</p>
                  <p>Only upload a voice recording when you have permission from that person or authorized family. You can remove a saved voice at any time from their profile or Privacy &amp; consent.</p>
                </div>
                <div>
                  <p className="font-semibold text-[#28332B]">Is this really my family member speaking?</p>
                  <p>No. Smritiya AI creates a gentle AI simulation based only on the memories and voice samples you save. It does not invent memories or bring back a deceased person.</p>
                </div>
              </div>
            </section>

            {/* 8. About Smritiya */}
            <section className="paper-sheet space-y-2 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-2xl text-[#28332B]">About Smritiya</h2>
                <ArchiveLabel tone={state.sarvam_api_configured ? 'forest' : 'terracotta'}>
                  {state.sarvam_api_configured ? 'Voice service connected' : 'Not connected yet'}
                </ArchiveLabel>
              </div>
              <p className="text-sm leading-relaxed text-[#747B70]">
                <strong className="text-[#28332B]">Smritiya AI — Every Voice Holds a Memory.</strong>{' '}
                Created to help families preserve voices, stories, and warmth across generations and Indian languages.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
