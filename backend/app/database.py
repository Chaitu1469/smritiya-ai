import json
import re
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Sequence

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
    voice_mode TEXT NOT NULL DEFAULT 'bulbul_preset',
    voice_preference TEXT NOT NULL DEFAULT 'choose',
    bulbul_speaker TEXT NOT NULL DEFAULT '',
    standard_voice_id TEXT NOT NULL DEFAULT '',
    voice_language TEXT NOT NULL DEFAULT '',
    voice_creation_status TEXT NOT NULL DEFAULT 'standard_default',
    last_voice_error TEXT NOT NULL DEFAULT '',
    consent_status TEXT NOT NULL DEFAULT 'not_requested',
    consent_timestamp TEXT NOT NULL DEFAULT '',
    consent_authorizer_name TEXT NOT NULL DEFAULT '',
    consent_authorizer_relation TEXT NOT NULL DEFAULT '',
    consent_scope TEXT NOT NULL DEFAULT 'private_family_companion',
    consent_authorized_at TEXT NOT NULL DEFAULT '',
    consent_evidence_note TEXT NOT NULL DEFAULT '',
    access_rule TEXT NOT NULL DEFAULT 'private_owner',
    is_archived INTEGER NOT NULL DEFAULT 0,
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
    file_hash TEXT NOT NULL DEFAULT '',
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
    file_hash TEXT NOT NULL DEFAULT '',
    reference_text TEXT NOT NULL DEFAULT '',
    provider_metadata_json TEXT NOT NULL DEFAULT '{}',
    sample_duration_seconds REAL,
    vocal_duration_seconds REAL,
    speech_detected INTEGER NOT NULL DEFAULT 1,
    failure_category TEXT NOT NULL DEFAULT '',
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
    stt_latency_ms REAL,
    retrieval_ms REAL,
    llm_first_token_ms REAL,
    first_audio_ms REAL,
    total_turn_ms REAL,
    evidence_score REAL,
    evidence_sufficient INTEGER NOT NULL DEFAULT 1,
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

