import type {
  CallLog,
  CallPrompt,
  CapabilitiesStatus,
  Companion,
  CompanionFact,
  Conversation,
  ConversationDetail,
  LegacyMessage,
  Memory,
  VoiceBridgeOutput,
  VoiceProfile,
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

// ---------- Family Companions (Module 1 & 2) ----------

export async function fetchCompanions(): Promise<Companion[]> {
  return handleResponse<Companion[]>(await fetch('/api/companions'))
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

export async function fetchMemories(params?: {
  q?: string
  language?: string
  topic?: string
  family_member?: string
  companion_id?: string
  favorite?: boolean
}): Promise<Memory[]> {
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
  return handleResponse<Memory[]>(await fetch(`/api/memories${qs ? `?${qs}` : ''}`))
}

export async function fetchMemory(id: string): Promise<Memory> {
  return handleResponse<Memory>(await fetch(`/api/memories/${id}`))
}

export async function createMemory(formData: FormData): Promise<Memory> {
  return handleResponse<Memory>(
    await fetch('/api/memories', {
      method: 'POST',
      body: formData,
    }),
  )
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
  options?: { language_code?: string; mode?: string },
): Promise<Memory> {
  const sp = new URLSearchParams()
  if (options?.language_code) sp.set('language_code', options.language_code)
  if (options?.mode) sp.set('mode', options.mode)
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

export async function fetchConversations(params?: {
  companion_id?: string
  q?: string
}): Promise<Conversation[]> {
  const sp = new URLSearchParams()
  if (params?.companion_id && params.companion_id !== 'all') {
    sp.set('companion_id', params.companion_id)
  }
  if (params?.q) sp.set('q', params.q)
  const qs = sp.toString()
  return handleResponse<Conversation[]>(
    await fetch(`/api/conversations${qs ? `?${qs}` : ''}`),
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
