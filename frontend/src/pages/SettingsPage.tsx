import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, Database, KeyRound, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { fetchSettingsState, runSarvamHealthProbe, updateSettingsState } from '../lib/api'
import type { ServiceHealthCheck, SettingsState } from '../types'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function SettingsPage() {
  const [state, setState] = useState<SettingsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [probing, setProbing] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [probeBanner, setProbeBanner] = useState('')
  const [error, setError] = useState('')

  const loadSettings = async () => {
    setLoading(true)
    setError('')
    try {
      setState(await fetchSettingsState())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadSettings()
  }, [])

  const handleRunProbe = async () => {
    setProbing(true)
    setError('')
    setProbeBanner('')
    try {
      const res = await runSarvamHealthProbe()
      setProbeBanner(
        res.probed
          ? 'Live connectivity probes executed and logged below.'
          : res.reason || 'Live probe skipped cleanly because SARVAM_API_KEY is unset.',
      )
      await loadSettings()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health probe failed.')
    } finally {
      setProbing(false)
    }
  }

  const handlePrefToggle = async (
    patch: Partial<SettingsState['preferences']>,
  ) => {
    if (!state) return
    setSavingPrefs(true)
    try {
      const updated = await updateSettingsState(patch)
      setState(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.')
    } finally {
      setSavingPrefs(false)
    }
  }

  const healthByKey = new Map<string, ServiceHealthCheck>(
    (state?.service_health || []).map((h) => [h.service_key, h]),
  )

  return (
    <div>
      <section className="band-midnight archive-grain border-b border-brass/30 pb-10 pt-7 sm:pb-12 sm:pt-9">
        <div className="archive-container relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-3">
            <ArchiveLabel tone="dark">Module XIII · Service Health &amp; Custody Controls</ArchiveLabel>
            <h1 className="font-serif text-4xl font-semibold text-warmwhite sm:text-5xl">
              API Health, Retention &amp; Settings
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-ivory/90 sm:text-base">
              Real backend verification for Sarvam APIs, local storage accounting, usage latency telemetry, and data retention controls. A service reports Healthy only after an actual request succeeds.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunProbe()}
            disabled={probing}
            className="btn-brass"
          >
            {probing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            {probing ? 'Running Live Probes...' : 'Verify Sarvam Connectivity'}
          </button>
        </div>
      </section>

      <section className="band-ivory py-12">
        <div className="archive-container space-y-8">
          <ErrorAlert message={error} onRetry={() => void loadSettings()} />

          {probeBanner && (
            <div role="status" className="rounded-md border border-brass bg-brass-soft/75 p-4 font-sans text-sm text-walnut">
              {probeBanner}
            </div>
          )}

          {loading || !state ? (
            <div className="memoir-sheet p-8" role="status">
              <div className="skeleton-warm h-8 w-1/3 rounded-sm" />
            </div>
          ) : (
            <>
              {/* Key Custody & Storage Summary */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="memoir-sheet p-6 space-y-4">
                  <div className="flex items-center gap-2 border-b border-warmborder pb-3">
                    <KeyRound className="h-5 w-5 text-terracotta-dark" aria-hidden="true" />
                    <h2 className="font-serif text-2xl font-semibold text-ink">Backend Credential Custody</h2>
                  </div>
                  <dl className="divide-y divide-warmborder text-sm">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-ink-muted">SARVAM_API_KEY</dt>
                      <dd className="font-mono font-semibold text-ink">{state.masked_api_key}</dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-ink-muted">Base Endpoint</dt>
                      <dd className="font-mono text-xs text-ink">{state.sarvam_base_url}</dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-ink-muted">STT / Chat / Story Models</dt>
                      <dd className="font-mono text-xs text-walnut">
                        {state.models.stt} · {state.models.conversation} · {state.models.story}
                      </dd>
                    </div>
                  </dl>
                  <p className="font-sans text-xs text-ink-muted">
                    Full secrets never leave `.env` on the backend server or enter browser JavaScript bundles.
                  </p>
                </div>

                <div className="memoir-sheet p-6 space-y-4">
                  <div className="flex items-center gap-2 border-b border-warmborder pb-3">
                    <Database className="h-5 w-5 text-deepforest" aria-hidden="true" />
                    <h2 className="font-serif text-2xl font-semibold text-ink">Local Media Storage Accounting</h2>
                  </div>
                  <p className="font-sans text-sm font-semibold text-walnut">
                    Total archive disk footprint: {formatBytes(state.storage.total_bytes)} across {state.storage.total_files} stored files
                  </p>
                  <dl className="grid grid-cols-2 gap-2 text-xs font-sans">
                    {Object.entries(state.storage.by_category).map(([bucket, info]) => (
                      <div key={bucket} className="rounded-sm border border-warmborder bg-ivory/75 p-2.5">
                        <dt className="uppercase tracking-[0.12em] text-ink-muted">{bucket.replace('_', ' ')}</dt>
                        <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                          {formatBytes(info.bytes)} ({info.files})
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              {/* Service Health Checks */}
              <div className="memoir-sheet p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warmborder pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="h-5 w-5 text-deepforest" aria-hidden="true" />
                    <h2 className="font-serif text-2xl font-semibold text-ink">Verified Service Health Registry</h2>
                  </div>
                  <ArchiveLabel tone={state.sarvam_api_configured ? 'brass' : 'burgundy'}>
                    {state.sarvam_api_configured ? 'Key Present · Run Probe to Verify' : 'SARVAM_API_KEY Unset'}
                  </ArchiveLabel>
                </div>

                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  {[
                    { key: 'sarvam_105b', title: 'Sarvam 105B Conversations' },
                    { key: 'saaras', title: 'Saaras v4 Speech-to-Text' },
                    { key: 'content_studio_ivc', title: 'Content Studio Voice Cloning' },
                    { key: 'bulbul_tts', title: 'Bulbul TTS Alternative' },
                  ].map((svc) => {
                    const rec = healthByKey.get(svc.key)
                    const healthy = rec?.status === 'healthy'
                    return (
                      <div key={svc.key} className="rounded-sm border border-warmborder bg-paper p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-xs font-semibold text-ink">{svc.title}</span>
                          {healthy ? (
                            <CheckCircle2 className="h-4 w-4 text-deepforest shrink-0" aria-hidden="true" />
                          ) : (
                            <ShieldAlert className="h-4 w-4 text-burgundy shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <ArchiveLabel tone={healthy ? 'olive' : rec?.status === 'error' ? 'burgundy' : 'brass'}>
                          {rec ? rec.status.replace('_', ' ') : 'Not Yet Probed'}
                        </ArchiveLabel>
                        <p className="font-sans text-xs text-ink-muted">
                          {rec?.detail || 'Click "Verify Sarvam Connectivity" above to run an actual request probe.'}
                        </p>
                        {rec?.latency_ms != null && (
                          <p className="font-mono text-[11px] text-walnut">Measured: {rec.latency_ms} ms</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Persisted Call & Retention Preferences */}
              <div className="memoir-sheet p-6 space-y-4">
                <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
                  Data Retention &amp; Conversation Defaults
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 font-sans text-xs">
                  <label className="flex items-start gap-2.5 rounded-sm border border-warmborder bg-ivory/75 p-3">
                    <input
                      type="checkbox"
                      disabled={savingPrefs}
                      checked={state.preferences.retain_conversation_audio}
                      onChange={(e) => void handlePrefToggle({ retain_conversation_audio: e.target.checked })}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>Retain AI conversation audio clips locally by default</span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-sm border border-warmborder bg-ivory/75 p-3">
                    <input
                      type="checkbox"
                      disabled={savingPrefs}
                      checked={state.preferences.retain_conversation_transcripts}
                      onChange={(e) => void handlePrefToggle({ retain_conversation_transcripts: e.target.checked })}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>Retain conversation transcripts locally</span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-sm border border-warmborder bg-ivory/75 p-3">
                    <input
                      type="checkbox"
                      disabled={savingPrefs}
                      checked={state.preferences.auto_vad_enabled}
                      onChange={(e) => void handlePrefToggle({ auto_vad_enabled: e.target.checked })}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>Enable hands-free silence VAD endpointing during calls</span>
                  </label>
                  <div className="rounded-sm border border-warmborder bg-ivory/75 p-3">
                    <label htmlFor="pref-res-len" className="block font-semibold uppercase tracking-[0.12em] text-ink-muted mb-1">
                      Default Response Length
                    </label>
                    <select
                      id="pref-res-len"
                      disabled={savingPrefs}
                      value={state.preferences.default_response_length}
                      onChange={(e) =>
                        void handlePrefToggle({
                          default_response_length: e.target.value as 'concise' | 'balanced' | 'detailed',
                        })
                      }
                      className="input-field py-1.5 text-xs"
                    >
                      <option value="concise">Concise (1–2 sentences)</option>
                      <option value="balanced">Balanced Warmth (2–4 sentences)</option>
                      <option value="detailed">Detailed Story (4–7 sentences)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Recent Real API Usage Ledger */}
              <div className="memoir-sheet p-6 space-y-3">
                <h2 className="border-b border-warmborder pb-3 font-serif text-2xl font-semibold text-ink">
                  API Usage &amp; Latency Log ({state.recent_usage.length})
                </h2>
                {state.recent_usage.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    No live Sarvam API calls executed yet. Real request tokens, synthesized characters, and latencies will log here during active calls.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-sans text-xs">
                      <caption className="visually-hidden">Recorded Sarvam API calls and measured latency</caption>
                      <thead>
                        <tr className="border-b border-warmborder text-ink-muted uppercase tracking-[0.12em]">
                          <th scope="col" className="py-2 pr-3">Service / Model</th>
                          <th scope="col" className="py-2 pr-3">Operation</th>
                          <th scope="col" className="py-2 pr-3">Tokens / Chars</th>
                          <th scope="col" className="py-2 pr-3">Latency</th>
                          <th scope="col" className="py-2">Outcome</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warmborder/60">
                        {state.recent_usage.map((u) => (
                          <tr key={u.id}>
                            <td className="py-2 pr-3 font-medium text-ink">{u.service_key} ({u.model})</td>
                            <td className="py-2 pr-3 text-ink-muted">{u.operation}</td>
                            <td className="py-2 pr-3 tabular-nums">{u.tokens_used} tok · {u.chars_used} ch</td>
                            <td className="py-2 pr-3 tabular-nums">{u.latency_ms != null ? `${u.latency_ms} ms` : '—'}</td>
                            <td className="py-2">{u.success ? 'Success' : u.error_message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  )
}
