import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, Database, Globe2, KeyRound, Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { fetchSettingsState, runSarvamHealthProbe, updateSettingsState } from '../lib/api'
import { formatBytes } from '../lib/audioRecorder'
import { SUPPORTED_LANGUAGES } from '../lib/languages'
import type { ServiceHealthCheck, SettingsState } from '../types'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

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
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2.5">
            <ArchiveLabel tone="accent">Diagnostics · Custody &amp; Configuration</ArchiveLabel>
            <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
              API Health, Retention &amp; Settings
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#9AA7BA]">
              Real backend verification for Sarvam APIs, local storage accounting, language capabilities, and retention settings. Services only report Healthy after an actual API probe succeeds.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunProbe()}
            disabled={probing}
            className="btn-voice"
          >
            {probing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            {probing ? 'Running Live Probes...' : 'Verify Sarvam Connectivity'}
          </button>
        </div>
      </section>

      <div className="studio-container mt-8 space-y-8">
        <ErrorAlert message={error} onRetry={() => void loadSettings()} />

        {probeBanner && (
          <div role="status" className="rounded-lg border border-[#46D9C6]/45 bg-[#121A29] p-4 font-sans text-sm text-[#A5F3E5]">
            {probeBanner}
          </div>
        )}

        {loading || !state ? (
          <div className="surface-card p-8" role="status">
            <div className="skeleton-dark h-8 w-1/3 rounded" />
          </div>
        ) : (
          <>
            {/* Key Custody & Local Storage */}
            <div className="grid gap-6 md:grid-cols-2">
              <div className="surface-card p-6 space-y-4">
                <div className="flex items-center gap-2.5 border-b border-[#243047] pb-3">
                  <KeyRound className="h-5 w-5 text-[#46D9C6]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">Backend Credential Custody</h2>
                </div>
                <dl className="divide-y divide-[#243047] text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#9AA7BA]">SARVAM_API_KEY</dt>
                    <dd className="font-mono-data font-semibold text-[#4DD4A5]">{state.masked_api_key}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#9AA7BA]">Base Endpoint</dt>
                    <dd className="font-mono-data text-xs text-[#F4F6FC]">{state.sarvam_base_url}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5 gap-3">
                    <dt className="text-[#9AA7BA]">Models</dt>
                    <dd className="font-mono-data text-xs text-right text-[#C4BCFF]">
                      {state.models.stt} · {state.models.conversation} · {state.models.story}
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-[#64748B]">
                  Secrets remain strictly server-side inside gitignored <code className="text-[#A5F3E5]">backend/.env</code> and never enter browser code or logs.
                </p>
              </div>

              <div className="surface-card p-6 space-y-4">
                <div className="flex items-center gap-2.5 border-b border-[#243047] pb-3">
                  <Database className="h-5 w-5 text-[#8B7CFF]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">Local Media Storage</h2>
                </div>
                <p className="font-mono-data text-sm font-semibold text-[#46D9C6]">
                  {formatBytes(state.storage.total_bytes)} across {state.storage.total_files} stored files
                </p>
                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  {Object.entries(state.storage.by_category).map(([bucket, info]) => (
                    <div key={bucket} className="rounded-lg border border-[#243047] bg-[#0D1220] p-3">
                      <dt className="font-mono-data uppercase tracking-[0.1em] text-[#64748B]">{bucket.replace('_', ' ')}</dt>
                      <dd className="mt-1 font-mono-data font-semibold text-[#F4F6FC]">
                        {formatBytes(info.bytes)} ({info.files})
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            {/* Verified Service Health */}
            <div className="surface-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243047] pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-[#46D9C6]" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">Verified Service Health Registry</h2>
                </div>
                <ArchiveLabel tone={state.sarvam_api_configured ? 'emerald' : 'danger'}>
                  {state.sarvam_api_configured ? 'Key Configured · Probe to Verify' : 'SARVAM_API_KEY Unset'}
                </ArchiveLabel>
              </div>

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: 'sarvam_105b', title: 'Sarvam 105B Conversations' },
                  { key: 'saaras', title: 'Saaras v4 Speech-to-Text' },
                  { key: 'content_studio_ivc', title: 'Instant Voice Cloning' },
                  { key: 'bulbul_tts', title: 'Bulbul TTS Alternative' },
                ].map((svc) => {
                  const rec = healthByKey.get(svc.key)
                  const healthy = rec?.status === 'healthy'
                  return (
                    <div key={svc.key} className="rounded-xl border border-[#243047] bg-[#0D1220] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-xs font-semibold text-[#F4F6FC]">{svc.title}</span>
                        {healthy ? (
                          <CheckCircle2 className="h-4 w-4 text-[#4DD4A5] shrink-0" aria-hidden="true" />
                        ) : (
                          <ShieldAlert className="h-4 w-4 text-[#8B7CFF] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <ArchiveLabel tone={healthy ? 'emerald' : rec?.status === 'error' ? 'danger' : 'accent'}>
                        {rec ? rec.status.replace('_', ' ') : 'Not Yet Probed'}
                      </ArchiveLabel>
                      <p className="text-xs leading-relaxed text-[#9AA7BA]">
                        {rec?.detail || 'Click "Verify Sarvam Connectivity" above to run an actual request probe.'}
                      </p>
                      {rec?.latency_ms != null && (
                        <p className="font-mono-data text-[11px] text-[#46D9C6]">Measured: {rec.latency_ms} ms</p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Language Capabilities */}
            <div className="surface-card p-6 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#243047] pb-3">
                <Globe2 className="h-5 w-5 text-[#8B7CFF]" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-[#F4F6FC]">Supported Language Capabilities</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_LANGUAGES.map((l) => (
                  <ArchiveLabel key={l.code} tone="muted">
                    {l.label} ({l.nativeName}) · {l.code}
                  </ArchiveLabel>
                ))}
              </div>
            </div>

            {/* Retention & Call Defaults */}
            <div className="surface-card p-6 space-y-4">
              <h2 className="border-b border-[#243047] pb-3 font-display text-xl font-semibold text-[#F4F6FC]">
                Data Retention &amp; Conversation Defaults
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs text-[#9AA7BA]">
                <label className="flex items-start gap-2.5 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={state.preferences.retain_conversation_audio}
                    onChange={(e) => void handlePrefToggle({ retain_conversation_audio: e.target.checked })}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>Retain AI conversation audio clips locally by default</span>
                </label>
                <label className="flex items-start gap-2.5 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={state.preferences.retain_conversation_transcripts}
                    onChange={(e) => void handlePrefToggle({ retain_conversation_transcripts: e.target.checked })}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>Retain conversation transcripts locally</span>
                </label>
                <label className="flex items-start gap-2.5 rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={state.preferences.auto_vad_enabled}
                    onChange={(e) => void handlePrefToggle({ auto_vad_enabled: e.target.checked })}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>Enable hands-free silence VAD endpointing during calls</span>
                </label>
                <div className="rounded-lg border border-[#243047] bg-[#0D1220] p-3.5">
                  <label htmlFor="pref-res-len" className="mb-1.5 block font-mono-data uppercase tracking-[0.1em] text-[#64748B]">
                    Response Length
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
                    className="input-field min-h-[38px] py-1 text-xs"
                  >
                    <option value="concise">Concise (1-2 sentences)</option>
                    <option value="balanced">Balanced Depth (2-4 sentences)</option>
                    <option value="detailed">Detailed Story (4-7 sentences)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Real Usage Ledger */}
            <div className="surface-card p-6 space-y-3">
              <h2 className="border-b border-[#243047] pb-3 font-display text-xl font-semibold text-[#F4F6FC]">
                API Usage &amp; Latency Log ({state.recent_usage.length})
              </h2>
              {state.recent_usage.length === 0 ? (
                <p className="text-sm text-[#9AA7BA]">
                  No live Sarvam API calls logged yet. Actual request tokens, characters synthesized, and measured latencies appear here.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-sans text-xs">
                    <caption className="visually-hidden">Recorded Sarvam API calls and measured latency</caption>
                    <thead>
                      <tr className="border-b border-[#243047] font-mono-data uppercase tracking-[0.1em] text-[#64748B]">
                        <th scope="col" className="py-2 pr-3">Service / Model</th>
                        <th scope="col" className="py-2 pr-3">Operation</th>
                        <th scope="col" className="py-2 pr-3">Tokens / Chars</th>
                        <th scope="col" className="py-2 pr-3">Latency</th>
                        <th scope="col" className="py-2">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#243047]/60 text-[#9AA7BA]">
                      {state.recent_usage.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 pr-3 font-medium text-[#F4F6FC]">{u.service_key} ({u.model})</td>
                          <td className="py-2.5 pr-3">{u.operation}</td>
                          <td className="py-2.5 pr-3 font-mono-data">{u.tokens_used} tok · {u.chars_used} ch</td>
                          <td className="py-2.5 pr-3 font-mono-data text-[#46D9C6]">{u.latency_ms != null ? `${u.latency_ms} ms` : '—'}</td>
                          <td className={`py-2.5 ${u.success ? 'text-[#4DD4A5]' : 'text-[#FF9BA2]'}`}>
                            {u.success ? 'Success' : u.error_message}
                          </td>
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
    </div>
  )
}
