import uuid
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import get_db
from ..models import VoiceProfileOut
from ..services.sarvam_client import SarvamServiceError
from ..services.storage_service import safe_unlink, save_validated_audio_upload
from ..services.voice_bridge_service import (
    create_cloned_voice_in_sarvam,
    delete_cloned_voice_in_sarvam,
)

router = APIRouter(prefix="/api/voice-profiles", tags=["voice-profiles"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_profile(row) -> VoiceProfileOut:
    return VoiceProfileOut(
        id=row["id"],
        family_member_name=row["family_member_name"],
        relationship=row["relationship"],
        language_code=row["language_code"],
        sarvam_voice_id=row["sarvam_voice_id"],
        reference_filename=row["reference_filename"],
        reference_audio_url=f"/api/voice-profiles/{row['id']}/audio",
        reference_text=row["reference_text"],
        consent_granted=bool(row["consent_granted"]),
        consent_speaker_name=row["consent_speaker_name"],
        consent_rights_confirmed=bool(row["consent_rights_confirmed"]),
        consent_statement=row["consent_statement"],
        consent_granted_at=row["consent_granted_at"],
        status=row["status"],
        error_message=row["error_message"],
        revoked_at=row["revoked_at"],
        created_at=row["created_at"],
    )


@router.get("", response_model=list[VoiceProfileOut])
def list_voice_profiles() -> list[VoiceProfileOut]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM voice_profiles ORDER BY created_at DESC").fetchall()
    return [_row_to_profile(r) for r in rows]


@router.post("", response_model=VoiceProfileOut, status_code=201)
async def create_voice_profile(
    file: UploadFile = File(...),
    family_member_name: str = Form(...),
    relationship: str = Form(default=""),
    language_code: str = Form(default="te-IN"),
    consent_granted: bool = Form(default=False),
    consent_rights_confirmed: bool = Form(default=False),
    consent_speaker_name: str = Form(default=""),
    consent_statement: str = Form(default=""),
    register_with_sarvam: bool = Form(default=True),
) -> VoiceProfileOut:
    if not family_member_name.strip():
        raise HTTPException(status_code=400, detail="Family member name is required.")
    if not (consent_granted and consent_rights_confirmed):
        raise HTTPException(
            status_code=400,
            detail="Explicit speaker consent and authorization confirmation are required before saving a voice cloning profile.",
        )

    settings = get_settings()
    profile_id = str(uuid.uuid4())
    saved_path, safe_name, _mime, _size, duration_seconds = await save_validated_audio_upload(
        file, settings.voice_samples_dir, profile_id
    )

    if duration_seconds is not None and duration_seconds < 5.0:
        safe_unlink(str(saved_path))
        raise HTTPException(
            status_code=400,
            detail="Reference voice sample must be at least 5 seconds long (10–15 seconds recommended).",
        )

    now = _now_iso()
    speaker_name = consent_speaker_name.strip() or family_member_name.strip()
    statement = (
        consent_statement.strip()
        or f"Confirmed explicit permission from {speaker_name} to create and use an AI voice clone solely for family memories."
    )

    sarvam_voice_id = ""
    reference_text = ""
    status = "pending_registration"
    error_message = ""

    if register_with_sarvam and settings.has_api_key and settings.content_studio_enabled and settings.voice_cloning_enabled:
        try:
            res = create_cloned_voice_in_sarvam(saved_path, family_member_name.strip(), language_code)
            sarvam_voice_id = res["sarvam_voice_id"]
            reference_text = res["reference_text"]
            status = "active"
        except (SarvamServiceError, RuntimeError) as exc:
            status = "failed"
            error_message = str(exc)
    elif register_with_sarvam and not settings.has_api_key:
        status = "pending_registration"
        error_message = "Saved consent locally; Sarvam voice registration awaits SARVAM_API_KEY in .env."

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO voice_profiles (
                id, family_member_name, relationship, language_code, sarvam_voice_id,
                reference_audio_path, reference_filename, reference_text,
                consent_granted, consent_speaker_name, consent_rights_confirmed,
                consent_statement, consent_granted_at, status, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                profile_id,
                family_member_name.strip(),
                relationship.strip(),
                language_code,
                sarvam_voice_id,
                str(saved_path),
                safe_name,
                reference_text,
                1,
                speaker_name,
                1,
                statement,
                now,
                status,
                error_message,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
    return _row_to_profile(row)


@router.post("/{profile_id}/register", response_model=VoiceProfileOut)
def register_existing_profile_with_sarvam(profile_id: str) -> VoiceProfileOut:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
        if row["status"] == "revoked" or not (row["consent_granted"] and row["consent_rights_confirmed"]):
            raise HTTPException(status_code=400, detail="Consent has been revoked or is incomplete.")
        audio_path = Path(row["reference_audio_path"])
        if not audio_path.exists():
            raise HTTPException(status_code=404, detail="Reference audio clip is missing on disk.")

    try:
        res = create_cloned_voice_in_sarvam(
            audio_path, row["family_member_name"], row["language_code"]
        )
    except (SarvamServiceError, RuntimeError) as exc:
        with get_db() as conn:
            conn.execute(
                "UPDATE voice_profiles SET status = 'failed', error_message = ? WHERE id = ?",
                (str(exc), profile_id),
            )
        raise HTTPException(status_code=502, detail=str(exc))

    with get_db() as conn:
        conn.execute(
            """
            UPDATE voice_profiles
            SET sarvam_voice_id = ?, reference_text = ?, status = 'active', error_message = ''
            WHERE id = ?
            """,
            (res["sarvam_voice_id"], res["reference_text"], profile_id),
        )
        updated = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
    return _row_to_profile(updated)


@router.get("/{profile_id}/audio")
def get_profile_reference_audio(profile_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
    path = Path(row["reference_audio_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Reference audio has been deleted or revoked.")
    return FileResponse(path=str(path), filename=row["reference_filename"])


@router.delete("/{profile_id}")
def revoke_and_delete_voice_profile(profile_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
        sarvam_voice_id = row["sarvam_voice_id"]
        ref_path = row["reference_audio_path"]

    remote_error = ""
    if sarvam_voice_id:
        try:
            delete_cloned_voice_in_sarvam(sarvam_voice_id)
        except SarvamServiceError as exc:
            remote_error = str(exc)

    safe_unlink(ref_path)
    now = _now_iso()
    with get_db() as conn:
        conn.execute(
            """
            UPDATE voice_profiles
            SET status = 'revoked', consent_granted = 0, sarvam_voice_id = '', revoked_at = ?, error_message = ?
            WHERE id = ?
            """,
            (now, remote_error, profile_id),
        )
        conn.execute("DELETE FROM voice_profiles WHERE id = ?", (profile_id,))

    return {
        "revoked": True,
        "deleted": True,
        "profile_id": profile_id,
        "remote_cleanup_warning": remote_error or None,
    }
