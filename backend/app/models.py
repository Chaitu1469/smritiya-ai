from typing import Any, Optional
from pydantic import BaseModel, Field


class StoryChapter(BaseModel):
    title: str
    summary: str


class CompanionOut(BaseModel):
    id: str
    name: str
    relationship: str
    photo_url: Optional[str] = None
    photo_filename: str = ""
    preferred_language: str
    biography: str
    birth_year: str
    life_notes: str
    is_deceased: bool
    is_legacy_self: bool
    voice_profile_id: Optional[str] = None
    voice_mode: str = "bulbul_preset"
    voice_routing_mode: str = "STANDARD"
    voice_preference: str = "choose"
    bulbul_speaker: str = ""
    standard_voice_id: str = ""
    voice_language: str = ""
    voice_creation_status: str = "standard_default"
    last_voice_error: str = ""
    voice_status: str = "none"
    sarvam_voice_id: str = ""
    consent_status: str = "not_requested"
    consent_timestamp: str = ""
    consent_authorizer_name: str
    consent_authorizer_relation: str
    consent_scope: str
    consent_authorized_at: str
    consent_evidence_note: str
    access_rule: str
    is_archived: bool = False
    memory_count: int = 0
    conversation_count: int = 0
    last_conversation_at: str
    created_at: str
    updated_at: str


class CompanionUpdateIn(BaseModel):
    name: Optional[str] = None
    relationship: Optional[str] = None
    preferred_language: Optional[str] = None
    biography: Optional[str] = None
    birth_year: Optional[str] = None
    life_notes: Optional[str] = None
    is_deceased: Optional[bool] = None
    is_legacy_self: Optional[bool] = None
    voice_profile_id: Optional[str] = None
    voice_mode: Optional[str] = None
    voice_preference: Optional[str] = None
    bulbul_speaker: Optional[str] = None
    standard_voice_id: Optional[str] = None
    voice_language: Optional[str] = None
    access_rule: Optional[str] = None
    is_archived: Optional[bool] = None


class CompanionFactCreateIn(BaseModel):
    category: str = "story"
    provenance: str = "family_provided"
    title: str
    content: str
    language_code: str = "en-IN"
    important_date: str = ""
    is_favorite: bool = False


class CompanionFactUpdateIn(BaseModel):
    category: Optional[str] = None
    provenance: Optional[str] = None
    title: Optional[str] = None
    content: Optional[str] = None
    language_code: Optional[str] = None
    important_date: Optional[str] = None
    is_favorite: Optional[bool] = None


class CompanionFactOut(BaseModel):
    id: str
    companion_id: str
    category: str
    provenance: str
    source_type: str
    memory_id: Optional[str] = None
    title: str
    content: str
    language_code: str
    media_url: Optional[str] = None
    media_filename: str = ""
    important_date: str = ""
    is_favorite: bool = False
    is_verified_approved: bool = True
    created_at: str
    updated_at: str


class MemoryOut(BaseModel):
    id: str
    companion_id: Optional[str] = None
    title: str
    family_member_name: str
    relationship: str
    spoken_language: str
    detected_language: str
    original_filename: str
    mime_type: str
    file_size_bytes: int
    duration_seconds: Optional[float] = None
    original_audio_url: str
    transcript: str
    edited_transcript: str
    transcription_status: str
    transcription_error: str
    short_summary: str
    detailed_story: str
    chapters: list[StoryChapter] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)
    people: list[str] = Field(default_factory=list)
    places: list[str] = Field(default_factory=list)
    dates_events: list[str] = Field(default_factory=list)
    explicit_facts: list[str] = Field(default_factory=list)
    ai_interpretations: list[str] = Field(default_factory=list)
    unknown_details: list[str] = Field(default_factory=list)
    intelligence_status: str
    intelligence_error: str
    recording_consent_confirmed: bool
    is_favorite: bool = False
    created_at: str
    updated_at: str


class MemoryUpdateIn(BaseModel):
    companion_id: Optional[str] = None
    title: Optional[str] = None
    family_member_name: Optional[str] = None
    relationship: Optional[str] = None
    spoken_language: Optional[str] = None
    edited_transcript: Optional[str] = None
    short_summary: Optional[str] = None
    detailed_story: Optional[str] = None
    is_favorite: Optional[bool] = None


class TranscribeRequest(BaseModel):
    language_code: Optional[str] = None
    mode: str = "transcribe"


