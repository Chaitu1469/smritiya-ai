import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import get_db, record_audit_event
from ..models import VoiceProfileOut, VoiceTestPhraseIn
from ..services.sarvam_client import SarvamServiceError
from ..services.storage_service import (
    compute_file_sha256,
    safe_unlink,
    save_validated_audio_upload,
)
from ..services.voice_cloning_service import (
    create_sarvam_voice_profile,
    delete_sarvam_voice_profile,
    generate_cloned_test_phrase,
    get_sarvam_voice_details,
    validate_voice_sample_quality,
)

router = APIRouter(prefix="/api/voice-profiles", tags=["voice-profiles"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_meta(raw: str) -> dict:
    try:
        v = json.loads(raw or "{}")
        return v if isinstance(v, dict) else {}
    except json.JSONDecodeError:
        return {}


def _row_to_profile(row) -> VoiceProfileOut:
    pid = row["id"]
    has_test = bool(row["test_phrase_audio_path"]) and Path(row["test_phrase_audio_path"]).exists()
    return VoiceProfileOut(
        id=pid,
        companion_id=row["companion_id"],
        family_member_name=row["family_member_name"],
        relationship=row["relationship"],
        language_code=row["language_code"],
        sarvam_voice_id=row["sarvam_voice_id"],
        reference_filename=row["reference_filename"],
        reference_audio_url=f"/api/voice-profiles/{pid}/audio",
        reference_text=row["reference_text"],
        provider_metadata=_parse_meta(row["provider_metadata_json"]),
        sample_duration_seconds=row["sample_duration_seconds"],
        sample_quality_note=row["sample_quality_note"],
        test_phrase_audio_url=f"/api/voice-profiles/{pid}/test-audio" if has_test else None,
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
def list_voice_profiles(companion_id: Optional[str] = None) -> list[VoiceProfileOut]:
    with get_db() as conn:
        if companion_id:
            rows = conn.execute(
                "SELECT * FROM voice_profiles WHERE companion_id = ? ORDER BY created_at DESC",
                (companion_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM voice_profiles ORDER BY created_at DESC"
            ).fetchall()
    return [_row_to_profile(r) for r in rows]


@router.post("", response_model=VoiceProfileOut, status_code=201)
async def create_voice_profile(
    file: UploadFile = File(...),
    family_member_name: str = Form(...),
    relationship: str = Form(default=""),
    language_code: str = Form(default="te-IN"),
    companion_id: str = Form(default=""),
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
    file_hash = compute_file_sha256(saved_path)

    try:
        quality = validate_voice_sample_quality(saved_path)
    except ValueError as val_exc:
        safe_unlink(str(saved_path))
        raise HTTPException(status_code=400, detail=str(val_exc))

    measured_duration = quality["duration_seconds"] if quality["duration_seconds"] is not None else duration_seconds
    quality_note = str(quality["quality_note"])

    now = _now_iso()
    speaker_name = consent_speaker_name.strip() or family_member_name.strip()
    statement = (
        consent_statement.strip()
        or f"Confirmed explicit permission from {speaker_name} to create and use an AI voice clone solely for family memories."
    )

    sarvam_voice_id = ""
    reference_text = ""
    provider_meta_json = "{}"
    status = "pending_registration"
    error_message = ""

    cid_val = companion_id.strip() or None
    if file_hash:
        with get_db() as conn:
            dup = conn.execute(
                "SELECT id, family_member_name FROM voice_profiles WHERE file_hash = ? AND COALESCE(companion_id, '') = COALESCE(?, '') AND status != 'revoked' LIMIT 1",
                (file_hash, cid_val),
            ).fetchone()
            if dup:
                safe_unlink(str(saved_path))
                raise HTTPException(
                    status_code=409,
                    detail=f"Duplicate voice sample clip already linked to '{dup['family_member_name']}'.",
                )

    if register_with_sarvam and settings.has_api_key and settings.content_studio_enabled and settings.voice_cloning_enabled:
        try:
            res = create_sarvam_voice_profile(saved_path, family_member_name.strip(), language_code)
            sarvam_voice_id = res["sarvam_voice_id"]
            reference_text = res["reference_text"]
            provider_meta_json = res["provider_metadata_json"]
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
                id, companion_id, family_member_name, relationship, language_code, sarvam_voice_id,
                reference_audio_path, reference_filename, file_hash, reference_text, provider_metadata_json,
                sample_duration_seconds, sample_quality_note,
                consent_granted, consent_speaker_name, consent_rights_confirmed,
                consent_statement, consent_granted_at, status, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                profile_id,
                cid_val,
                family_member_name.strip(),
                relationship.strip(),
                language_code,
                sarvam_voice_id,
                str(saved_path),
                safe_name,
                file_hash,
                reference_text,
                provider_meta_json,
                measured_duration,
                quality_note,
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
        if cid_val:
            conn.execute(
                "UPDATE companions SET voice_profile_id = ?, updated_at = ? WHERE id = ?",
                (profile_id, now, cid_val),
            )
        record_audit_event(
            conn,
            "voice_consent_recorded",
            "voice_profile",
            profile_id,
            actor=speaker_name,
            detail=f"Consent logged for {family_member_name.strip()} ({status})",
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
        res = create_sarvam_voice_profile(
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
            SET sarvam_voice_id = ?, reference_text = ?, provider_metadata_json = ?, status = 'active', error_message = ''
            WHERE id = ?
            """,
            (res["sarvam_voice_id"], res["reference_text"], res["provider_metadata_json"], profile_id),
        )
        updated = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
    return _row_to_profile(updated)


@router.get("/{profile_id}/status")
def sync_sarvam_voice_status(profile_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
    if not row["sarvam_voice_id"]:
        return {"profile_id": profile_id, "status": row["status"], "sarvam_voice_id": ""}
    try:
        details = get_sarvam_voice_details(row["sarvam_voice_id"])
        return {"profile_id": profile_id, **details}
    except (SarvamServiceError, RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/{profile_id}/test-phrase", response_model=VoiceProfileOut)
def synthesize_profile_test_phrase(profile_id: str, payload: VoiceTestPhraseIn) -> VoiceProfileOut:
    settings = get_settings()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
        if row["status"] != "active" or not row["sarvam_voice_id"]:
            raise HTTPException(
                status_code=400,
                detail="Voice profile must be registered and active in Sarvam Content Studio before generating a cloned test phrase.",
            )

    lang = payload.language_code or row["language_code"] or "en-IN"
    phrase = (
        payload.text
        or f"Namaste, this is an AI-generated test phrase preserved in {row['family_member_name']}'s voice."
    )
    out_path = settings.generated_dir / f"voice-test-{profile_id}.wav"

    try:
        generate_cloned_test_phrase(
            sarvam_voice_id=row["sarvam_voice_id"],
            text=phrase,
            language_code=lang,
            output_path=out_path,
        )
    except (SarvamServiceError, RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    with get_db() as conn:
        conn.execute(
            "UPDATE voice_profiles SET test_phrase_audio_path = ? WHERE id = ?",
            (str(out_path), profile_id),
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


@router.get("/{profile_id}/test-audio")
def get_profile_test_audio(profile_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT test_phrase_audio_path FROM voice_profiles WHERE id = ?", (profile_id,)
        ).fetchone()
        if not row or not row["test_phrase_audio_path"]:
            raise HTTPException(status_code=404, detail="No test phrase generated for this profile yet.")
    path = Path(row["test_phrase_audio_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Generated test audio file is missing.")
    return FileResponse(path=str(path), media_type="audio/wav", filename=f"test-phrase-{profile_id[:8]}.wav")


@router.delete("/{profile_id}")
def revoke_and_delete_voice_profile(profile_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
        sarvam_voice_id = row["sarvam_voice_id"]
        ref_path = row["reference_audio_path"]
        test_path = row["test_phrase_audio_path"]

    remote_error = ""
    if sarvam_voice_id:
        try:
            delete_sarvam_voice_profile(sarvam_voice_id)
        except SarvamServiceError as exc:
            remote_error = str(exc)

    safe_unlink(ref_path)
    safe_unlink(test_path)
    now = _now_iso()
    with get_db() as conn:
        conn.execute(
            "UPDATE companions SET voice_profile_id = NULL, updated_at = ? WHERE voice_profile_id = ?",
            (now, profile_id),
        )
        conn.execute(
            """
            UPDATE voice_profiles
            SET status = 'revoked', consent_granted = 0, sarvam_voice_id = '', revoked_at = ?, error_message = ?
            WHERE id = ?
            """,
            (now, remote_error, profile_id),
        )
        conn.execute("DELETE FROM voice_profiles WHERE id = ?", (profile_id,))
        record_audit_event(
            conn,
            "voice_profile_revoked",
            "voice_profile",
            profile_id,
            detail=f"Revoked consent and deleted voice profile '{row['family_member_name']}'",
        )

    return {
        "revoked": True,
        "deleted": True,
        "profile_id": profile_id,
        "remote_cleanup_warning": remote_error or None,
    }
