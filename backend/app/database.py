import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .config import get_settings

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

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
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS voice_profiles (
    id TEXT PRIMARY KEY,
    family_member_name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT '',
    language_code TEXT NOT NULL,
    sarvam_voice_id TEXT NOT NULL DEFAULT '',
    reference_audio_path TEXT NOT NULL,
    reference_filename TEXT NOT NULL,
    reference_text TEXT NOT NULL DEFAULT '',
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


def init_db(db_path: Path | None = None) -> None:
    target = db_path or get_settings().db_path
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(target)) as conn:
        conn.executescript(SCHEMA_SQL)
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