class VoiceProfileOut(BaseModel):
    id: str
    companion_id: Optional[str] = None
    family_member_name: str
    relationship: str
    language_code: str
    sarvam_voice_id: str
    reference_filename: str
    reference_audio_url: str
    reference_text: str
    provider_metadata: dict[str, Any] = Field(default_factory=dict)
    sample_duration_seconds: Optional[float] = None
    vocal_duration_seconds: Optional[float] = None
    speech_detected: bool = True
    failure_category: str = ""
    sample_quality_note: str = ""
    test_phrase_audio_url: Optional[str] = None
    consent_granted: bool
    consent_speaker_name: str
    consent_rights_confirmed: bool
    consent_statement: str
    consent_granted_at: str
    status: str
    error_message: str
    revoked_at: str
    created_at: str


class VoiceTestPhraseIn(BaseModel):
    text: Optional[str] = None
    language_code: Optional[str] = None


class VoiceBridgeRequest(BaseModel):
    target_language: str
    mode: str = "cloned_voice"
    voice_profile_id: Optional[str] = None
    bulbul_speaker: Optional[str] = None
    consent_confirmed: bool = False


class VoiceBridgeOutputOut(BaseModel):
    id: str
    memory_id: str
    source_language: str
    target_language: str
    translated_text: str
    translation_provider: str
    audio_provider: str
    voice_profile_id: Optional[str] = None
    generated_audio_url: Optional[str] = None
    is_ai_generated: bool = True
    consent_verified: bool = False
    status: str
    error_message: str
    created_at: str


class ConversationCreateIn(BaseModel):
    companion_id: str
    language_code: Optional[str] = None
    retain_audio: bool = True
    retain_transcript: bool = True


class ConversationTurnIn(BaseModel):
    text: str
    language_code: Optional[str] = None
    output_language: Optional[str] = None
    response_length: str = "balanced"


class PromoteTurnIn(BaseModel):
    category: str = "story"
    title: Optional[str] = None


class ConversationTurnOut(BaseModel):
    id: str
    conversation_id: str
    companion_id: str
    turn_index: int
    speaker_role: str
    text: str
    detected_language: str
    audio_url: Optional[str] = None
    audio_provider: str
    is_ai_generated: bool
    retrieved_memory_ids: list[str] = Field(default_factory=list)
    unknown_acknowledged: bool = False
    promoted_fact_id: str = ""
    stt_latency_ms: Optional[float] = None
    retrieval_ms: Optional[float] = None
    llm_first_token_ms: Optional[float] = None
    first_audio_ms: Optional[float] = None
    total_turn_ms: Optional[float] = None
    evidence_score: Optional[float] = None
    evidence_sufficient: bool = True
    created_at: str


class ConversationOut(BaseModel):
    id: str
    companion_id: str
    companion_name: str = ""
    companion_relationship: str = ""
    language_code: str
    turn_mode: str
    started_at: str
    ended_at: str
    duration_seconds: float
    status: str
    retain_audio: bool
    retain_transcript: bool
    usage_chars_tts: int
    usage_tokens_llm: int
    turn_count: int = 0
    error_message: str = ""


class ConversationDetailOut(BaseModel):
    conversation: ConversationOut
    turns: list[ConversationTurnOut] = Field(default_factory=list)


class LegacyMessageUpdateIn(BaseModel):
    title: Optional[str] = None
    milestone_type: Optional[str] = None
    recipient_name: Optional[str] = None
    recipient_relationship: Optional[str] = None
    message_text: Optional[str] = None
    delivery_condition: Optional[str] = None
    scheduled_unlock_at: Optional[str] = None
    access_rule: Optional[str] = None
    is_delivered: Optional[bool] = None


class LegacyMessageOut(BaseModel):
    id: str
    companion_id: str
    creator_name: str
    title: str
    milestone_type: str
    recipient_name: str
    recipient_relationship: str
    message_text: str
    audio_url: Optional[str] = None
    audio_filename: str = ""
    delivery_condition: str
    scheduled_unlock_at: str
    access_rule: str
    is_delivered: bool
    consent_confirmed: bool
    revoked_at: str
    created_at: str
    updated_at: str


class CallPromptOut(BaseModel):
    id: str
    memory_id: str
    memory_title: str = ""
    family_member_name: str
    question_text: str
    source_context: str
    is_favorite: bool
    is_discussed: bool
    discussed_at: str
    personal_notes: str
    reminder_at: str
    created_at: str


class CallPromptGenerateIn(BaseModel):
    memory_id: Optional[str] = None
    family_member_name: Optional[str] = None


class CallPromptUpdateIn(BaseModel):
    is_favorite: Optional[bool] = None
    is_discussed: Optional[bool] = None
    personal_notes: Optional[str] = None
    reminder_at: Optional[str] = None


