export interface StoryChapter {
  title: string
  summary: string
}

export interface Companion {
  id: string
  name: string
  relationship: string
  photo_url: string | null
  photo_filename: string
  preferred_language: string
  biography: string
  birth_year: string
  life_notes: string
  is_deceased: boolean
  is_legacy_self: boolean
  voice_profile_id: string | null
  voice_mode: 'cloned_voice' | 'bulbul_preset'
  bulbul_speaker: string
  voice_status: string
  sarvam_voice_id: string
  consent_authorizer_name: string
  consent_authorizer_relation: string
  consent_scope: string
  consent_authorized_at: string
  consent_evidence_note: string
  access_rule: string
  memory_count: number
  conversation_count: number
  last_conversation_at: string
  created_at: string
  updated_at: string
}

export interface CompanionFact {
  id: string
  companion_id: string
  category: string
  provenance: string
  source_type: string
  memory_id: string | null
  title: string
  content: string
  language_code: string
  media_url: string | null
  media_filename: string
  important_date: string
  is_favorite: boolean
  is_verified_approved: boolean
  created_at: string
  updated_at: string
}

export interface Memory {
  id: string
  companion_id?: string | null
  title: string
  family_member_name: string
  relationship: string
  spoken_language: string
  detected_language: string
  original_filename: string
  mime_type: string
  file_size_bytes: number
  duration_seconds: number | null
  original_audio_url: string
  transcript: string
  edited_transcript: string
  transcription_status: 'pending' | 'processing' | 'completed' | 'failed'
  transcription_error: string
  short_summary: string
  detailed_story: string
  chapters: StoryChapter[]
  topics: string[]
  people: string[]
  places: string[]
  dates_events: string[]
  explicit_facts: string[]
  ai_interpretations: string[]
  unknown_details: string[]
  intelligence_status: 'pending' | 'processing' | 'completed' | 'failed'
  intelligence_error: string
  recording_consent_confirmed: boolean
  is_favorite?: boolean
  created_at: string
  updated_at: string
}

export interface VoiceProfile {
  id: string
  companion_id?: string | null
  family_member_name: string
  relationship: string
  language_code: string
  sarvam_voice_id: string
  reference_filename: string
  reference_audio_url: string
  reference_text: string
  provider_metadata?: Record<string, unknown>
  sample_duration_seconds?: number | null
  sample_quality_note?: string
  test_phrase_audio_url?: string | null
  consent_granted: boolean
  consent_speaker_name: string
  consent_rights_confirmed: boolean
  consent_statement: string
  consent_granted_at: string
  status: 'pending_registration' | 'active' | 'failed' | 'revoked'
  error_message: string
  revoked_at: string
  created_at: string
}

export interface VoiceBridgeOutput {
  id: string
  memory_id: string
  source_language: string
  target_language: string
  translated_text: string
  translation_provider: string
  audio_provider: string
  voice_profile_id: string | null
  generated_audio_url: string | null
  is_ai_generated: boolean
  consent_verified: boolean
  status: string
  error_message: string
  created_at: string
}

export interface ConversationTurn {
  id: string
  conversation_id: string
  companion_id: string
  turn_index: number
  speaker_role: 'user' | 'companion'
  text: string
  detected_language: string
  audio_url: string | null
  audio_provider: string
  is_ai_generated: boolean
  retrieved_memory_ids: string[]
  unknown_acknowledged: boolean
  promoted_fact_id: string
  created_at: string
}

export interface Conversation {
  id: string
  companion_id: string
  companion_name: string
  companion_relationship: string
  language_code: string
  turn_mode: string
  started_at: string
  ended_at: string
  duration_seconds: number
  status: string
  retain_audio: boolean
  retain_transcript: boolean
  usage_chars_tts: number
  usage_tokens_llm: number
  turn_count: number
  error_message: string
}

export interface ConversationDetail {
  conversation: Conversation
  turns: ConversationTurn[]
}

export interface LegacyMessage {
  id: string
  companion_id: string
  creator_name: string
  title: string
  milestone_type: string
  recipient_name: string
  recipient_relationship: string
  message_text: string
  audio_url: string | null
  audio_filename: string
  delivery_condition: string
  scheduled_unlock_at: string
  access_rule: string
  is_delivered: boolean
  consent_confirmed: boolean
  revoked_at: string
  created_at: string
  updated_at: string
}

export interface CallPrompt {
  id: string
  memory_id: string
  memory_title: string
  family_member_name: string
  question_text: string
  source_context: string
  is_favorite: boolean
  is_discussed: boolean
  discussed_at: string
  personal_notes: string
  reminder_at: string
  created_at: string
}

export interface CallLog {
  id: string
  family_member_name: string
  memory_id: string | null
  notes: string
  next_call_reminder_at: string
  called_at: string
  created_at: string
}

export interface CapabilitiesStatus {
  sarvam_api_configured: boolean
  sarvam_base_url: string
  realtime_voice_enabled?: boolean
  products: Record<
    string,
    {
      status: string
      model?: string
      enabled?: boolean
      detail: string
    }
  >
}
