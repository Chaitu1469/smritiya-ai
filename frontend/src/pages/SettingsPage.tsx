import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, RefreshCw, Volume2 } from 'lucide-react'
import {
  fetchModelsRegistry,
  fetchSettingsState,
  fetchSystemTestAudioWav,
  runSarvamHealthProbe,
  updateSettingsState,
} from '../lib/api'
import { playWavThroughAudioContext } from '../lib/realtimeAudio'
import { formatBytes } from '../lib/audioRecorder'
import { ALL_23_LANGUAGES, getLanguageTierBadge } from '../lib/languages'
import type { ModelsDiscoveryResponse, ServiceHealthCheck, SettingsState } from '../types'
import { PageHeader } from '../components/PageHeader'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function SettingsPage() {
  const [state, setState] = useState<SettingsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [probing, setProbing] = useState(false)
  const [testingAudio, setTestingAudio] = useState(false)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [probeBanner, setProbeBanner] = useState('')
  const [error, setError] = useState('')
  const [modelCatalog, setModelCatalog] = useState<ModelsDiscoveryResponse | null>(null)
  const [refreshingModels, setRefreshingModels] = useState(false)

  const loadSettings = async (refreshModels = false) => {
    setLoading(true)
    setError('')
    try {
      const [settingsRes, modelsRes] = await Promise.all([
        fetchSettingsState(),
        fetchModelsRegistry(refreshModels).catch(() => null),
      ])
      setState(settingsRes)
      if (modelsRes && Array.isArray(modelsRes.models)) setModelCatalog(modelsRes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings.')
    } finally {
      setLoading(false)
    }
  }

  const handleRefreshModels = async () => {
    setRefreshingModels(true)
    try {
      setModelCatalog(await fetchModelsRegistry(true))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh model discovery.')
    } finally {
      setRefreshingModels(false)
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
          ? 'Live connectivity probes executed and recorded below.'
          : res.reason || 'Live probe skipped cleanly because SARVAM_API_KEY is unset.',
      )
      await loadSettings()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health probe failed.')
    } finally {
      setProbing(false)
    }
  }

  const handleTestBrowserAudio = async () => {
    setTestingAudio(true)
    setError('')
    setProbeBanner('')
    try {
      const wavBuf = await fetchSystemTestAudioWav()
      await playWavThroughAudioContext(wavBuf)
      setProbeBanner('Browser speaker playback succeeded using genuine Sarvam Bulbul speech audio.')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Browser failed to decode or play speaker test audio.',
      )
    } finally {
      setTestingAudio(false)
    }
  }

  const handlePrefToggle = async (patch: Partial<SettingsState['preferences']>) => {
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
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-10">
        <PageHeader
          eyebrow="Configuration"
          title="Settings"
          description="Verify server-side Sarvam connectivity, review local storage, inspect supported Indian languages, and adjust archive retention defaults."
          actions={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleTestBrowserAudio()}
                disabled={testingAudio}
                className="btn-secondary"
              >
                {testingAudio ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                {testingAudio ? 'Playing speaker check...' : 'Test browser audio'}
              </button>
              <button
                type="button"
                onClick={() => void handleRunProbe()}
                disabled={probing}
                className="btn-primary"
              >
                {probing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                {probing ? 'Checking connectivity...' : 'Verify Sarvam connectivity'}
              </button>
            </div>
          }
        />

        <ErrorAlert message={error} onRetry={() => void loadSettings()} />

        {probeBanner && (
          <div
            role="status"
            className="paper-sheet border-[#A4AD96] p-4 font-sans text-sm text-[#35483A]"
          >
            {probeBanner}
          </div>
        )}

        {loading || !state ? (
          <div className="skeleton-stone h-48" role="status" aria-label="Loading settings" />
        ) : (
          <>
            <div className="grid gap-8 md:grid-cols-2">
              <section className="paper-sheet space-y-4 p-6">
                <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-2xl font-normal text-[#292D28]">
                  Backend credential custody
                </h2>
                <dl className="divide-y divide-[#D9D5CA] font-sans text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#77786E]">SARVAM_API_KEY</dt>
                    <dd className="font-medium text-[#292D28]">{state.masked_api_key}</dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[#77786E]">API host</dt>
                    <dd className="text-xs text-[#292D28]">{state.sarvam_base_url}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[#77786E]">Configured models</dt>
                    <dd className="text-right text-xs text-[#292D28]">
                      {state.models.stt} · {state.models.conversation} · {state.models.story}
                    </dd>
                  </div>
                </dl>
                <p className="font-sans text-xs text-[#77786E]">
                  Credentials remain strictly on the server inside <code className="text-[#292D28]">backend/.env</code> and never enter browser storage or network responses.
                </p>
              </section>

              <section className="paper-sheet space-y-4 p-6">
                <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-2xl font-normal text-[#292D28]">
                  Local archive storage
                </h2>
                <p className="font-sans text-sm font-medium text-[#292D28]">
                  {formatBytes(state.storage.total_bytes)} across {state.storage.total_files} stored files
                </p>
                <dl className="grid grid-cols-2 gap-3 font-sans text-xs">
                  {Object.entries(state.storage.by_category).map(([bucket, info]) => (
                    <div key={bucket} className="stone-panel p-3">
                      <dt className="capitalize text-[#77786E]">{bucket.replace(/_/g, ' ')}</dt>
                      <dd className="mt-1 font-medium tabular-nums text-[#292D28]">
                        {formatBytes(info.bytes)} ({info.files})
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>

            <section className="paper-sheet space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D5CA] pb-2">
                <h2 className="font-editorial text-2xl font-normal text-[#292D28]">
                  Sarvam service health
                </h2>
                <ArchiveLabel tone={state.sarvam_api_configured ? 'forest' : 'terracotta'}>
                  {state.sarvam_api_configured ? 'API key present' : 'Key unset'}
                </ArchiveLabel>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: 'sarvam_105b', title: 'Sarvam 105B Conversations' },
                  { key: 'saaras', title: 'Saaras v4 Speech-to-Text' },
                  { key: 'content_studio_ivc', title: 'Instant Voice Cloning' },
                  { key: 'bulbul_tts', title: 'Bulbul Speech Synthesis' },
                ].map((svc) => {
                  const rec = healthByKey.get(svc.key)
                  const healthy = rec?.status === 'healthy'
                  return (
                    <div key={svc.key} className="stone-panel space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-xs font-medium text-[#292D28]">{svc.title}</span>
                        {healthy && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#35483A]" aria-hidden="true" />
                        )}
                      </div>
                      <ArchiveLabel
                        tone={healthy ? 'forest' : rec?.status === 'error' ? 'terracotta' : 'stone'}
                      >
                        {rec ? rec.status.replace('_', ' ') : 'Not yet checked'}
                      </ArchiveLabel>
                      <p className="font-sans text-xs leading-relaxed text-[#77786E]">
                        {rec?.detail || 'Use Verify Sarvam connectivity above to test a live request.'}
                      </p>
                      {rec?.latency_ms != null && (
                        <p className="font-sans text-[11px] tabular-nums text-[#35483A]">
                          Measured: {rec.latency_ms} ms
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="paper-sheet space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D5CA] pb-2">
                <div>
                  <h2 className="font-editorial text-2xl font-normal text-[#292D28]">
                    23-Language Capability Registry
                  </h2>
                  <p className="mt-0.5 font-sans text-xs text-[#77786E]">
                    22 Scheduled Indian languages + English. Per-model capabilities are reported truthfully — never assumed identical across APIs.
                  </p>
                </div>
                <ArchiveLabel tone="olive">11 full · 12 voice cloning · 23 STT/Translate/Vision</ArchiveLabel>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-sans text-xs">
                  <thead>
                    <tr className="border-b border-[#D9D5CA] text-[#77786E]">
                      <th scope="col" className="py-2 pr-3 font-medium">Language</th>
                      <th scope="col" className="py-2 pr-2 font-medium">Dir</th>
                      <th scope="col" className="py-2 pr-2 font-medium">Saaras v4</th>
                      <th scope="col" className="py-2 pr-2 font-medium">Translate</th>
                      <th scope="col" className="py-2 pr-2 font-medium">105B</th>
                      <th scope="col" className="py-2 pr-2 font-medium">IVC Clone</th>
                      <th scope="col" className="py-2 pr-2 font-medium">Bulbul</th>
                      <th scope="col" className="py-2 pr-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D9D5CA] text-[#292D28]">
                    {ALL_23_LANGUAGES.map((l) => (
                      <tr key={l.code}>
                        <td className="py-2 pr-3">
                          <span className="font-medium">{l.label}</span>{' '}
                          <span dir={l.dir} className="text-[#77786E]">({l.nativeName})</span>
                        </td>
                        <td className="py-2 pr-2 uppercase text-[#77786E]">{l.dir}</td>
                        <td className="py-2 pr-2 text-[#35483A]">Yes</td>
                        <td className="py-2 pr-2 text-[#35483A]">{l.supportsMayura ? 'ST+Mayura' : 'ST v1'}</td>
                        <td className="py-2 pr-2">{l.supports105bNative ? 'Native' : 'Pivot'}</td>
                        <td className="py-2 pr-2">{l.supportsCloning ? 'Yes' : 'No'}</td>
                        <td className="py-2 pr-2">{l.supportsBulbul ? 'Yes' : 'No'}</td>
                        <td className="py-2 pr-2">
                          <ArchiveLabel
                            tone={
                              l.testedStatus === 'verified_live'
                                ? 'forest'
                                : l.testedStatus === 'partially_tested'
                                  ? 'olive'
                                  : 'stone'
                            }
                          >
                            {l.testedStatus === 'verified_live'
                              ? 'Verified live'
                              : l.testedStatus === 'partially_tested'
                                ? 'Partial'
                                : getLanguageTierBadge(l)}
                          </ArchiveLabel>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="paper-sheet space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9D5CA] pb-2">
                <div>
                  <h2 className="font-editorial text-2xl font-normal text-[#292D28]">
                    Centralized Model Registry &amp; Discovery
                  </h2>
                  <p className="mt-0.5 font-sans text-xs text-[#77786E]">
                    {modelCatalog?.discovered_from_api
                      ? `Live discovery succeeded (${modelCatalog.discovered_v2_count} models returned from GET /v2/models).`
                      : modelCatalog?.discovery_error || 'Showing static catalog pending live discovery.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRefreshModels()}
                  disabled={refreshingModels}
                  className="btn-quiet"
                >
                  {refreshingModels ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Refresh /v2/models
                </button>
              </div>
              {modelCatalog && Array.isArray(modelCatalog.models) && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-sans text-xs">
                    <thead>
                      <tr className="border-b border-[#D9D5CA] text-[#77786E]">
                        <th scope="col" className="py-2 pr-3 font-medium">Model ID</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Category</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Context</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                        <th scope="col" className="py-2 pr-3 font-medium">App Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D5CA] text-[#292D28]">
                      {modelCatalog.models.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 pr-3 font-mono text-[11px] font-medium">{m.id}</td>
                          <td className="py-2 pr-3 capitalize text-[#77786E]">{m.category.replace(/_/g, ' ')}</td>
                          <td className="py-2 pr-3 tabular-nums text-[#77786E]">
                            {m.context_length ? `${Math.round(m.context_length / 1000)}K` : '—'}
                          </td>
                          <td className="py-2 pr-3">
                            <ArchiveLabel
                              tone={
                                m.live_status === 'ga' || m.live_status === 'api_service'
                                  ? 'forest'
                                  : m.live_status === 'beta' || m.live_status === 'beta_service'
                                    ? 'olive'
                                    : m.live_status === 'unavailable_on_account'
                                      ? 'terracotta'
                                      : 'stone'
                              }
                            >
                              {m.live_status.replace(/_/g, ' ')}
                            </ArchiveLabel>
                          </td>
                          <td className="py-2 text-[#77786E]">
                            {m.implemented ? '' : '[Candidate] '}
                            {m.role}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="paper-sheet space-y-4 p-6">
              <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-2xl font-normal text-[#292D28]">
                Archive retention &amp; conversation defaults
              </h2>
              <div className="grid gap-4 font-sans text-xs text-[#292D28] sm:grid-cols-2 lg:grid-cols-4">
                <label className="stone-panel flex items-start gap-2.5 p-3.5">
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={state.preferences.retain_conversation_audio}
                    onChange={(e) =>
                      void handlePrefToggle({ retain_conversation_audio: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <span>Retain AI conversation audio clips locally</span>
                </label>
                <label className="stone-panel flex items-start gap-2.5 p-3.5">
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={state.preferences.retain_conversation_transcripts}
                    onChange={(e) =>
                      void handlePrefToggle({ retain_conversation_transcripts: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <span>Retain conversation transcripts locally</span>
                </label>
                <label className="stone-panel flex items-start gap-2.5 p-3.5">
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={state.preferences.auto_vad_enabled}
                    onChange={(e) => void handlePrefToggle({ auto_vad_enabled: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>Automatic speech pause detection in listening room</span>
                </label>
                <div className="stone-panel p-3.5">
                  <label htmlFor="pref-res-len" className="field-label">
                    Default reply length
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
                    <option value="concise">Concise (1-2 sentences)</option>
                    <option value="balanced">Balanced (2-4 sentences)</option>
                    <option value="detailed">Detailed (4-7 sentences)</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="paper-sheet space-y-3 p-6">
              <h2 className="border-b border-[#D9D5CA] pb-2 font-editorial text-2xl font-normal text-[#292D28]">
                Recent API activity ({state.recent_usage.length})
              </h2>
              {state.recent_usage.length === 0 ? (
                <p className="font-sans text-xs text-[#77786E]">
                  No live Sarvam API calls logged yet. Real usage metrics appear here automatically when services are invoked.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-sans text-xs">
                    <thead>
                      <tr className="border-b border-[#D9D5CA] text-[#77786E]">
                        <th scope="col" className="py-2 pr-3 font-medium">Service</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Operation</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Usage</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Latency</th>
                        <th scope="col" className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D5CA] text-[#292D28]">
                      {state.recent_usage.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 pr-3 font-medium">{u.service_key} ({u.model})</td>
                          <td className="py-2.5 pr-3 text-[#77786E]">{u.operation}</td>
                          <td className="py-2.5 pr-3 tabular-nums text-[#77786E]">{u.tokens_used} tok · {u.chars_used} ch</td>
                          <td className="py-2.5 pr-3 tabular-nums">{u.latency_ms != null ? `${u.latency_ms} ms` : '—'}</td>
                          <td className={`py-2.5 ${u.success ? 'text-[#35483A]' : 'text-[#8E3F35]'}`}>
                            {u.success ? 'Succeeded' : u.error_message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
