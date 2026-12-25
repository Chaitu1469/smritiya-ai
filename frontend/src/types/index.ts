export interface StoryChapter {
  title: string
  summary: string
}

export interface Memory {
  id: string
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
  created_at: string
  updated_at: string
}

export interface VoiceProfile {
  id: string
  family_member_name: string
  relationship: string
  language_code: string
  sarvam_voice_id: string
  reference_filename: string
  reference_audio_url: string
  reference_text: string
  consent_granted: boolean
  consent_speaker_name: string
  consent_rights_confirmed: boolean
  consent_statement: string
  consent_granted_at: string
  status: 'pending_registration' | 'active' | 'revoked' | 'failed'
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
  status: 'pending' | 'completed' | 'text_only' | 'failed'
  error_message: string
  created_at: string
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
  products: {
    saaras: { status: string; model: string; detail: string }
    sarvam_105b: { status: string; model: string; detail: string }
    content_studio_ivc: { status: string; enabled: boolean; detail: string }
    bulbul_fallback: { status: string; model: string; detail: string }
    mayura_translate: { status: string; model: string; detail: string }
  }
}
