import type {
  CallLog,
  CallPrompt,
  CapabilitiesStatus,
  Memory,
  VoiceBridgeOutput,
  VoiceProfile,
} from '../types'

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (HTTP ${res.status})`
    try {
      const body = await res.json()
      if (body?.detail) {
        message = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
      }
    } catch {
      const text = await res.text().catch(() => '')
      if (text) message = text
    }
    throw new Error(message)
  }
  return res.json() as Promise<T>
}

export async function fetchCapabilities(): Promise<CapabilitiesStatus> {
  const res = await fetch('/api/capabilities')
  return handleResponse<CapabilitiesStatus>(res)
}

export async function fetchMemories(params?: {
  q?: string
  language?: string
  topic?: string
  family_member?: string
}): Promise<Memory[]> {
  const qs = new URLSearchParams()
  if (params?.q) qs.set('q', params.q)
  if (params?.language && params.language !== 'all') qs.set('language', params.language)
  if (params?.topic && params.topic !== 'all') qs.set('topic', params.topic)
  if (params?.family_member && params.family_member !== 'all') qs.set('family_member', params.family_member)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`/api/memories${suffix}`)
  return handleResponse<Memory[]>(res)
}

export async function fetchMemory(id: string): Promise<Memory> {
  const res = await fetch(`/api/memories/${id}`)
  return handleResponse<Memory>(res)
}

export async function createMemory(formData: FormData): Promise<Memory> {
  const res = await fetch('/api/memories', {
    method: 'POST',
    body: formData,
  })
  return handleResponse<Memory>(res)
}

export async function updateMemory(
  id: string,
  payload: Partial<
    Pick<
      Memory,
      | 'title'
      | 'family_member_name'
      | 'relationship'
      | 'spoken_language'
      | 'edited_transcript'
      | 'short_summary'
      | 'detailed_story'
    >
  >,
): Promise<Memory> {
  const res = await fetch(`/api/memories/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<Memory>(res)
}

export async function deleteMemory(id: string): Promise<void> {
  const res = await fetch(`/api/memories/${id}`, { method: 'DELETE' })
  await handleResponse(res)
}

export async function transcribeMemory(
  id: string,
  options?: { language_code?: string; mode?: string },
): Promise<Memory> {
  const qs = new URLSearchParams()
  if (options?.language_code) qs.set('language_code', options.language_code)
  if (options?.mode) qs.set('mode', options.mode)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`/api/memories/${id}/transcribe${suffix}`, { method: 'POST' })
  return handleResponse<Memory>(res)
}

export async function analyzeMemory(id: string): Promise<Memory> {
  const res = await fetch(`/api/memories/${id}/analyze`, { method: 'POST' })
  return handleResponse<Memory>(res)
}

export async function fetchVoiceProfiles(): Promise<VoiceProfile[]> {
  const res = await fetch('/api/voice-profiles')
  return handleResponse<VoiceProfile[]>(res)
}

export async function createVoiceProfile(formData: FormData): Promise<VoiceProfile> {
  const res = await fetch('/api/voice-profiles', {
    method: 'POST',
    body: formData,
  })
  return handleResponse<VoiceProfile>(res)
}

export async function registerVoiceProfile(profileId: string): Promise<VoiceProfile> {
  const res = await fetch(`/api/voice-profiles/${profileId}/register`, { method: 'POST' })
  return handleResponse<VoiceProfile>(res)
}

export async function deleteVoiceProfile(profileId: string): Promise<void> {
  const res = await fetch(`/api/voice-profiles/${profileId}`, { method: 'DELETE' })
  await handleResponse(res)
}

export async function fetchVoiceBridgeOutputs(memoryId: string): Promise<VoiceBridgeOutput[]> {
  const res = await fetch(`/api/voice-bridge/memories/${memoryId}`)
  return handleResponse<VoiceBridgeOutput[]>(res)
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
  const res = await fetch(`/api/voice-bridge/memories/${memoryId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<VoiceBridgeOutput>(res)
}

export async function deleteVoiceBridgeOutput(outputId: string): Promise<void> {
  const res = await fetch(`/api/voice-bridge/outputs/${outputId}`, { method: 'DELETE' })
  await handleResponse(res)
}

export async function fetchCallPrompts(params?: {
  family_member?: string
  memory_id?: string
}): Promise<CallPrompt[]> {
  const qs = new URLSearchParams()
  if (params?.family_member && params.family_member !== 'all') {
    qs.set('family_member', params.family_member)
  }
  if (params?.memory_id && params.memory_id !== 'all') {
    qs.set('memory_id', params.memory_id)
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const res = await fetch(`/api/call-companion/prompts${suffix}`)
  return handleResponse<CallPrompt[]>(res)
}

export async function generateCallPrompts(payload: {
  memory_id?: string
  family_member_name?: string
}): Promise<CallPrompt[]> {
  const res = await fetch('/api/call-companion/prompts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<CallPrompt[]>(res)
}

export async function updateCallPrompt(
  promptId: string,
  payload: Partial<Pick<CallPrompt, 'is_favorite' | 'is_discussed' | 'personal_notes' | 'reminder_at'>>,
): Promise<CallPrompt> {
  const res = await fetch(`/api/call-companion/prompts/${promptId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<CallPrompt>(res)
}

export async function deleteCallPrompt(promptId: string): Promise<void> {
  const res = await fetch(`/api/call-companion/prompts/${promptId}`, { method: 'DELETE' })
  await handleResponse(res)
}

export async function fetchCallLogs(): Promise<CallLog[]> {
  const res = await fetch('/api/call-companion/logs')
  return handleResponse<CallLog[]>(res)
}

export async function createCallLog(payload: {
  family_member_name: string
  memory_id?: string | null
  notes: string
  next_call_reminder_at?: string
}): Promise<CallLog> {
  const res = await fetch('/api/call-companion/logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return handleResponse<CallLog>(res)
}

export async function deleteCallLog(logId: string): Promise<void> {
  const res = await fetch(`/api/call-companion/logs/${logId}`, { method: 'DELETE' })
  await handleResponse(res)
}
