import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import get_db
from ..models import LegacyMessageOut, LegacyMessageUpdateIn
from ..services.storage_service import safe_unlink, save_validated_audio_upload

router = APIRouter(prefix="/api/legacy", tags=["legacy"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_legacy(row) -> LegacyMessageOut:
    return LegacyMessageOut(
        id=row["id"],
        companion_id=row["companion_id"],
        creator_name=row["creator_name"],
        title=row["title"],
        milestone_type=row["milestone_type"],
        recipient_name=row["recipient_name"],
        recipient_relationship=row["recipient_relationship"],
        message_text=row["message_text"],
        audio_url=f"/api/legacy/{row['id']}/audio" if row["audio_path"] else None,
        audio_filename=row["audio_filename"],
        delivery_condition=row["delivery_condition"],
        scheduled_unlock_at=row["scheduled_unlock_at"],
        access_rule=row["access_rule"],
        is_delivered=bool(row["is_delivered"]),
        consent_confirmed=bool(row["consent_confirmed"]),
        revoked_at=row["revoked_at"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("", response_model=list[LegacyMessageOut])
def list_legacy_messages(companion_id: Optional[str] = None) -> list[LegacyMessageOut]:
    with get_db() as conn:
        if companion_id:
            rows = conn.execute(
                "SELECT * FROM legacy_messages WHERE companion_id = ? ORDER BY created_at DESC",
                (companion_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM legacy_messages ORDER BY created_at DESC"
            ).fetchall()
    return [_row_to_legacy(r) for r in rows]


@router.post("", response_model=LegacyMessageOut, status_code=201)
async def create_legacy_message(
    companion_id: str = Form(...),
    creator_name: str = Form(...),
    title: str = Form(...),
    milestone_type: str = Form(default="birthday"),
    recipient_name: str = Form(...),
    recipient_relationship: str = Form(default=""),
    message_text: str = Form(default=""),
    delivery_condition: str = Form(default="On milestone date or authorized family request"),
    scheduled_unlock_at: str = Form(default=""),
    access_rule: str = Form(default="authorized_recipient_only"),
    consent_confirmed: bool = Form(default=False),
    audio_file: Optional[UploadFile] = File(default=None),
) -> LegacyMessageOut:
    if not consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit creator consent and delivery authorization are required for Digital Legacy messages.",
        )
    if not title.strip() or not recipient_name.strip() or not creator_name.strip():
        raise HTTPException(status_code=400, detail="Creator name, title, and recipient are required.")

    settings = get_settings()
    msg_id = str(uuid.uuid4())
    audio_path = ""
    audio_filename = ""
    if audio_file is not None and audio_file.filename:
        saved, safe_name, _mime, _size, _dur = await save_validated_audio_upload(
            audio_file, settings.legacy_dir, msg_id
        )
        audio_path = str(saved)
        audio_filename = safe_name

    if not message_text.strip() and not audio_path:
        raise HTTPException(status_code=400, detail="Provide a written letter, voice recording, or both.")

    now = _now_iso()
    with get_db() as conn:
        comp = conn.execute("SELECT id FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            safe_unlink(audio_path)
            raise HTTPException(status_code=404, detail="Companion profile not found.")
        conn.execute(
            """
            INSERT INTO legacy_messages (
                id, companion_id, creator_name, title, milestone_type, recipient_name,
                recipient_relationship, message_text, audio_path, audio_filename,
                delivery_condition, scheduled_unlock_at, access_rule, is_delivered,
                consent_confirmed, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
            """,
            (
                msg_id,
                companion_id,
                creator_name.strip(),
                title.strip(),
                milestone_type.strip() or "birthday",
                recipient_name.strip(),
                recipient_relationship.strip(),
                message_text.strip(),
                audio_path,
                audio_filename,
                delivery_condition.strip() or "On milestone date",
                scheduled_unlock_at.strip(),
                access_rule.strip() or "authorized_recipient_only",
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM legacy_messages WHERE id = ?", (msg_id,)).fetchone()
    return _row_to_legacy(row)


@router.get("/{legacy_id}/audio")
def get_legacy_audio(legacy_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT audio_path, audio_filename FROM legacy_messages WHERE id = ?", (legacy_id,)
        ).fetchone()
        if not row or not row["audio_path"]:
            raise HTTPException(status_code=404, detail="Legacy voice message not found.")
    path = Path(row["audio_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Legacy audio file missing on disk.")
    return FileResponse(path=str(path), filename=row["audio_filename"] or "legacy.wav")


@router.patch("/{legacy_id}", response_model=LegacyMessageOut)
def update_legacy_message(legacy_id: str, payload: LegacyMessageUpdateIn) -> LegacyMessageOut:
    updates = payload.model_dump(exclude_unset=True)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM legacy_messages WHERE id = ?", (legacy_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Legacy message not found.")
        if not updates:
            return _row_to_legacy(row)
        sets = []
        params = []
        for k, v in updates.items():
            if k == "is_delivered":
                sets.append("is_delivered = ?")
                params.append(1 if v else 0)
            else:
                sets.append(f"{k} = ?")
                params.append(v)
        sets.append("updated_at = ?")
        params.append(_now_iso())
        params.append(legacy_id)
        conn.execute(f"UPDATE legacy_messages SET {', '.join(sets)} WHERE id = ?", params)
        updated = conn.execute("SELECT * FROM legacy_messages WHERE id = ?", (legacy_id,)).fetchone()
    return _row_to_legacy(updated)


@router.delete("/{legacy_id}")
def delete_legacy_message(legacy_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT audio_path FROM legacy_messages WHERE id = ?", (legacy_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Legacy message not found.")
        safe_unlink(row["audio_path"])
        conn.execute("DELETE FROM legacy_messages WHERE id = ?", (legacy_id,))
    return {"revoked": True, "deleted": True, "legacy_id": legacy_id}
