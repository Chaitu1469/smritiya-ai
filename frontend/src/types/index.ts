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
  voice_routing_mode?: 'CLONED' | 'STANDARD' | 'UNAVAILABLE'
  voice_preference?: 'feminine' | 'masculine' | 'choose'
  bulbul_speaker: string
  standard_voice_id?: string
  voice_language?: string
  voice_creation_status?: string
  last_voice_error?: string
  voice_status: string
  sarvam_voice_id: string
  consent_status?: string
  consent_timestamp?: string
  consent_authorizer_name: string
  consent_authorizer_relation: string
  consent_scope: string
  consent_authorized_at: string
  consent_evidence_note: string
  access_rule: string
  is_archived?: boolean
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
  vocal_duration_seconds?: number | null
  speech_detected?: boolean
  failure_category?: string
  sample_quality_note?: string
  test_phrase_audio_url?: string | null
  consent_granted: boolean
  consent_speaker_name: string
  consent_rights_confirmed: boolean
  consent_statement: string
  consent_granted_at: string
  status: 'pending_registration' | 'active' | 'short_sample' | 'failed' | 'revoked'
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
  stt_latency_ms?: number | null
  retrieval_ms?: number | null
  llm_first_token_ms?: number | null
  first_audio_ms?: number | null
  total_turn_ms?: number | null
  evidence_score?: number | null
  evidence_sufficient?: boolean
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

export interface FamilyEvent {
  id: string
  companion_id: string | null
  companion_name: string
  memory_id: string | null
  title: string
  event_type: string
  event_date: string
  approximate_date: string
  location: string
  description: string
  participants: string[]
  source_reference: string
  created_at: string
  updated_at: string
}

export interface MemoryContribution {
  id: string
  companion_id: string
  companion_name: string
  contributor_name: string
  contributor_relation: string
  contribution_type: string
  title: string
  content: string
  important_date: string
  media_url: string | null
  media_filename: string
  consent_confirmed: boolean
  status: 'pending' | 'approved' | 'rejected'
  review_note: string
  promoted_fact_id: string
  created_at: string
  updated_at: string
}

export interface StandardVoiceOption {
  voice_id: string
  label: string
  presentation: 'feminine' | 'masculine' | 'neutral'
  model: string
  language_code: string
  matches_preference?: boolean
}

export interface StandardVoiceListResponse {
  language_code: string
  tts_language_code: string
  native_supported: boolean
  note: string
  voices: StandardVoiceOption[]
}

export interface VoiceSampleAttachResponse {
  companion: Companion
  voice_routing_mode: 'CLONED' | 'STANDARD' | 'UNAVAILABLE'
  voice_creation_status: string
  condition: string
  sample_saved: boolean
  cloned: boolean
  fallback_used: boolean
  standard_voice_id: string
  standard_voice_label: string
  message: string
}

export interface BackendHealthInfo {
  status: string
  environment: string
  database_available: boolean
  database_mode?: string
  database_persistent?: boolean
  database_note?: string
  storage_available: boolean
  object_storage_mode?: string
  storage_ephemeral: boolean
  storage_note?: string
  websocket_supported?: boolean
  transport_mode?: 'websocket_realtime' | 'http_turns'
  sarvam_api_configured: boolean
  sarvam_auth_state: string
  sarvam_note: string
}

export interface HttpTurnResponse {
  user_turn_id: string
  user_transcript?: string
  detected_language?: string
  warning?: string
  voice_mode_used?: 'CLONED' | 'STANDARD' | 'UNAVAILABLE'
  fallback_used?: boolean
  audio_b64?: string | null
  audio_mime?: string | null
  metrics?: Record<string, unknown>
  assistant_turn: {
    id: string
    text: string
    detected_language?: string
    audio_url?: string | null
    audio_b64?: string | null
    audio_mime?: string | null
    audio_provider?: string
    voice_mode_used?: string
    fallback_used?: boolean
    retrieved_memory_ids?: string[]
  }
}

export interface FamilyRelationship {
  id: string
  companion_id: string | null
  source_kind: string
  source_id: string
  source_label: string
  relation_label: string
  target_kind: string
  target_id: string
  target_label: string
  notes: string
  created_at: string
}

export interface GraphNode {
  id: string
  kind: string
  label: string
  subtitle: string
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  label: string
}