CREATE TABLE IF NOT EXISTS family_events (
    id TEXT PRIMARY KEY,
    companion_id TEXT REFERENCES companions(id) ON DELETE SET NULL,
    memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'celebration',
    event_date TEXT NOT NULL DEFAULT '',
    approximate_date TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    participants_json TEXT NOT NULL DEFAULT '[]',
    source_reference TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_contributions (
    id TEXT PRIMARY KEY,
    companion_id TEXT NOT NULL,
    contributor_name TEXT NOT NULL,
    contributor_relation TEXT NOT NULL DEFAULT '',
    contribution_type TEXT NOT NULL DEFAULT 'story',
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    important_date TEXT NOT NULL DEFAULT '',
    media_path TEXT NOT NULL DEFAULT '',
    media_filename TEXT NOT NULL DEFAULT '',
    consent_confirmed INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    review_note TEXT NOT NULL DEFAULT '',
    promoted_fact_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (companion_id) REFERENCES companions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS family_relationships (
    id TEXT PRIMARY KEY,
    companion_id TEXT REFERENCES companions(id) ON DELETE CASCADE,
    source_kind TEXT NOT NULL,
    source_id TEXT NOT NULL DEFAULT '',
    source_label TEXT NOT NULL,
    relation_label TEXT NOT NULL,
    target_kind TEXT NOT NULL,
    target_id TEXT NOT NULL DEFAULT '',
    target_label TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memory_assets (
    id TEXT PRIMARY KEY,
    companion_id TEXT REFERENCES companions(id) ON DELETE CASCADE,
    memory_id TEXT REFERENCES memories(id) ON DELETE SET NULL,
    fact_id TEXT REFERENCES companion_facts(id) ON DELETE SET NULL,
    asset_kind TEXT NOT NULL DEFAULT 'photograph',
    title TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    person_tags_json TEXT NOT NULL DEFAULT '[]',
    event_label TEXT NOT NULL DEFAULT '',
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    file_hash TEXT NOT NULL DEFAULT '',
    width INTEGER,
    height INTEGER,
    captured_at TEXT NOT NULL DEFAULT '',
    camera_model TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_journals (
    id TEXT PRIMARY KEY,
    companion_id TEXT REFERENCES companions(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    audio_path TEXT NOT NULL DEFAULT '',
    audio_filename TEXT NOT NULL DEFAULT '',
    duration_seconds REAL,
    file_hash TEXT NOT NULL DEFAULT '',
    spoken_language TEXT NOT NULL DEFAULT 'unknown',
    transcript TEXT NOT NULL DEFAULT '',
    reflection_notes TEXT NOT NULL DEFAULT '',
    transcription_status TEXT NOT NULL DEFAULT 'pending',
    transcription_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'owner',
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_health_checks (
    id TEXT PRIMARY KEY,
    service_key TEXT NOT NULL,
    status TEXT NOT NULL,
    latency_ms REAL,
    detail TEXT NOT NULL DEFAULT '',
    checked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS api_usage_records (
    id TEXT PRIMARY KEY,
    service_key TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT '',
    operation TEXT NOT NULL DEFAULT '',
    companion_id TEXT NOT NULL DEFAULT '',
    conversation_id TEXT NOT NULL DEFAULT '',
    tokens_used INTEGER NOT NULL DEFAULT 0,
    chars_used INTEGER NOT NULL DEFAULT 0,
    latency_ms REAL,
    success INTEGER NOT NULL DEFAULT 1,
    error_message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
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

CREATE TABLE IF NOT EXISTS memory_embeddings (
    id TEXT PRIMARY KEY,
    companion_id TEXT NOT NULL,
    item_kind TEXT NOT NULL,
    item_id TEXT NOT NULL,
    model TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    embedding_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(companion_id, item_kind, item_id, model),
    FOREIGN KEY (companion_id) REFERENCES companions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS archive_documents (
    id TEXT PRIMARY KEY,
    companion_id TEXT REFERENCES companions(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    language_code TEXT NOT NULL DEFAULT 'en-IN',
    original_filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/pdf',
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    file_hash TEXT NOT NULL DEFAULT '',
    model_used TEXT NOT NULL DEFAULT 'sarvam-vision-v1',
    sarvam_job_id TEXT NOT NULL DEFAULT '',
    extracted_text TEXT NOT NULL DEFAULT '',
    extraction_status TEXT NOT NULL DEFAULT 'pending',
    extraction_error TEXT NOT NULL DEFAULT '',
    review_status TEXT NOT NULL DEFAULT 'pending_review',
    promoted_fact_id TEXT NOT NULL DEFAULT '',
    consent_confirmed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""

# Indexes shared across SQLite and PostgreSQL
INDEX_SQL_STATEMENTS = [
    "CREATE INDEX IF NOT EXISTS idx_memories_companion ON memories(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_memories_hash ON memories(file_hash)",
    "CREATE INDEX IF NOT EXISTS idx_facts_companion ON companion_facts(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_convs_companion ON conversations(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_turns_conv ON conversation_turns(conversation_id)",
    "CREATE INDEX IF NOT EXISTS idx_legacy_companion ON legacy_messages(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_events_companion ON family_events(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_contribs_companion ON memory_contributions(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_rels_companion ON family_relationships(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_assets_companion ON memory_assets(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_journals_companion ON user_journals(companion_id)",
    "CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at)",
    "CREATE INDEX IF NOT EXISTS idx_health_service ON service_health_checks(service_key)",
    "CREATE INDEX IF NOT EXISTS idx_facts_comp_fav_created ON companion_facts(companion_id, is_favorite DESC, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_mem_comp_fav_created ON memories(companion_id, is_favorite DESC, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_vp_status ON voice_profiles(status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_contrib_status ON memory_contributions(status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_embeddings_companion ON memory_embeddings(companion_id, item_kind)",
    "CREATE INDEX IF NOT EXISTS idx_docs_companion ON archive_documents(companion_id, created_at DESC)",
]

POSTGRES_MIGRATION_COLUMNS = [
    ("companions", "is_archived", "INTEGER NOT NULL DEFAULT 0"),
    ("companions", "voice_preference", "TEXT NOT NULL DEFAULT 'choose'"),
    ("companions", "standard_voice_id", "TEXT NOT NULL DEFAULT ''"),
    ("companions", "voice_language", "TEXT NOT NULL DEFAULT ''"),
    ("companions", "voice_creation_status", "TEXT NOT NULL DEFAULT 'standard_default'"),
    ("companions", "last_voice_error", "TEXT NOT NULL DEFAULT ''"),
    ("companions", "consent_status", "TEXT NOT NULL DEFAULT 'not_requested'"),
    ("companions", "consent_timestamp", "TEXT NOT NULL DEFAULT ''"),
    ("voice_profiles", "companion_id", "TEXT"),
    ("voice_profiles", "file_hash", "TEXT NOT NULL DEFAULT ''"),
    ("voice_profiles", "provider_metadata_json", "TEXT NOT NULL DEFAULT '{}'"),
    ("voice_profiles", "sample_duration_seconds", "DOUBLE PRECISION"),
    ("voice_profiles", "vocal_duration_seconds", "DOUBLE PRECISION"),
    ("voice_profiles", "speech_detected", "INTEGER NOT NULL DEFAULT 1"),
    ("voice_profiles", "failure_category", "TEXT NOT NULL DEFAULT ''"),
    ("voice_profiles", "sample_quality_note", "TEXT NOT NULL DEFAULT ''"),
    ("voice_profiles", "test_phrase_audio_path", "TEXT NOT NULL DEFAULT ''"),
    ("memories", "companion_id", "TEXT"),
    ("memories", "is_favorite", "INTEGER NOT NULL DEFAULT 0"),
    ("memories", "file_hash", "TEXT NOT NULL DEFAULT ''"),
    ("conversation_turns", "stt_latency_ms", "DOUBLE PRECISION"),
    ("conversation_turns", "retrieval_ms", "DOUBLE PRECISION"),
    ("conversation_turns", "llm_first_token_ms", "DOUBLE PRECISION"),
    ("conversation_turns", "first_audio_ms", "DOUBLE PRECISION"),
    ("conversation_turns", "total_turn_ms", "DOUBLE PRECISION"),
    ("conversation_turns", "evidence_score", "DOUBLE PRECISION"),
    ("conversation_turns", "evidence_sufficient", "INTEGER NOT NULL DEFAULT 1"),
]

_DEFAULT_SETTINGS = {
    "retain_conversation_audio": "true",
    "retain_conversation_transcripts": "true",
    "default_response_length": "balanced",
    "default_language": "te-IN",
    "auto_vad_enabled": "true",
    "simplified_mode": "false",
    "larger_text": "false",
    "notifications_enabled": "true",
    "playback_speed": "1.0",
}

_POSTGRES_INITIALIZED_URL = ""


class DualRow:
    """sqlite3.Row-compatible row wrapper supporting index access, key access, `.keys()`, and `dict(row)`."""

    __slots__ = ("_columns", "_values", "_map")

    def __init__(self, columns: Sequence[str], values: Sequence[Any]) -> None:
        self._columns = tuple(columns)
        self._values = tuple(values)
        self._map = dict(zip(self._columns, self._values))

    def keys(self) -> list[str]:
        return list(self._columns)

    def __getitem__(self, key: int | str) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return self._map[key]

    def get(self, key: str, default: Any = None) -> Any:
        return self._map.get(key, default)

    def __contains__(self, key: object) -> bool:
        return key in self._map

    def __iter__(self) -> Iterator[Any]:
        return iter(self._values)

    def __len__(self) -> int:
        return len(self._values)

    def __repr__(self) -> str:
        return f"DualRow({self._map!r})"


def translate_sqlite_to_postgres(sql: str) -> str:
    """
    Safely translate the backend's ANSI SQL + SQLite `?` placeholders into PostgreSQL `%s`
    outside single/double-quoted string literals, and rewrite `INSERT OR IGNORE`.
    """
    stripped = sql.strip()
    if stripped.upper().startswith("PRAGMA "):
        return ""

    # Rewrite SQLite `INSERT OR IGNORE INTO ...` to PostgreSQL `INSERT INTO ... ON CONFLICT DO NOTHING`
    insert_ignore = False
    if re.match(r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\s+", stripped, flags=re.IGNORECASE):
        insert_ignore = True
        stripped = re.sub(
            r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\s+",
            "INSERT INTO ",
            stripped,
            count=1,
            flags=re.IGNORECASE,
        )

    out: list[str] = []
    in_single = False
    in_double = False
    i = 0
    n = len(stripped)
    while i < n:
        ch = stripped[i]
        if ch == "'" and not in_double:
            out.append(ch)
            if in_single and i + 1 < n and stripped[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_single = not in_single
        elif ch == '"' and not in_single:
            out.append(ch)
            in_double = not in_double
        elif ch == "%" and not in_single and not in_double:
            out.append("%%")
        elif ch == "?" and not in_single and not in_double:
            out.append("%s")
        else:
            out.append(ch)
        i += 1

    result = "".join(out)
    if insert_ignore:
        no_semi = result.rstrip().rstrip(";")
        result = f"{no_semi} ON CONFLICT DO NOTHING"
    return result


class PostgresCursorAdapter:
    def __init__(self, cur) -> None:
        self._cur = cur
        self._columns: list[str] = (
            [d.name for d in cur.description] if cur.description else []
        )

    def fetchone(self) -> DualRow | None:
        row = self._cur.fetchone()
        if row is None:
            return None
        return DualRow(self._columns, row)

    def fetchall(self) -> list[DualRow]:
        rows = self._cur.fetchall()
        if not rows:
            return []
        return [DualRow(self._columns, r) for r in rows]

    @property
    def rowcount(self) -> int:
        return int(self._cur.rowcount or 0)


class PostgresConnectionAdapter:
    """Thin sqlite3.Connection-compatible wrapper around a psycopg v3 connection."""

    is_postgres = True

    def __init__(self, raw_conn) -> None:
        self._conn = raw_conn

    def execute(self, sql: str, params: Sequence[Any] = ()) -> PostgresCursorAdapter:
        pg_sql = translate_sqlite_to_postgres(sql)
        cur = self._conn.cursor()
        if not pg_sql:
            return PostgresCursorAdapter(cur)
        if params:
            cur.execute(pg_sql, tuple(params))
        else:
            cur.execute(pg_sql)
        return PostgresCursorAdapter(cur)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def _postgres_schema_sql() -> str:
    # Convert SQLite DDL cleanly: strip PRAGMA line and use DOUBLE PRECISION for REAL.
    sql = re.sub(r"^\s*PRAGMA\s+[^;]+;\s*", "", SCHEMA_SQL, flags=re.IGNORECASE | re.MULTILINE)
    sql = re.sub(r"\bREAL\b", "DOUBLE PRECISION", sql)
    return sql


def _open_postgres_conn(database_url: str):
    import psycopg

    # `prepare_threshold=None` is mandatory for PgBouncer / Neon transaction pooling in serverless functions
    return psycopg.connect(database_url, autocommit=False, prepare_threshold=None, connect_timeout=10)


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, ddl: str) -> None:
    cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl};")


def has_fts5(conn: Any) -> bool:
    if getattr(conn, "is_postgres", False):
        return False
    try:
        row = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='companion_facts_fts'"
        ).fetchone()
        return bool(row)
    except sqlite3.Error:
        return False


def sync_fts_indexes(conn: Any) -> None:
    if not has_fts5(conn):
        return
    conn.execute("DELETE FROM companion_facts_fts;")
    for r in conn.execute(
        "SELECT id, companion_id, title, content, category, important_date FROM companion_facts"
    ).fetchall():
        conn.execute(
            "INSERT INTO companion_facts_fts (fact_id, companion_id, title, content, category, important_date) VALUES (?, ?, ?, ?, ?, ?)",
            (r[0], r[1], r[2], r[3], r[4], r[5]),
        )

    conn.execute("DELETE FROM memories_fts;")
    for r in conn.execute(
        "SELECT id, COALESCE(companion_id, ''), title, edited_transcript, transcript, short_summary, topics_json FROM memories"
    ).fetchall():
        txt = (r[3] or r[4] or "").strip()
        try:
            topics = " ".join(str(x) for x in json.loads(r[6] or "[]"))
        except Exception:
            topics = ""
        conn.execute(
            "INSERT INTO memories_fts (memory_id, companion_id, title, transcript_text, short_summary, topics) VALUES (?, ?, ?, ?, ?, ?)",
            (r[0], r[1], r[2], txt, r[5] or "", topics),
        )


def sync_fact_fts(conn: Any, fact_id: str) -> None:
    """Incrementally upsert or remove a single companion_fact in FTS5 (no-op on Postgres)."""
    if not has_fts5(conn):
        return
    conn.execute("DELETE FROM companion_facts_fts WHERE fact_id = ?", (fact_id,))
    r = conn.execute(
        "SELECT id, companion_id, title, content, category, important_date FROM companion_facts WHERE id = ?",
        (fact_id,),
    ).fetchone()
    if r:
        conn.execute(
            "INSERT INTO companion_facts_fts (fact_id, companion_id, title, content, category, important_date) VALUES (?, ?, ?, ?, ?, ?)",
            (r[0], r[1], r[2], r[3], r[4], r[5]),
        )


def delete_fact_fts(conn: Any, fact_id: str) -> None:
    if has_fts5(conn):
        conn.execute("DELETE FROM companion_facts_fts WHERE fact_id = ?", (fact_id,))


def sync_memory_fts(conn: Any, memory_id: str) -> None:
    if not has_fts5(conn):
        return
    conn.execute("DELETE FROM memories_fts WHERE memory_id = ?", (memory_id,))
    r = conn.execute(
        "SELECT id, COALESCE(companion_id, ''), title, edited_transcript, transcript, short_summary, topics_json FROM memories WHERE id = ?",
        (memory_id,),
    ).fetchone()
    if r:
        txt = (r[3] or r[4] or "").strip()
        try:
            topics = " ".join(str(x) for x in json.loads(r[6] or "[]"))
        except Exception:
            topics = ""
        conn.execute(
            "INSERT INTO memories_fts (memory_id, companion_id, title, transcript_text, short_summary, topics) VALUES (?, ?, ?, ?, ?, ?)",
            (r[0], r[1], r[2], txt, r[5] or "", topics),
        )


def delete_memory_fts(conn: Any, memory_id: str) -> None:
    if has_fts5(conn):
        conn.execute("DELETE FROM memories_fts WHERE memory_id = ?", (memory_id,))


def delete_companion_fts(conn: Any, companion_id: str) -> None:
    if not has_fts5(conn):
        return
    conn.execute("DELETE FROM companion_facts_fts WHERE companion_id = ?", (companion_id,))
    conn.execute("DELETE FROM memories_fts WHERE companion_id = ?", (companion_id,))


def record_audit_event(
    conn: Any,
    event_type: str,
    entity_type: str,
    entity_id: str,
    actor: str = "owner",
    detail: str = "",
) -> None:
    conn.execute(
        "INSERT INTO audit_events (id, event_type, entity_type, entity_id, actor, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            str(uuid.uuid4()),
            event_type,
            entity_type,
            entity_id,
            actor,
            detail[:500],
            datetime.now(timezone.utc).isoformat(),
        ),
    )


def _init_postgres(database_url: str) -> None:
    global _POSTGRES_INITIALIZED_URL
    raw = _open_postgres_conn(database_url)
    try:
        cur = raw.cursor()
        schema_sql = _postgres_schema_sql()
        for stmt in schema_sql.split(";"):
            clean = stmt.strip()
            if clean:
                cur.execute(clean)
        for tbl, col, ddl in POSTGRES_MIGRATION_COLUMNS:
            cur.execute(f"ALTER TABLE {tbl} ADD COLUMN IF NOT EXISTS {col} {ddl}")
        for idx_sql in INDEX_SQL_STATEMENTS:
            cur.execute(idx_sql)
        now = datetime.now(timezone.utc).isoformat()
        for k, v in _DEFAULT_SETTINGS.items():
            cur.execute(
                "INSERT INTO app_settings (key, value, updated_at) VALUES (%s, %s, %s) ON CONFLICT (key) DO NOTHING",
                (k, v, now),
            )
        raw.commit()
        _POSTGRES_INITIALIZED_URL = database_url
    except Exception:
        raw.rollback()
        raise
    finally:
        raw.close()


def init_db(db_path: Path | None = None) -> None:
    settings = get_settings()
    if settings.is_postgres and db_path is None:
        _init_postgres(settings.database_url)
        return

    # On Vercel serverless without DATABASE_URL, skip silent persistent claims during lifespan
    # (individual writes fail honestly with HTTP 503 unless ALLOW_EPHEMERAL_SQLITE=true).
    if settings.database_mode == "unconfigured_ephemeral" and db_path is None:
        return

    target = db_path or settings.db_path
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(target), timeout=10.0) as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA synchronous = NORMAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        conn.executescript(SCHEMA_SQL)
        # Non-destructive upgrades for pre-existing local SQLite databases
        _ensure_column(conn, "memories", "companion_id", "TEXT")
        _ensure_column(conn, "memories", "is_favorite", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "memories", "file_hash", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "companions", "is_archived", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "companions", "voice_preference", "TEXT NOT NULL DEFAULT 'choose'")
        _ensure_column(conn, "companions", "standard_voice_id", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "companions", "voice_language", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "companions", "voice_creation_status", "TEXT NOT NULL DEFAULT 'standard_default'")
        _ensure_column(conn, "companions", "last_voice_error", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "companions", "consent_status", "TEXT NOT NULL DEFAULT 'not_requested'")
        _ensure_column(conn, "companions", "consent_timestamp", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "voice_profiles", "companion_id", "TEXT")
        _ensure_column(conn, "voice_profiles", "file_hash", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "voice_profiles", "provider_metadata_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "voice_profiles", "sample_duration_seconds", "REAL")
        _ensure_column(conn, "voice_profiles", "vocal_duration_seconds", "REAL")
        _ensure_column(conn, "voice_profiles", "speech_detected", "INTEGER NOT NULL DEFAULT 1")
        _ensure_column(conn, "voice_profiles", "failure_category", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "voice_profiles", "sample_quality_note", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "voice_profiles", "test_phrase_audio_path", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "conversation_turns", "stt_latency_ms", "REAL")
        _ensure_column(conn, "conversation_turns", "retrieval_ms", "REAL")
        _ensure_column(conn, "conversation_turns", "llm_first_token_ms", "REAL")
        _ensure_column(conn, "conversation_turns", "first_audio_ms", "REAL")
        _ensure_column(conn, "conversation_turns", "total_turn_ms", "REAL")
        _ensure_column(conn, "conversation_turns", "evidence_score", "REAL")
        _ensure_column(conn, "conversation_turns", "evidence_sufficient", "INTEGER NOT NULL DEFAULT 1")

        # SQLite FTS5 indexes for fast hybrid full-text search
        try:
            conn.execute(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS companion_facts_fts USING fts5(
                    fact_id UNINDEXED,
                    companion_id UNINDEXED,
                    title,
                    content,
                    category,
                    important_date,
                    tokenize='unicode61'
                );
                """
            )
            conn.execute(
                """
                CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
                    memory_id UNINDEXED,
                    companion_id UNINDEXED,
                    title,
                    transcript_text,
                    short_summary,
                    topics,
                    tokenize='unicode61'
                );
                """
            )
            sync_fts_indexes(conn)
        except sqlite3.OperationalError:
            pass

        for idx_sql in INDEX_SQL_STATEMENTS:
            conn.execute(f"{idx_sql};")

        now = datetime.now(timezone.utc).isoformat()
        for k, v in _DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)",
                (k, v, now),
            )
        conn.commit()


class PersistentDatabaseNotConfigured(RuntimeError):
    """Raised in serverless production when DATABASE_URL (PostgreSQL) is missing."""


@contextmanager
def get_db(db_path: Path | None = None) -> Iterator[Any]:
    settings = get_settings()
    if settings.is_postgres and db_path is None:
        if _POSTGRES_INITIALIZED_URL != settings.database_url:
            _init_postgres(settings.database_url)
        raw = _open_postgres_conn(settings.database_url)
        adapter = PostgresConnectionAdapter(raw)
        try:
            yield adapter
            adapter.commit()
        except Exception:
            adapter.rollback()
            raise
        finally:
            adapter.close()
        return

    if settings.database_mode == "unconfigured_ephemeral" and db_path is None:
        raise PersistentDatabaseNotConfigured(
            "Persistent PostgreSQL database (DATABASE_URL) is not configured on the backend service. "
            "Configure Neon Postgres or Supabase Postgres on Vercel to save family profiles across instances."
        )

    target = db_path or settings.db_path
    conn = sqlite3.connect(str(target), timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
