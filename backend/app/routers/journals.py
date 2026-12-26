import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import get_db, record_audit_event
from ..models import UserJournalOut, UserJournalUpdateIn
from ..services.saaras_service import transcribe_audio_with_saaras
from ..services.sarvam_client import SarvamServiceError
from ..services.storage_service import (
    compute_file_sha256,
    safe_unlink,
    save_validated_audio_upload,
)

router = APIRouter(prefix="/api/journals", tags=["journals"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_journal(conn, row) -> UserJournalOut:
    cname = ""
    if row["companion_id"]:
        comp = conn.execute("SELECT name FROM companions WHERE id = ?", (row["companion_id"],)).fetchone()
        if comp:
            cname = comp["name"]
    return UserJournalOut(
        id=row["id"],
        companion_id=row["companion_id"],
        companion_name=cname,
        title=row["title"],
        audio_url=f"/api/journals/{row['id']}/audio" if row["audio_path"] else None,
        audio_filename=row["audio_filename"],
        duration_seconds=row["duration_seconds"],
        spoken_language=row["spoken_language"],
        transcript=row["transcript"],
        reflection_notes=row["reflection_notes"],
        transcription_status=row["transcription_status"],
        transcription_error=row["transcription_error"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("", response_model=list[UserJournalOut])
def list_journals(
    companion_id: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    date_prefix: Optional[str] = Query(default=None),
) -> list[UserJournalOut]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM user_journals ORDER BY created_at DESC").fetchall()
        items = [_row_to_journal(conn, r) for r in rows]

    if companion_id and companion_id != "all":
        items = [j for j in items if j.companion_id == companion_id]
    if date_prefix and date_prefix.strip():
        items = [j for j in items if j.created_at.startswith(date_prefix.strip())]
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            j
            for j in items
            if needle in j.title.lower()
            or needle in j.transcript.lower()
            or needle in j.reflection_notes.lower()
            or needle in j.companion_name.lower()
        ]
    return items


@router.post("", response_model=UserJournalOut, status_code=201)
async def create_journal(
    title: str = Form(...),
    companion_id: str = Form(default=""),
    spoken_language: str = Form(default="unknown"),
    reflection_notes: str = Form(default=""),
    audio_file: Optional[UploadFile] = File(default=None),
) -> UserJournalOut:
    clean_title = title.strip()
    if not clean_title:
        raise HTTPException(status_code=400, detail="Journal title is required.")

    settings = get_settings()
    jid = str(uuid.uuid4())
    audio_path = ""
    audio_filename = ""
    duration_seconds = None
    file_hash = ""
    status = "none"

    if audio_file is not None and audio_file.filename:
        saved, safe_name, _mime, _sz, dur = await save_validated_audio_upload(
            audio_file, settings.originals_dir, f"journal-{jid}"
        )
        file_hash = compute_file_sha256(saved)
        audio_path = str(saved)
        audio_filename = safe_name
        duration_seconds = dur
        status = "pending"

    if not audio_path and not reflection_notes.strip():
        raise HTTPException(status_code=400, detail="Record or attach audio, or write reflection notes.")

    cid = companion_id.strip() or None
    now = _now_iso()
    with get_db() as conn:
        if file_hash:
            dup = conn.execute(
                "SELECT id, title FROM user_journals WHERE file_hash = ? LIMIT 1", (file_hash,)
            ).fetchone()
            if dup:
                safe_unlink(audio_path)
                raise HTTPException(
                    status_code=409,
                    detail=f"Duplicate reflection recording already preserved as '{dup['title']}'.",
                )
        conn.execute(
            """
            INSERT INTO user_journals (
                id, companion_id, title, audio_path, audio_filename, duration_seconds,
                file_hash, spoken_language, transcript, reflection_notes,
                transcription_status, transcription_error, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, '', ?, ?)
            """,
            (
                jid,
                cid,
                clean_title,
                audio_path,
                audio_filename,
                duration_seconds,
                file_hash,
                spoken_language.strip() or "unknown",
                reflection_notes.strip(),
                status,
                now,
                now,
            ),
        )
        record_audit_event(conn, "journal_created", "user_journal", jid, detail=clean_title)
        row = conn.execute("SELECT * FROM user_journals WHERE id = ?", (jid,)).fetchone()
        return _row_to_journal(conn, row)


@router.post("/{journal_id}/transcribe", response_model=UserJournalOut)
def transcribe_journal(journal_id: str) -> UserJournalOut:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM user_journals WHERE id = ?", (journal_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Journal entry not found.")
        if not row["audio_path"]:
            raise HTTPException(status_code=400, detail="No audio recording attached to this journal entry.")
        path = Path(row["audio_path"])
        if not path.exists():
            raise HTTPException(status_code=404, detail="Journal audio file is missing on disk.")
        chosen_lang = row["spoken_language"] or "unknown"
        dur = row["duration_seconds"]

    try:
        result = transcribe_audio_with_saaras(
            audio_path=path,
            language_code=chosen_lang,
            mode="transcribe",
            duration_seconds=dur,
        )
    except SarvamServiceError as exc:
        with get_db() as conn:
            conn.execute(
                "UPDATE user_journals SET transcription_status = 'failed', transcription_error = ?, updated_at = ? WHERE id = ?",
                (str(exc), _now_iso(), journal_id),
            )
        raise HTTPException(status_code=502, detail=str(exc))

    now = _now_iso()
    with get_db() as conn:
        conn.execute(
            """
            UPDATE user_journals
            SET transcript = ?, spoken_language = ?, transcription_status = 'completed',
                transcription_error = '', updated_at = ?
            WHERE id = ?
            """,
            (
                result.get("transcript", "").strip(),
                result.get("language_code") or chosen_lang,
                now,
                journal_id,
            ),
        )
        updated = conn.execute("SELECT * FROM user_journals WHERE id = ?", (journal_id,)).fetchone()
        return _row_to_journal(conn, updated)


@router.get("/{journal_id}/audio")
def get_journal_audio(journal_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT audio_path, audio_filename FROM user_journals WHERE id = ?", (journal_id,)
        ).fetchone()
        if not row or not row["audio_path"]:
            raise HTTPException(status_code=404, detail="Journal audio not found.")
    path = Path(row["audio_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Journal audio missing on disk.")
    return FileResponse(path=str(path), filename=row["audio_filename"] or "journal.wav")


@router.patch("/{journal_id}", response_model=UserJournalOut)
def update_journal(journal_id: str, payload: UserJournalUpdateIn) -> UserJournalOut:
    updates = payload.model_dump(exclude_unset=True)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM user_journals WHERE id = ?", (journal_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Journal entry not found.")
        if not updates:
            return _row_to_journal(conn, row)
        sets = [f"{k} = ?" for k in updates.keys()]
        params = list(updates.values())
        sets.append("updated_at = ?")
        params.extend([_now_iso(), journal_id])
        conn.execute(f"UPDATE user_journals SET {', '.join(sets)} WHERE id = ?", params)
        updated = conn.execute("SELECT * FROM user_journals WHERE id = ?", (journal_id,)).fetchone()
        return _row_to_journal(conn, updated)


@router.delete("/{journal_id}")
def delete_journal(journal_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT audio_path, title FROM user_journals WHERE id = ?", (journal_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Journal entry not found.")
        safe_unlink(row["audio_path"])
        conn.execute("DELETE FROM user_journals WHERE id = ?", (journal_id,))
        record_audit_event(conn, "journal_deleted", "user_journal", journal_id, detail=row["title"])
    return {"deleted": True, "journal_id": journal_id}