export interface FamilyGraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
  relationships: FamilyRelationship[]
}

export interface MemoryAsset {
  id: string
  companion_id: string | null
  memory_id: string | null
  fact_id: string | null
  asset_kind: string
  title: string
  caption: string
  person_tags: string[]
  event_label: string
  file_url: string
  file_name: string
  mime_type: string
  file_size_bytes: number
  width: number | null
  height: number | null
  captured_at: string
  camera_model: string
  created_at: string
}

export interface UserJournal {
  id: string
  companion_id: string | null
  companion_name: string
  title: string
  audio_url: string | null
  audio_filename: string
  duration_seconds: number | null
  spoken_language: string
  transcript: string
  reflection_notes: string
  transcription_status: string
  transcription_error: string
  created_at: string
  updated_at: string
}

export interface AuditEvent {
  id: string
  event_type: string
  entity_type: string
  entity_id: string
  actor: string
  detail: string
  created_at: string
}

export interface ServiceHealthCheck {
  id: string
  service_key: string
  status: string
  latency_ms: number | null
  detail: string
  checked_at: string
}

export interface ApiUsageRecord {
  id: string
  service_key: string
  model: string
  operation: string
  companion_id: string
  conversation_id: string
  tokens_used: number
  chars_used: number
  latency_ms: number | null
  success: boolean | number
  error_message: string
  created_at: string
}

export interface StorageSummary {
  total_bytes: number
  total_files: number
  by_category: Record<string, { bytes: number; files: number }>
}

export interface WorkspaceSummary {
  counts: {
    companions: number
    memories: number
    companion_facts: number
    family_events: number
    pending_contributions: number
    pending_voice_profiles: number
    legacy_messages: number
    journals: number
  }
  storage: StorageSummary
  pending_contributions: Array<{
    id: string
    companion_id: string
    companion_name: string
    contributor_name: string
    title: string
    contribution_type: string
    created_at: string
  }>
  recent_contributions: Array<{
    id: string
    companion_id: string
    companion_name: string
    contributor_name: string
    title: string
    status: string
    created_at: string
  }>
  pending_voice_profiles: Array<{
    id: string
    family_member_name: string
    status: string
    error_message: string
    created_at: string
  }>
  service_health: ServiceHealthCheck[]
}

export interface SettingsState {
  sarvam_api_configured: boolean
  masked_api_key: string
  sarvam_base_url: string
  models: { stt: string; conversation: string; story: string }
  storage: StorageSummary
  preferences: {
    retain_conversation_audio: boolean
    retain_conversation_transcripts: boolean
    default_response_length: 'concise' | 'balanced' | 'detailed'
    default_language: string
    auto_vad_enabled: boolean
    simplified_mode?: boolean
    larger_text?: boolean
    notifications_enabled?: boolean
    playback_speed?: string
  }
  service_health: ServiceHealthCheck[]
  recent_usage: ApiUsageRecord[]
}

export interface ModelCatalogEntry {
  id: string
  display_name: string
  category: string
  provider: string
  context_length: number | null
  endpoints: string[]
  language_count: number | null
  role: string
  implemented: boolean
  live_status: string
  available_on_account: boolean | null
}

export interface ModelsDiscoveryResponse {
  discovered_from_api: boolean
  discovery_error: string
  discovered_v2_count: number
  models: ModelCatalogEntry[]
  routing_defaults: Record<string, string>
}

export interface RoutePreviewResponse {
  stt_model: string
  input_language: string
  output_language: string
  output_dir: 'ltr' | 'rtl'
  llm_model: string
  llm_language: string
  pipeline_mode: 'native' | 'translation_assisted'
  translation_model: string | null
  needs_input_pivot: boolean
  needs_output_pivot: boolean
  tts_supported: boolean
  tts_model: string | null
  tts_limitation: string
  notes: string[]
}

export interface ArchiveDocument {
  id: string
  companion_id: string | null
  title: string
  language_code: string
  original_filename: string
  file_url: string
  mime_type: string
  file_size_bytes: number
  model_used: string
  sarvam_job_id: string
  extracted_text: string
  extraction_status: string
  extraction_error: string
  review_status: 'pending_review' | 'approved'
  promoted_fact_id: string
  consent_confirmed: boolean
  created_at: string
  updated_at: string
}