class CallLogCreateIn(BaseModel):
    family_member_name: str
    memory_id: Optional[str] = None
    notes: str = ""
    next_call_reminder_at: str = ""


class CallLogOut(BaseModel):
    id: str
    family_member_name: str
    memory_id: Optional[str] = None
    notes: str
    next_call_reminder_at: str
    called_at: str
    created_at: str


# ---------- Family Timeline, Contributions, Graph, Photo Assets, Journals & System Health ----------

class FamilyEventCreateIn(BaseModel):
    companion_id: Optional[str] = None
    memory_id: Optional[str] = None
    title: str
    event_type: str = "celebration"
    event_date: str = ""
    approximate_date: str = ""
    location: str = ""
    description: str = ""
    participants: list[str] = Field(default_factory=list)
    source_reference: str = ""


class FamilyEventUpdateIn(BaseModel):
    title: Optional[str] = None
    event_type: Optional[str] = None
    event_date: Optional[str] = None
    approximate_date: Optional[str] = None
    location: Optional[str] = None
    description: Optional[str] = None
    participants: Optional[list[str]] = None
    source_reference: Optional[str] = None


class FamilyEventOut(BaseModel):
    id: str
    companion_id: Optional[str] = None
    companion_name: str = ""
    memory_id: Optional[str] = None
    title: str
    event_type: str
    event_date: str
    approximate_date: str
    location: str
    description: str
    participants: list[str] = Field(default_factory=list)
    source_reference: str
    created_at: str
    updated_at: str


class MemoryContributionCreateIn(BaseModel):
    companion_id: str
    contributor_name: str
    contributor_relation: str = ""
    contribution_type: str = "story"
    title: str
    content: str
    important_date: str = ""
    consent_confirmed: bool = False


class MemoryContributionReviewIn(BaseModel):
    action: str  # "approve" | "reject"
    review_note: str = ""


class MemoryContributionOut(BaseModel):
    id: str
    companion_id: str
    companion_name: str = ""
    contributor_name: str
    contributor_relation: str
    contribution_type: str
    title: str
    content: str
    important_date: str
    media_url: Optional[str] = None
    media_filename: str = ""
    consent_confirmed: bool
    status: str
    review_note: str
    promoted_fact_id: str
    created_at: str
    updated_at: str


class FamilyRelationshipCreateIn(BaseModel):
    companion_id: Optional[str] = None
    source_kind: str = "person"
    source_id: str = ""
    source_label: str
    relation_label: str
    target_kind: str = "person"
    target_id: str = ""
    target_label: str
    notes: str = ""


class FamilyRelationshipOut(BaseModel):
    id: str
    companion_id: Optional[str] = None
    source_kind: str
    source_id: str
    source_label: str
    relation_label: str
    target_kind: str
    target_id: str
    target_label: str
    notes: str
    created_at: str


class MemoryAssetOut(BaseModel):
    id: str
    companion_id: Optional[str] = None
    memory_id: Optional[str] = None
    fact_id: Optional[str] = None
    asset_kind: str
    title: str
    caption: str
    person_tags: list[str] = Field(default_factory=list)
    event_label: str
    file_url: str
    file_name: str
    mime_type: str
    file_size_bytes: int
    width: Optional[int] = None
    height: Optional[int] = None
    captured_at: str
    camera_model: str
    created_at: str


class UserJournalOut(BaseModel):
    id: str
    companion_id: Optional[str] = None
    companion_name: str = ""
    title: str
    audio_url: Optional[str] = None
    audio_filename: str
    duration_seconds: Optional[float] = None
    spoken_language: str
    transcript: str
    reflection_notes: str
    transcription_status: str
    transcription_error: str
    created_at: str
    updated_at: str


class UserJournalUpdateIn(BaseModel):
    title: Optional[str] = None
    reflection_notes: Optional[str] = None
    transcript: Optional[str] = None


class AuditEventOut(BaseModel):
    id: str
    event_type: str
    entity_type: str
    entity_id: str
    actor: str
    detail: str
    created_at: str


class ServiceHealthOut(BaseModel):
    id: str
    service_key: str
    status: str
    latency_ms: Optional[float] = None
    detail: str
    checked_at: str


class ApiUsageOut(BaseModel):
    id: str
    service_key: str
    model: str
    operation: str
    companion_id: str
    conversation_id: str
    tokens_used: int
    chars_used: int
    latency_ms: Optional[float] = None
    success: bool
    error_message: str
    created_at: str
