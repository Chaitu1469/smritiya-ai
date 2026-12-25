from typing import Optional
from pydantic import BaseModel, Field


class StoryChapter(BaseModel):
    title: str
    summary: str


class MemoryOut(BaseModel):
    id: str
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
    created_at: str
    updated_at: str


class MemoryUpdateIn(BaseModel):
    title: Optional[str] = None
    family_member_name: Optional[str] = None
    relationship: Optional[str] = None
    spoken_language: Optional[str] = None
    edited_transcript: Optional[str] = None
    short_summary: Optional[str] = None
    detailed_story: Optional[str] = None


class TranscribeRequest(BaseModel):
    language_code: Optional[str] = None
    mode: str = "transcribe"


class VoiceProfileOut(BaseModel):
    id: str
    family_member_name: str
    relationship: str
    language_code: str
    sarvam_voice_id: str
    reference_filename: str
    reference_audio_url: str
    reference_text: str
    consent_granted: bool
    consent_speaker_name: str
    consent_rights_confirmed: bool
    consent_statement: str
    consent_granted_at: str
    status: str
    error_message: str
    revoked_at: str
    created_at: str


class VoiceBridgeRequest(BaseModel):
    target_language: str
    mode: str = "cloned_voice"  # "cloned_voice" | "bulbul_tts" | "text_only"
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
