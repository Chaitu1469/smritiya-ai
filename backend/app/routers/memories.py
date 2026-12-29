import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse

from ..config import get_settings
from ..database import delete_memory_fts, get_db, record_audit_event, sync_memory_fts
from ..models import MemoryOut, MemoryUpdateIn, StoryChapter
from ..services.blob_storage_service import (
    delete_stored_ref,
    is_remote_ref,
    persist_upload_bytes,
    read_stored_bytes,
    stored_file_response,
)
from ..services.saaras_service import transcribe_audio_with_saaras
from ..services.sarvam_client import SarvamServiceError
from ..services.storage_service import (
    compute_file_sha256,
    safe_unlink,
    save_validated_audio_upload,
)
from ..services.story_service import analyze_story_with_105b

router = APIRouter(prefix="/api/memories", tags=["memories"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_json_list(raw: str) -> list:
    try:
        val = json.loads(raw or "[]")
        return val if isinstance(val, list) else []
    except json.JSONDecodeError:
        return []


def _row_to_memory(row) -> MemoryOut:
    chapters_raw = _parse_json_list(row["chapters_json"])
    chapters = [
        StoryChapter(title=str(c.get("title", "")), summary=str(c.get("summary", "")))
        for c in chapters_raw
        if isinstance(c, dict)
    ]
    return MemoryOut(
        id=row["id"],
        companion_id=row["companion_id"] if "companion_id" in row.keys() else None,
        title=row["title"],
        family_member_name=row["family_member_name"],
        relationship=row["relationship"],
        spoken_language=row["spoken_language"],
        detected_language=row["detected_language"],
        original_filename=row["original_filename"],
        mime_type=row["mime_type"],
        file_size_bytes=row["file_size_bytes"],
        duration_seconds=row["duration_seconds"],
        original_audio_url=f"/api/memories/{row['id']}/audio",
        transcript=row["transcript"],
        edited_transcript=row["edited_transcript"],
        transcription_status=row["transcription_status"],
        transcription_error=row["transcription_error"],
        short_summary=row["short_summary"],
        detailed_story=row["detailed_story"],
        chapters=chapters,
        topics=[str(x) for x in _parse_json_list(row["topics_json"])],
        people=[str(x) for x in _parse_json_list(row["people_json"])],
        places=[str(x) for x in _parse_json_list(row["places_json"])],
        dates_events=[str(x) for x in _parse_json_list(row["dates_events_json"])],
        explicit_facts=[str(x) for x in _parse_json_list(row["explicit_facts_json"])],
        ai_interpretations=[str(x) for x in _parse_json_list(row["ai_interpretations_json"])],
        unknown_details=[str(x) for x in _parse_json_list(row["unknown_details_json"])],
        intelligence_status=row["intelligence_status"],
        intelligence_error=row["intelligence_error"],
        recording_consent_confirmed=bool(row["recording_consent_confirmed"]),
        is_favorite=bool(row["is_favorite"]) if "is_favorite" in row.keys() else False,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _get_memory_row_or_404(conn, memory_id: str):
    row = conn.execute("SELECT * FROM memories WHERE id = ?", (memory_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Memory not found.")
    return row


@router.get("", response_model=list[MemoryOut])
def list_memories(
    q: Optional[str] = Query(default=None),
    language: Optional[str] = Query(default=None),
    topic: Optional[str] = Query(default=None),
    family_member: Optional[str] = Query(default=None),
    companion_id: Optional[str] = Query(default=None),
    favorite: Optional[bool] = Query(default=None),
) -> list[MemoryOut]:
    clauses: list[str] = []
    params: list[object] = []

    if companion_id and companion_id != "all":
        clauses.append("companion_id = ?")
        params.append(companion_id)
    if favorite is True:
        clauses.append("COALESCE(is_favorite, 0) = 1")
    if language and language != "all":
        clauses.append("(detected_language = ? OR spoken_language = ?)")
        params.extend([language, language])
    if family_member and family_member != "all":
        clauses.append("LOWER(family_member_name) = LOWER(?)")
        params.append(family_member.strip())
    if q and q.strip():
        needle = f"%{q.strip().lower()}%"
        clauses.append(
            "(lower(title) LIKE ? OR lower(family_member_name) LIKE ? OR lower(short_summary) LIKE ? "
            "OR lower(COALESCE(NULLIF(edited_transcript, ''), transcript)) LIKE ? "
            "OR lower(topics_json) LIKE ? OR lower(people_json) LIKE ?)"
        )
        params.extend([needle] * 6)

    sql = "SELECT * FROM memories"
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    sql += " ORDER BY created_at DESC"

    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()

    memories = [_row_to_memory(r) for r in rows]

    if topic and topic != "all":
        t_low = topic.strip().lower()
        memories = [m for m in memories if any(t.lower() == t_low for t in m.topics)]

    return memories


@router.post("", response_model=MemoryOut, status_code=201)
async def create_memory(
    file: UploadFile = File(...),
    title: str = Form(default="Untitled Family Memory"),
    family_member_name: str = Form(default=""),
    relationship: str = Form(default=""),
    spoken_language: str = Form(default="unknown"),
    companion_id: str = Form(default=""),
    recording_consent_confirmed: bool = Form(default=False),
) -> MemoryOut:
    if not recording_consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit recording permission must be confirmed before saving a family audio memory.",
        )

    settings = get_settings()
    memory_id = str(uuid.uuid4())
    saved_path, safe_name, mime_type, size_bytes, duration_seconds = await save_validated_audio_upload(
        file, settings.originals_dir, memory_id
    )
    file_hash = compute_file_sha256(saved_path)

    if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
        stored_audio_ref = persist_upload_bytes(
            "originals",
            memory_id,
            saved_path.suffix,
            saved_path.read_bytes(),
            mime_type or "audio/wav",
            settings.originals_dir,
        )
        safe_unlink(str(saved_path))
    else:
        stored_audio_ref = str(saved_path)

    now = _now_iso()
    clean_title = title.strip() or "Untitled Family Memory"
    cid_val = companion_id.strip() or None

    with get_db() as conn:
        if file_hash:
            dup = conn.execute(
                "SELECT id, title FROM memories WHERE file_hash = ? AND COALESCE(companion_id, '') = COALESCE(?, '') LIMIT 1",
                (file_hash, cid_val),
            ).fetchone()
            if dup:
                delete_stored_ref(stored_audio_ref)
                raise HTTPException(
                    status_code=409,
                    detail=f"Duplicate audio recording already preserved as '{dup['title']}' (ID: {dup['id'][:8]}).",
                )
        if cid_val:
            comp = conn.execute("SELECT id FROM companions WHERE id = ?", (cid_val,)).fetchone()
            if not comp:
                cid_val = None
        conn.execute(
            """
            INSERT INTO memories (
                id, companion_id, title, family_member_name, relationship, spoken_language, detected_language,
                original_audio_path, original_filename, mime_type, file_size_bytes, file_hash, duration_seconds,
                recording_consent_confirmed, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                memory_id,
                cid_val,
                clean_title,
                family_member_name.strip(),
                relationship.strip(),
                spoken_language.strip() or "unknown",
                stored_audio_ref,
                safe_name,
                mime_type,
                size_bytes,
                file_hash,
                duration_seconds,
                1,
                now,
                now,
            ),
        )
        sync_memory_fts(conn, memory_id)
        record_audit_event(
            conn,
            "memory_uploaded",
            "memory",
            memory_id,
            detail=f"Preserved recording '{clean_title}' ({safe_name})",
        )
        row = _get_memory_row_or_404(conn, memory_id)
    return _row_to_memory(row)


@router.get("/{memory_id}", response_model=MemoryOut)
def get_memory(memory_id: str) -> MemoryOut:
    with get_db() as conn:
        row = _get_memory_row_or_404(conn, memory_id)
    return _row_to_memory(row)


@router.get("/{memory_id}/audio")
def get_original_memory_audio(memory_id: str):
    with get_db() as conn:
        row = _get_memory_row_or_404(conn, memory_id)
    try:
        return stored_file_response(
            row["original_audio_path"],
            row["original_filename"],
            media_type=row["mime_type"] or "audio/wav",
        )
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Original audio file could not be found.")


@router.patch("/{memory_id}", response_model=MemoryOut)
def update_memory(memory_id: str, payload: MemoryUpdateIn) -> MemoryOut:
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return get_memory(memory_id)

    allowed = {
        "companion_id",
        "title",
        "family_member_name",
        "relationship",
        "spoken_language",
        "edited_transcript",
        "short_summary",
        "detailed_story",
        "is_favorite",
    }
    filtered = {}
    for k, v in updates.items():
        if k not in allowed:
            continue
        if k == "is_favorite" and v is not None:
            filtered[k] = 1 if v else 0
        elif v is not None:
            filtered[k] = v
    filtered["updated_at"] = _now_iso()

    assignments = ", ".join(f"{k} = ?" for k in filtered.keys())
    values = list(filtered.values()) + [memory_id]

    with get_db() as conn:
        _get_memory_row_or_404(conn, memory_id)
        conn.execute(f"UPDATE memories SET {assignments} WHERE id = ?", values)
        sync_memory_fts(conn, memory_id)
        row = _get_memory_row_or_404(conn, memory_id)
    return _row_to_memory(row)


@router.delete("/{memory_id}")
def delete_memory(memory_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = _get_memory_row_or_404(conn, memory_id)
        generated_rows = conn.execute(
            "SELECT generated_audio_path FROM voice_bridge_outputs WHERE memory_id = ?",
            (memory_id,),
        ).fetchall()
        original_path = row["original_audio_path"]
        conn.execute("DELETE FROM memories WHERE id = ?", (memory_id,))
        delete_memory_fts(conn, memory_id)
        record_audit_event(conn, "memory_deleted", "memory", memory_id, detail=row["title"])

    delete_stored_ref(original_path)
    for g in generated_rows:
        delete_stored_ref(g["generated_audio_path"])

    return {"deleted": True, "memory_id": memory_id}


@router.post("/{memory_id}/transcribe", response_model=MemoryOut)
def transcribe_memory(
    memory_id: str,
    language_code: Optional[str] = Query(default=None),
    mode: str = Query(default="transcribe"),
    with_diarization: bool = Query(default=False),
) -> MemoryOut:
    settings = get_settings()
    with get_db() as conn:
        row = _get_memory_row_or_404(conn, memory_id)
        audio_ref = row["original_audio_path"]
        orig_name = row["original_filename"] or "memory.wav"
        chosen_lang = language_code or row["spoken_language"] or "unknown"
        duration_seconds = row["duration_seconds"]
        conn.execute(
            "UPDATE memories SET transcription_status = 'processing', transcription_error = '', updated_at = ? WHERE id = ?",
            (_now_iso(), memory_id),
        )

    temp_audio_path: Optional[Path] = None
    if is_remote_ref(audio_ref):
        try:
            raw_bytes, _ctype = read_stored_bytes(audio_ref)
        except FileNotFoundError:
            with get_db() as conn:
                conn.execute(
                    "UPDATE memories SET transcription_status = 'failed', transcription_error = ?, updated_at = ? WHERE id = ?",
                    ("Original audio file is unavailable in storage.", _now_iso(), memory_id),
                )
            raise HTTPException(status_code=404, detail="Original audio file is unavailable in storage.")
        ext = Path(orig_name).suffix.lower() or ".wav"
        settings.originals_dir.mkdir(parents=True, exist_ok=True)
        temp_audio_path = settings.originals_dir / f"tmp-stt-{memory_id}{ext}"
        temp_audio_path.write_bytes(raw_bytes)
        audio_path = temp_audio_path
    else:
        audio_path = Path(audio_ref)
        if not audio_path.exists():
            with get_db() as conn:
                conn.execute(
                    "UPDATE memories SET transcription_status = 'failed', transcription_error = ?, updated_at = ? WHERE id = ?",
                    ("Original audio file is missing on server disk.", _now_iso(), memory_id),
                )
            raise HTTPException(status_code=404, detail="Original audio file is missing on disk.")

    try:
        result = transcribe_audio_with_saaras(
            audio_path=audio_path,
            language_code=chosen_lang,
            mode=mode,
            duration_seconds=duration_seconds,
            with_diarization=with_diarization,
        )
    except SarvamServiceError as exc:
        with get_db() as conn:
            conn.execute(
                "UPDATE memories SET transcription_status = 'failed', transcription_error = ?, updated_at = ? WHERE id = ?",
                (str(exc), _now_iso(), memory_id),
            )
            row = _get_memory_row_or_404(conn, memory_id)
        raise HTTPException(status_code=502, detail=str(exc))
    finally:
        if temp_audio_path is not None:
            safe_unlink(str(temp_audio_path))

    transcript_text = result.get("transcript", "").strip()
    detected_lang = result.get("language_code") or ("" if chosen_lang == "unknown" else chosen_lang)
    now = _now_iso()

    with get_db() as conn:
        existing_edited = conn.execute(
            "SELECT edited_transcript FROM memories WHERE id = ?", (memory_id,)
        ).fetchone()["edited_transcript"]
        next_edited = existing_edited if existing_edited.strip() else transcript_text
        conn.execute(
            """
            UPDATE memories
            SET transcript = ?, edited_transcript = ?, detected_language = ?,
                transcription_status = 'completed', transcription_error = '', updated_at = ?
            WHERE id = ?
            """,
            (transcript_text, next_edited, detected_lang, now, memory_id),
        )
        sync_memory_fts(conn, memory_id)
        row = _get_memory_row_or_404(conn, memory_id)

    return _row_to_memory(row)


@router.post("/{memory_id}/analyze", response_model=MemoryOut)
def analyze_memory(memory_id: str) -> MemoryOut:
    with get_db() as conn:
        row = _get_memory_row_or_404(conn, memory_id)
        active_transcript = (row["edited_transcript"] or row["transcript"] or "").strip()
        if not active_transcript:
            raise HTTPException(
                status_code=400,
                detail="No transcript available yet. Run Saaras transcription or enter a transcript first.",
            )
        family_member_name = row["family_member_name"]
        relationship = row["relationship"]
        detected_language = row["detected_language"] or row["spoken_language"]
        current_title = row["title"]
        conn.execute(
            "UPDATE memories SET intelligence_status = 'processing', intelligence_error = '', updated_at = ? WHERE id = ?",
            (_now_iso(), memory_id),
        )

    try:
        analysis = analyze_story_with_105b(
            transcript=active_transcript,
            family_member_name=family_member_name,
            relationship=relationship,
            detected_language=detected_language,
        )
    except (SarvamServiceError, ValueError) as exc:
        with get_db() as conn:
            conn.execute(
                "UPDATE memories SET intelligence_status = 'failed', intelligence_error = ?, updated_at = ? WHERE id = ?",
                (str(exc), _now_iso(), memory_id),
            )
        raise HTTPException(status_code=502, detail=str(exc))

    now = _now_iso()
    final_title = (
        analysis["title"]
        if current_title in ("", "Untitled Family Memory") and analysis["title"]
        else current_title
    )

    with get_db() as conn:
        conn.execute(
            """
            UPDATE memories
            SET title = ?,
                short_summary = ?,
                detailed_story = ?,
                chapters_json = ?,
                topics_json = ?,
                people_json = ?,
                places_json = ?,
                dates_events_json = ?,
                explicit_facts_json = ?,
                ai_interpretations_json = ?,
                unknown_details_json = ?,
                intelligence_status = 'completed',
                intelligence_error = '',
                updated_at = ?
            WHERE id = ?
            """,
            (
                final_title,
                analysis["short_summary"],
                analysis["detailed_story"],
                json.dumps(analysis["chapters"]),
                json.dumps(analysis["topics"]),
                json.dumps(analysis["people"]),
                json.dumps(analysis["places"]),
                json.dumps(analysis["dates_events"]),
                json.dumps(analysis["explicit_facts"]),
                json.dumps(analysis["ai_interpretations"]),
                json.dumps(analysis["unknown_details"]),
                now,
                memory_id,
            ),
        )

        # Save generated call questions if none exist yet for this memory, or append unique ones
        existing_qs = {
            r["question_text"]
            for r in conn.execute(
                "SELECT question_text FROM call_prompts WHERE memory_id = ?", (memory_id,)
            ).fetchall()
        }
        for q in analysis.get("call_questions", []):
            if q["question_text"] not in existing_qs:
                conn.execute(
                    """
                    INSERT INTO call_prompts (
                        id, memory_id, family_member_name, question_text, source_context, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        memory_id,
                        family_member_name,
                        q["question_text"],
                        q.get("source_context", ""),
                        now,
                    ),
                )

        sync_memory_fts(conn, memory_id)
        row = _get_memory_row_or_404(conn, memory_id)

    return _row_to_memory(row)


@router.get("/{memory_id}/export")
def export_memory(memory_id: str, format: str = Query(default="markdown")):
    memory = get_memory(memory_id)
    if format == "json":
        return JSONResponse(content=memory.model_dump())

    md_lines = [
        f"# {memory.title}",
        "",
        f"- **Family Member:** {memory.family_member_name or 'Unspecified'} ({memory.relationship or 'Family'})",
        f"- **Language:** {memory.detected_language or memory.spoken_language}",
        f"- **Recorded:** {memory.created_at}",
        "",
        "## Short Summary",
        memory.short_summary or "_Not yet generated._",
        "",
        "## Transcript",
        memory.edited_transcript or memory.transcript or "_Not yet transcribed._",
        "",
        "## Detailed Story",
        memory.detailed_story or "_Not yet generated._",
        "",
        "## Explicit Facts vs. AI Interpretations",
        "### Explicitly Present in Recording",
        *([f"- {item}" for item in memory.explicit_facts] or ["- None extracted yet."]),
        "",
        "### AI Interpretations",
        *([f"- {item}" for item in memory.ai_interpretations] or ["- None."]),
        "",
        "### Unknown / Unstated Details",
        *([f"- {item}" for item in memory.unknown_details] or ["- None noted."]),
    ]
    return PlainTextResponse(
        content="\n".join(md_lines),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="memory-{memory.id[:8]}.md"'},
    )
