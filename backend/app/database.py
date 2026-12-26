import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .config import get_settings

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS companions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT '',
    photo_path TEXT NOT NULL DEFAULT '',
    photo_filename TEXT NOT NULL DEFAULT '',
    preferred_language TEXT NOT NULL DEFAULT 'te-IN',
    biography TEXT NOT NULL DEFAULT '',
    birth_year TEXT NOT NULL DEFAULT '',
    life_notes TEXT NOT NULL DEFAULT '',
    is_deceased INTEGER NOT NULL DEFAULT 0,
    is_legacy_self INTEGER NOT NULL DEFAULT 0,
    voice_profile_id TEXT,
    voice_mode TEXT NOT NULL DEFAULT 'cloned_voice',
    bulbul_speaker TEXT NOT NULL DEFAULT '',
    consent_authorizer_name TEXT NOT NULL DEFAULT '',
    consent_authorizer_relation TEXT NOT NULL DEFAULT '',
    consent_scope TEXT NOT NULL DEFAULT 'private_family_companion',
    consent_authorized_at TEXT NOT NULL DEFAULT '',
    consent_evidence_note TEXT NOT NULL DEFAULT '',
    access_rule TEXT NOT NULL DEFAULT 'private_owner',
    last_conversation_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    family_member_name TEXT NOT NULL DEFAULT '',
    relationship TEXT NOT NULL DEFAULT '',
    spoken_language TEXT NOT NULL DEFAULT 'unknown',
    detected_language TEXT NOT NULL DEFAULT '',
    original_audio_path TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    duration_seconds REAL,
    transcript TEXT NOT NULL DEFAULT '',
    edited_transcript TEXT NOT NULL DEFAULT '',
    transcription_status TEXT NOT NULL DEFAULT 'pending',
    transcription_error TEXT NOT NULL DEFAULT '',
    short_summary TEXT NOT NULL DEFAULT '',
    detailed_story TEXT NOT NULL DEFAULT '',
    chapters_json TEXT NOT NULL DEFAULT '[]',
    topics_json TEXT NOT NULL DEFAULT '[]',
    people_json TEXT NOT NULL DEFAULT '[]',
    places_json TEXT NOT NULL DEFAULT '[]',
    dates_events_json TEXT NOT NULL DEFAULT '[]',
    explicit_facts_json TEXT NOT NULL DEFAULT '[]',
    ai_interpretations_json TEXT NOT NULL DEFAULT '[]',
    unknown_details_json TEXT NOT NULL DEFAULT '[]',
    intelligence_status TEXT NOT NULL DEFAULT 'pending',
    intelligence_error TEXT NOT NULL DEFAULT '',
    recording_consent_confirmed INTEGER NOT NULL DEFAULT 0,
    companion_id TEXT REFERENCES companions(id) ON DELETE SET NULL,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS voice_profiles (
    id TEXT PRIMARY KEY,
    companion_id TEXT REFERENCES companions(id) ON DELETE SET NULL,
    family_member_name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT '',
    language_code TEXT NOT NULL,
    sarvam_voice_id TEXT NOT NULL DEFAULT '',
    reference_audio_path TEXT NOT NULL,
    reference_filename TEXT NOT NULL,
    reference_text TEXT NOT NULL DEFAULT '',
    provider_metadata_json TEXT NOT NULL DEFAULT '{}',
    sample_duration_seconds REAL,
    sample_quality_note TEXT NOT NULL DEFAULT '',
    test_phrase_audio_path TEXT NOT NULL DEFAULT '',
    consent_granted INTEGER NOT NULL DEFAULT 0,
    consent_speaker_name TEXT NOT NULL DEFAULT '',
    consent_rights_confirmed INTEGER NOT NULL DEFAULT 0,
    consent_statement TEXT NOT NULL DEFAULT '',
    consent_granted_at TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending_registration',
    error_message TEXT NOT NULL DEFAULT '',
    revoked_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companion_facts (
    id TEXT PRIMARY KEY,
    companion_id TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'story',
    provenance TEXT NOT NULL DEFAULT 'family_provided',
    source_type TEXT NOT NULL DEFAULT 'written',
    memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    language_code TEXT NOT NULL DEFAULT 'en-IN',
    media_path TEXT NOT NULL DEFAULT '',
    media_filename TEXT NOT NULL DEFAULT '',
    important_date TEXT NOT NULL DEFAULT '',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    is_verified_approved INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (companion_id) REFERENCES companions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    companion_id TEXT NOT NULL,
    language_code TEXT NOT NULL DEFAULT 'en-IN',
    turn_mode TEXT NOT NULL DEFAULT 'turn_based_streaming',
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL DEFAULT '',
    duration_seconds REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    retain_audio INTEGER NOT NULL DEFAULT 1,
    retain_transcript INTEGER NOT NULL DEFAULT 1,
    usage_chars_tts INTEGER NOT NULL DEFAULT 0,
    usage_tokens_llm INTEGER NOT NULL DEFAULT 0,
    error_message TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (companion_id) REFERENCES companions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversation_turns (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    companion_id TEXT NOT NULL,
    turn_index INTEGER NOT NULL,
    speaker_role TEXT NOT NULL,
    text TEXT NOT NULL,
    detected_language TEXT NOT NULL DEFAULT '',
    audio_path TEXT NOT NULL DEFAULT '',
    audio_provider TEXT NOT NULL DEFAULT 'none',
    is_ai_generated INTEGER NOT NULL DEFAULT 0,
    retrieved_memory_ids_json TEXT NOT NULL DEFAULT '[]',
    unknown_acknowledged INTEGER NOT NULL DEFAULT 0,
    promoted_fact_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (companion_id) REFERENCES companions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS legacy_messages (
    id TEXT PRIMARY KEY,
    companion_id TEXT NOT NULL,
    creator_name TEXT NOT NULL,
    title TEXT NOT NULL,
    milestone_type TEXT NOT NULL DEFAULT 'birthday',
    recipient_name TEXT NOT NULL,
    recipient_relationship TEXT NOT NULL DEFAULT '',
    message_text TEXT NOT NULL DEFAULT '',
    audio_path TEXT NOT NULL DEFAULT '',
    audio_filename TEXT NOT NULL DEFAULT '',
    delivery_condition TEXT NOT NULL DEFAULT 'On milestone date or authorized family request',
    scheduled_unlock_at TEXT NOT NULL DEFAULT '',
    access_rule TEXT NOT NULL DEFAULT 'authorized_recipient_only',
    is_delivered INTEGER NOT NULL DEFAULT 0,
    consent_confirmed INTEGER NOT NULL DEFAULT 1,
    revoked_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (companion_id) REFERENCES companions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS voice_bridge_outputs (
    id TEXT PRIMARY KEY,
    memory_id TEXT NOT NULL,
    source_language TEXT NOT NULL,
    target_language TEXT NOT NULL,
    translated_text TEXT NOT NULL DEFAULT '',
    translation_provider TEXT NOT NULL DEFAULT '',
    audio_provider TEXT NOT NULL DEFAULT 'none',
    voice_profile_id TEXT,
    generated_audio_path TEXT NOT NULL DEFAULT '',
    is_ai_generated INTEGER NOT NULL DEFAULT 1,
    consent_verified INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    error_message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
    FOREIGN KEY (voice_profile_id) REFERENCES voice_profiles(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS call_prompts (
    id TEXT PRIMARY KEY,
    memory_id TEXT NOT NULL,
    family_member_name TEXT NOT NULL DEFAULT '',
    question_text TEXT NOT NULL,
    source_context TEXT NOT NULL DEFAULT '',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    is_discussed INTEGER NOT NULL DEFAULT 0,
    discussed_at TEXT NOT NULL DEFAULT '',
    personal_notes TEXT NOT NULL DEFAULT '',
    reminder_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS call_logs (
    id TEXT PRIMARY KEY,
    family_member_name TEXT NOT NULL,
    memory_id TEXT,
    notes TEXT NOT NULL DEFAULT '',
    next_call_reminder_at TEXT NOT NULL DEFAULT '',
    called_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE SET NULL
);
"""


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, ddl: str) -> None:
    cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl};")


def init_db(db_path: Path | None = None) -> None:
    target = db_path or get_settings().db_path
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(target)) as conn:
        conn.executescript(SCHEMA_SQL)
        # Non-destructive upgrades for pre-existing local SQLite databases
        _ensure_column(conn, "memories", "companion_id", "TEXT")
        _ensure_column(conn, "memories", "is_favorite", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "voice_profiles", "companion_id", "TEXT")
        _ensure_column(conn, "voice_profiles", "provider_metadata_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "voice_profiles", "sample_duration_seconds", "REAL")
        _ensure_column(conn, "voice_profiles", "sample_quality_note", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "voice_profiles", "test_phrase_audio_path", "TEXT NOT NULL DEFAULT ''")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_memories_companion ON memories(companion_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_facts_companion ON companion_facts(companion_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_convs_companion ON conversations(companion_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_turns_conv ON conversation_turns(conversation_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_legacy_companion ON legacy_messages(companion_id);")
        conn.commit()


@contextmanager
def get_db(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    target = db_path or get_settings().db_path
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
