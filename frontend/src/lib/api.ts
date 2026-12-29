import type {
  ArchiveDocument,
  AuditEvent,
  BackendHealthInfo,
  CallLog,
  CallPrompt,
  CapabilitiesStatus,
  Companion,
  CompanionFact,
  Conversation,
  ConversationDetail,
  FamilyEvent,
  FamilyGraphData,
  FamilyRelationship,
  HttpTurnResponse,
  LegacyMessage,
  Memory,
  MemoryAsset,
  MemoryContribution,
  ModelsDiscoveryResponse,
  RoutePreviewResponse,
  ServiceHealthCheck,
  SettingsState,
  StandardVoiceListResponse,
  UserJournal,
  VoiceBridgeOutput,
  VoiceProfile,
  VoiceSampleAttachResponse,
  WorkspaceSummary,
} from '../types'

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = (await res.json()) as { detail?: string }
      if (data?.detail) message = data.detail
    } catch {
      const text = await res.text().catch(() => '')
      if (text) message = text
    }
    throw new Error(message)
  }
  return (await res.json()) as T
}

export async function fetchCapabilities(): Promise<CapabilitiesStatus> {
  return handleResponse<CapabilitiesStatus>(await fetch('/api/capabilities'))
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<BackendHealthInfo> {
  return handleResponse<BackendHealthInfo>(await fetch('/api/health', { signal }))
}

export async function fetchStandardVoices(
  languageCode: string,
  voicePreference?: string,
  signal?: AbortSignal,
): Promise<StandardVoiceListResponse> {
  const sp = new URLSearchParams({ language_code: languageCode })
  if (voicePreference) sp.set('voice_preference', voicePreference)
  return handleResponse<StandardVoiceListResponse>(
    await fetch(`/api/companions/voices/standard?${sp.toString()}`, { signal }),
  )
}

export async function previewStandardVoice(payload: {
  language_code: string
  voice_preference: string
  voice_id?: string
  text?: string
}): Promise<{ buffer: ArrayBuffer; voiceId: string; provider: string }> {
  const res = await fetch('/api/companions/voices/standard/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    let message = 'Could not play a voice preview right now.'
    try {
      const data = (await res.json()) as { detail?: string }
      if (data?.detail) message = data.detail
    } catch {
      // ignore
    }
    throw new Error(message)
  }
  return {
    buffer: await res.arrayBuffer(),
    voiceId: res.headers.get('X-Voice-Id') || '',
    provider: res.headers.get('X-Audio-Provider') || 'bulbul',
  }
}

export async function attachOptionalVoiceSample(
  companionId: string,
  formData: FormData,
): Promise<VoiceSampleAttachResponse> {
  return handleResponse<VoiceSampleAttachResponse>(
    await fetch(`/api/companions/${companionId}/voice-sample`, {
      method: 'POST',
      body: formData,
    }),
  )
}

// ---------- Family Companions (Module 1 & 2) ----------

export async function fetchCompanions(
  includeArchived = false,
  signal?: AbortSignal,
): Promise<Companion[]> {
  const qs = includeArchived ? '?include_archived=true' : ''
  return handleResponse<Companion[]>(await fetch(`/api/companions${qs}`, { signal }))
}

export async function createCompanion(formData: FormData): Promise<Companion> {
  return handleResponse<Companion>(
    await fetch('/api/companions', { method: 'POST', body: formData }),
  )
}

export async function fetchCompanion(id: string): Promise<Companion> {
  return handleResponse<Companion>(await fetch(`/api/companions/${id}`))
}

export async function updateCompanion(
  id: string,
  payload: Partial<Companion>,
): Promise<Companion> {
  return handleResponse<Companion>(
    await fetch(`/api/companions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function uploadCompanionPhoto(id: string, file: File): Promise<Companion> {
  const fd = new FormData()
  fd.append('photo', file)
  return handleResponse<Companion>(
    await fetch(`/api/companions/${id}/photo`, { method: 'PUT', body: fd }),
  )
}

export async function deleteCompanion(id: string): Promise<void> {
  await handleResponse(await fetch(`/api/companions/${id}`, { method: 'DELETE' }))
}

// ---------- Companion Isolated Memory Facts (Module 4) ----------

export async function fetchCompanionFacts(
  companionId: string,
  category?: string,
): Promise<CompanionFact[]> {
  const qs = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : ''
  return handleResponse<CompanionFact[]>(
    await fetch(`/api/companions/${companionId}/facts${qs}`),
  )
}

export async function createCompanionFact(
  companionId: string,
  payload: {
    category: string
    provenance: string
    title: string
    content: string
    language_code?: string
    important_date?: string
    is_favorite?: boolean
  },
): Promise<CompanionFact> {
  return handleResponse<CompanionFact>(
    await fetch(`/api/companions/${companionId}/facts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function createCompanionFactWithPhoto(
  companionId: string,
  formData: FormData,
): Promise<CompanionFact> {
  return handleResponse<CompanionFact>(
    await fetch(`/api/companions/${companionId}/facts/with-photo`, {
      method: 'POST',
      body: formData,
    }),
  )
}

export async function updateCompanionFact(
  companionId: string,
  factId: string,
  payload: Partial<CompanionFact>,
): Promise<CompanionFact> {
  return handleResponse<CompanionFact>(
    await fetch(`/api/companions/${companionId}/facts/${factId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteCompanionFact(companionId: string, factId: string): Promise<void> {
  await handleResponse(
    await fetch(`/api/companions/${companionId}/facts/${factId}`, { method: 'DELETE' }),
  )
}

// ---------- Audio Memories (Preserved Archive Vault & Saaras/105B) ----------

export async function fetchMemories(
  params?: {
    q?: string
    language?: string
    topic?: string
    family_member?: string
    companion_id?: string
    favorite?: boolean
  },
  signal?: AbortSignal,
): Promise<Memory[]> {
  const sp = new URLSearchParams()
  if (params?.q) sp.set('q', params.q)
  if (params?.language && params.language !== 'all') sp.set('language', params.language)
  if (params?.topic && params.topic !== 'all') sp.set('topic', params.topic)
  if (params?.family_member && params.family_member !== 'all') {
    sp.set('family_member', params.family_member)
  }
  if (params?.companion_id && params.companion_id !== 'all') {
    sp.set('companion_id', params.companion_id)
  }
  if (params?.favorite) {
    sp.set('favorite', 'true')
  }
  const qs = sp.toString()
  return handleResponse<Memory[]>(await fetch(`/api/memories${qs ? `?${qs}` : ''}`, { signal }))
}

export async function fetchMemory(id: string): Promise<Memory> {
  return handleResponse<Memory>(await fetch(`/api/memories/${id}`))
}

export async function createMemory(
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<Memory> {
  if (!onProgress || typeof XMLHttpRequest === 'undefined') {
    return handleResponse<Memory>(
      await fetch('/api/memories', {
        method: 'POST',
        body: formData,
      }),
    )
  }

  return new Promise<Memory>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/memories')
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)))
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          onProgress(100)
          resolve(JSON.parse(xhr.responseText) as Memory)
        } catch {
          reject(new Error('Invalid JSON response from server.'))
        }
      } else {
        let message = `Request failed (${xhr.status})`
        try {
          const body = JSON.parse(xhr.responseText) as { detail?: string }
          if (body?.detail) message = body.detail
        } catch {
          if (xhr.responseText) message = xhr.responseText
        }
        reject(new Error(message))
      }
    }
    xhr.onerror = () => reject(new Error('Network error while uploading recording.'))
    xhr.send(formData)
  })
}

export async function updateMemory(
  id: string,
  payload: Partial<
    Pick<
      Memory,
      | 'companion_id'
      | 'title'
      | 'family_member_name'
      | 'relationship'
      | 'spoken_language'
      | 'edited_transcript'
      | 'short_summary'
      | 'detailed_story'
      | 'is_favorite'
    >
  >,
): Promise<Memory> {
  return handleResponse<Memory>(
    await fetch(`/api/memories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteMemory(id: string): Promise<void> {
  await handleResponse(await fetch(`/api/memories/${id}`, { method: 'DELETE' }))
}

export async function transcribeMemory(
  id: string,
  options?: { language_code?: string; mode?: string; with_diarization?: boolean },
): Promise<Memory> {
  const sp = new URLSearchParams()
  if (options?.language_code) sp.set('language_code', options.language_code)
  if (options?.mode) sp.set('mode', options.mode)
  if (options?.with_diarization) sp.set('with_diarization', 'true')
  const qs = sp.toString()
  return handleResponse<Memory>(
    await fetch(`/api/memories/${id}/transcribe${qs ? `?${qs}` : ''}`, { method: 'POST' }),
  )
}

export async function analyzeMemory(id: string): Promise<Memory> {
  return handleResponse<Memory>(await fetch(`/api/memories/${id}/analyze`, { method: 'POST' }))
}

// ---------- Voice Profiles & Cloning (Module 2) ----------

export async function fetchVoiceProfiles(companionId?: string): Promise<VoiceProfile[]> {
  const qs = companionId ? `?companion_id=${encodeURIComponent(companionId)}` : ''
  return handleResponse<VoiceProfile[]>(await fetch(`/api/voice-profiles${qs}`))
}

export async function createVoiceProfile(formData: FormData): Promise<VoiceProfile> {
  return handleResponse<VoiceProfile>(
    await fetch('/api/voice-profiles', { method: 'POST', body: formData }),
  )
}

export async function registerVoiceProfile(id: string): Promise<VoiceProfile> {
  return handleResponse<VoiceProfile>(
    await fetch(`/api/voice-profiles/${id}/register`, { method: 'POST' }),
  )
}

export async function synthesizeVoiceTestPhrase(
  id: string,
  payload?: { text?: string; language_code?: string },
): Promise<VoiceProfile> {
  return handleResponse<VoiceProfile>(
    await fetch(`/api/voice-profiles/${id}/test-phrase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    }),
  )
}

export async function deleteVoiceProfile(id: string): Promise<void> {
  await handleResponse(await fetch(`/api/voice-profiles/${id}`, { method: 'DELETE' }))
}

// ---------- Voice Bridge (Module 6 Dubbing/Translation) ----------

export async function fetchVoiceBridgeOutputs(memoryId: string): Promise<VoiceBridgeOutput[]> {
  return handleResponse<VoiceBridgeOutput[]>(await fetch(`/api/voice-bridge/memories/${memoryId}`))
}

export async function createVoiceBridgeOutput(
  memoryId: string,
  payload: {
    target_language: string
    mode: 'cloned_voice' | 'bulbul_tts' | 'text_only'
    voice_profile_id?: string | null
    bulbul_speaker?: string | null
    consent_confirmed: boolean
  },
): Promise<VoiceBridgeOutput> {
  return handleResponse<VoiceBridgeOutput>(
    await fetch(`/api/voice-bridge/memories/${memoryId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteVoiceBridgeOutput(outputId: string): Promise<void> {
  await handleResponse(await fetch(`/api/voice-bridge/outputs/${outputId}`, { method: 'DELETE' }))
}

// ---------- Real-Time Conversations & History (Modules 3 & 7) ----------

export function buildConversationWsUrl(companionId: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/api/ws/conversations/${companionId}`
}

export async function fetchConversations(
  params?: {
    companion_id?: string
    q?: string
  },
  signal?: AbortSignal,
): Promise<Conversation[]> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') {
    sp.set('companion_id', params.companion_id)
  }
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return handleResponse<Conversation[]>(
    await fetch(`/api/conversations${qs ? `?${qs}` : ''}`, { signal }),
  )
}

export async function fetchConversation(conversationId: string): Promise<ConversationDetail> {
  return handleResponse<ConversationDetail>(await fetch(`/api/conversations/${conversationId}`))
}

export async function createConversation(payload: {
  companion_id: string
  language_code?: string
  retain_audio?: boolean
  retain_transcript?: boolean
}): Promise<Conversation> {
  return handleResponse<Conversation>(
    await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function endConversation(conversationId: string): Promise<Conversation> {
  return handleResponse<Conversation>(
    await fetch(`/api/conversations/${conversationId}/end`, { method: 'POST' }),
  )
}

export async function sendHttpTextTurn(
  conversationId: string,
  payload: {
    text: string
    language_code?: string
    output_language?: string
    response_length?: 'concise' | 'balanced' | 'detailed'
  },
  signal?: AbortSignal,
): Promise<HttpTurnResponse> {
  return handleResponse<HttpTurnResponse>(
    await fetch(`/api/conversations/${conversationId}/turns/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    }),
  )
}

export async function sendHttpAudioTurn(
  conversationId: string,
  formData: FormData,
  signal?: AbortSignal,
): Promise<HttpTurnResponse> {
  return handleResponse<HttpTurnResponse>(
    await fetch(`/api/conversations/${conversationId}/turns/audio`, {
      method: 'POST',
      body: formData,
      signal,
    }),
  )
}

export async function promoteTurnToMemory(
  conversationId: string,
  turnId: string,
  payload: { category?: string; title?: string },
): Promise<CompanionFact> {
  return handleResponse<CompanionFact>(
    await fetch(`/api/conversations/${conversationId}/turns/${turnId}/promote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await handleResponse(await fetch(`/api/conversations/${conversationId}`, { method: 'DELETE' }))
}

// ---------- Digital Legacy (Module 8) ----------

export async function fetchLegacyMessages(companionId?: string): Promise<LegacyMessage[]> {
  const qs = companionId ? `?companion_id=${encodeURIComponent(companionId)}` : ''
  return handleResponse<LegacyMessage[]>(await fetch(`/api/legacy${qs}`))
}

export async function createLegacyMessage(formData: FormData): Promise<LegacyMessage> {
  return handleResponse<LegacyMessage>(
    await fetch('/api/legacy', { method: 'POST', body: formData }),
  )
}

export async function updateLegacyMessage(
  id: string,
  payload: Partial<LegacyMessage>,
): Promise<LegacyMessage> {
  return handleResponse<LegacyMessage>(
    await fetch(`/api/legacy/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteLegacyMessage(id: string): Promise<void> {
  await handleResponse(await fetch(`/api/legacy/${id}`, { method: 'DELETE' }))
}

// ---------- Call Companion (Preserved Prompt Preparation) ----------

export async function fetchCallPrompts(params?: {
  family_member?: string
  memory_id?: string
}): Promise<CallPrompt[]> {
  const sp = new URLSearchParams()
  if (params?.family_member) sp.set('family_member', params.family_member)
  if (params?.memory_id) sp.set('memory_id', params.memory_id)
  const qs = sp.toString()
  return handleResponse<CallPrompt[]>(
    await fetch(`/api/call-companion/prompts${qs ? `?${qs}` : ''}`),
  )
}

export async function generateCallPrompts(payload: {
  memory_id?: string
  family_member_name?: string
}): Promise<CallPrompt[]> {
  return handleResponse<CallPrompt[]>(
    await fetch('/api/call-companion/prompts/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function updateCallPrompt(
  promptId: string,
  payload: Partial<Pick<CallPrompt, 'is_favorite' | 'is_discussed' | 'personal_notes' | 'reminder_at'>>,
): Promise<CallPrompt> {
  return handleResponse<CallPrompt>(
    await fetch(`/api/call-companion/prompts/${promptId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteCallPrompt(promptId: string): Promise<void> {
  await handleResponse(await fetch(`/api/call-companion/prompts/${promptId}`, { method: 'DELETE' }))
}

export async function fetchCallLogs(): Promise<CallLog[]> {
  return handleResponse<CallLog[]>(await fetch('/api/call-companion/logs'))
}

export async function createCallLog(payload: {
  family_member_name: string
  memory_id?: string | null
  notes: string
  next_call_reminder_at?: string
}): Promise<CallLog> {
  return handleResponse<CallLog>(
    await fetch('/api/call-companion/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteCallLog(logId: string): Promise<void> {
  await handleResponse(await fetch(`/api/call-companion/logs/${logId}`, { method: 'DELETE' }))
}

// ---------- Workspace Summary, Settings, Health Probes & Audit ----------

export async function fetchWorkspaceSummary(
  includeStorage = true,
  signal?: AbortSignal,
): Promise<WorkspaceSummary> {
  const qs = includeStorage ? '' : '?include_storage=false'
  return handleResponse<WorkspaceSummary>(await fetch(`/api/system/workspace-summary${qs}`, { signal }))
}

export async function fetchSettingsState(): Promise<SettingsState> {
  return handleResponse<SettingsState>(await fetch('/api/settings'))
}

export async function updateSettingsState(
  payload: Partial<SettingsState['preferences']>,
): Promise<SettingsState> {
  return handleResponse<SettingsState>(
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function runSarvamHealthProbe(): Promise<{
  probed: boolean
  reason?: string
  checks: ServiceHealthCheck[]
}> {
  return handleResponse(await fetch('/api/settings/verify-sarvam', { method: 'POST' }))
}

export async function fetchPrivacyAudit(): Promise<AuditEvent[]> {
  return handleResponse<AuditEvent[]>(await fetch('/api/privacy/audit'))
}

// ---------- Family Timeline, Contributions, Graph, Photo Assets & Voice Journal ----------

export async function fetchFamilyEvents(
  params?: {
    companion_id?: string
    event_type?: string
    q?: string
  },
  signal?: AbortSignal,
): Promise<FamilyEvent[]> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') sp.set('companion_id', params.companion_id)
  if (params?.event_type && params.event_type !== 'all') sp.set('event_type', params.event_type)
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return handleResponse<FamilyEvent[]>(await fetch(`/api/events${qs ? `?${qs}` : ''}`, { signal }))
}

export async function createFamilyEvent(payload: {
  companion_id?: string | null
  memory_id?: string | null
  title: string
  event_type: string
  event_date?: string
  approximate_date?: string
  location?: string
  description?: string
  participants?: string[]
  source_reference?: string
}): Promise<FamilyEvent> {
  return handleResponse<FamilyEvent>(
    await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function updateFamilyEvent(
  eventId: string,
  payload: Partial<FamilyEvent>,
): Promise<FamilyEvent> {
  return handleResponse<FamilyEvent>(
    await fetch(`/api/events/${eventId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteFamilyEvent(eventId: string): Promise<void> {
  await handleResponse(await fetch(`/api/events/${eventId}`, { method: 'DELETE' }))
}

export async function fetchContributions(
  params?: {
    companion_id?: string
    status?: string
  },
  signal?: AbortSignal,
): Promise<MemoryContribution[]> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') sp.set('companion_id', params.companion_id)
  if (params?.status && params.status !== 'all') sp.set('status', params.status)
  const qs = sp.toString()
  return handleResponse<MemoryContribution[]>(await fetch(`/api/contributions${qs ? `?${qs}` : ''}`, { signal }))
}

export async function createContribution(formData: FormData): Promise<MemoryContribution> {
  return handleResponse<MemoryContribution>(
    await fetch('/api/contributions', { method: 'POST', body: formData }),
  )
}

export async function reviewContribution(
  contribId: string,
  payload: { action: 'approve' | 'reject'; review_note?: string },
): Promise<MemoryContribution> {
  return handleResponse<MemoryContribution>(
    await fetch(`/api/contributions/${contribId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteContribution(contribId: string): Promise<void> {
  await handleResponse(await fetch(`/api/contributions/${contribId}`, { method: 'DELETE' }))
}

export async function fetchFamilyGraph(
  params?: {
    companion_id?: string
    q?: string
  },
  signal?: AbortSignal,
): Promise<FamilyGraphData> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') sp.set('companion_id', params.companion_id)
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return handleResponse<FamilyGraphData>(await fetch(`/api/graph${qs ? `?${qs}` : ''}`, { signal }))
}

export async function createFamilyRelationship(payload: {
  companion_id?: string | null
  source_kind: string
  source_label: string
  relation_label: string
  target_kind: string
  target_label: string
  notes?: string
}): Promise<FamilyRelationship> {
  return handleResponse<FamilyRelationship>(
    await fetch('/api/graph/relationships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteFamilyRelationship(relId: string): Promise<void> {
  await handleResponse(await fetch(`/api/graph/relationships/${relId}`, { method: 'DELETE' }))
}

export async function fetchMemoryAssets(
  params?: {
    companion_id?: string
    q?: string
  },
  signal?: AbortSignal,
): Promise<MemoryAsset[]> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') sp.set('companion_id', params.companion_id)
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return handleResponse<MemoryAsset[]>(await fetch(`/api/assets${qs ? `?${qs}` : ''}`, { signal }))
}

export async function uploadMemoryAsset(formData: FormData): Promise<MemoryAsset> {
  return handleResponse<MemoryAsset>(
    await fetch('/api/assets', { method: 'POST', body: formData }),
  )
}

export async function deleteMemoryAsset(assetId: string): Promise<void> {
  await handleResponse(await fetch(`/api/assets/${assetId}`, { method: 'DELETE' }))
}

export async function fetchJournals(
  params?: {
    companion_id?: string
    q?: string
    date_prefix?: string
  },
  signal?: AbortSignal,
): Promise<UserJournal[]> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') sp.set('companion_id', params.companion_id)
  if (params?.q) sp.set('q', params.q)
  if (params?.date_prefix) sp.set('date_prefix', params.date_prefix)
  const qs = sp.toString()
  return handleResponse<UserJournal[]>(await fetch(`/api/journals${qs ? `?${qs}` : ''}`, { signal }))
}

export async function updateJournal(
  journalId: string,
  payload: { title?: string; reflection_notes?: string; spoken_language?: string },
): Promise<UserJournal> {
  return handleResponse<UserJournal>(
    await fetch(`/api/journals/${journalId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function createJournal(formData: FormData): Promise<UserJournal> {
  return handleResponse<UserJournal>(await fetch('/api/journals', { method: 'POST', body: formData }))
}

export async function transcribeJournal(journalId: string): Promise<UserJournal> {
  return handleResponse<UserJournal>(
    await fetch(`/api/journals/${journalId}/transcribe`, { method: 'POST' }),
  )
}

export async function deleteJournal(journalId: string): Promise<void> {
  await handleResponse(await fetch(`/api/journals/${journalId}`, { method: 'DELETE' }))
}

export async function fetchCompanionTestAudioWav(
  companionId: string,
): Promise<{
  buffer: ArrayBuffer
  provider: string
  voiceId: string
  voiceMode: string
  fallbackUsed: boolean
}> {
  const res = await fetch(`/api/companions/${companionId}/test-audio`, { method: 'POST' })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }
  return {
    buffer: await res.arrayBuffer(),
    provider: res.headers.get('X-Audio-Provider') || 'sarvam',
    voiceId: res.headers.get('X-Voice-Id') || '',
    voiceMode: res.headers.get('X-Voice-Mode') || '',
    fallbackUsed: res.headers.get('X-Fallback-Used') === 'true',
  }
}

export async function fetchSystemTestAudioWav(): Promise<ArrayBuffer> {
  const res = await fetch('/api/system/test-audio', { method: 'POST' })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }
  return res.arrayBuffer()
}

export async function fetchModelsRegistry(refresh = false): Promise<ModelsDiscoveryResponse> {
  return handleResponse<ModelsDiscoveryResponse>(
    await fetch(`/api/models${refresh ? '?refresh=true' : ''}`),
  )
}

export async function previewModelRoute(payload: {
  input_language: string
  output_language: string
  voice_mode: string
  complexity: string
  requested_model?: string | null
}): Promise<RoutePreviewResponse> {
  return handleResponse<RoutePreviewResponse>(
    await fetch('/api/models/route-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function transliterateTextApi(payload: {
  text: string
  source_language: string
  target_language: string
}): Promise<{ transliterated_text: string; model_used: string }> {
  return handleResponse(
    await fetch('/api/transliterate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function dictateTranscribeFile(
  file: Blob,
  filename: string,
  languageCode: string,
): Promise<{ raw_transcript: string; clean_text: string; language_code: string; model_used: string }> {
  const fd = new FormData()
  fd.append('file', file, filename)
  fd.append('language_code', languageCode)
  return handleResponse(await fetch('/api/dictate/transcribe', { method: 'POST', body: fd }))
}

export async function fetchArchiveDocuments(companionId?: string): Promise<ArchiveDocument[]> {
  const qs = companionId ? `?companion_id=${encodeURIComponent(companionId)}` : ''
  return handleResponse<ArchiveDocument[]>(await fetch(`/api/documents${qs}`))
}

export async function uploadExtractDocument(formData: FormData): Promise<ArchiveDocument> {
  return handleResponse<ArchiveDocument>(
    await fetch('/api/documents/extract', { method: 'POST', body: formData }),
  )
}

export async function approveArchiveDocument(
  docId: string,
  payload: { companion_id: string; title?: string; reviewed_text: string },
): Promise<ArchiveDocument> {
  return handleResponse<ArchiveDocument>(
    await fetch(`/api/documents/${docId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  )
}

export async function deleteArchiveDocument(docId: string): Promise<void> {
  await handleResponse(await fetch(`/api/documents/${docId}`, { method: 'DELETE' }))
}
