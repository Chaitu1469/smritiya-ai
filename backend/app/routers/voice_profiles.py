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
from ..services.blob_storage_service import (
    delete_stored_ref,
    is_remote_ref,
    persist_upload_bytes,
    read_stored_bytes,
    stored_file_response,
    stored_ref_exists,
)
from ..services.storage_service import (
    compute_file_sha256,
    safe_unlink,
    save_validated_audio_upload,
)
from ..services.standard_voice_catalog import NEUTRAL_VOICE_CONSENT_TEXT
from ..services.voice_cloning_service import (
    analyze_voice_sample,
    classify_voice_error,
    create_sarvam_voice_profile,
    delete_sarvam_voice_profile,
    generate_cloned_test_phrase,
    get_sarvam_voice_details,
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
    has_test = stored_ref_exists(row["test_phrase_audio_path"])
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
        vocal_duration_seconds=row["vocal_duration_seconds"] if "vocal_duration_seconds" in row.keys() else None,
        speech_detected=bool(row["speech_detected"]) if "speech_detected" in row.keys() and row["speech_detected"] is not None else True,
        failure_category=row["failure_category"] if "failure_category" in row.keys() and row["failure_category"] else "",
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
    saved_path, safe_name, mime_t, _size, duration_seconds = await save_validated_audio_upload(
        file, settings.voice_samples_dir, profile_id
    )
    file_hash = compute_file_sha256(saved_path)

    quality = analyze_voice_sample(saved_path)
    condition = quality["condition"]
    if condition == "corrupted":
        safe_unlink(str(saved_path))
        raise HTTPException(status_code=400, detail=str(quality["quality_note"]))

    measured_duration = quality["duration_seconds"] if quality["duration_seconds"] is not None else duration_seconds
    vocal_duration = quality.get("vocal_duration_seconds")
    speech_detected = bool(quality.get("speech_detected", True))
    quality_note = str(quality["quality_note"])

    now = _now_iso()
    speaker_name = consent_speaker_name.strip() or family_member_name.strip()
    statement = consent_statement.strip() or NEUTRAL_VOICE_CONSENT_TEXT

    sarvam_voice_id = ""
    reference_text = ""
    provider_meta_json = "{}"
    status = "pending_registration"
    failure_cat = ""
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

    if condition == "short_speech":
        status = "short_sample"
        failure_cat = "vocal_duration"
        error_message = "Your voice sample is saved, but it is too short for voice cloning. We've selected a standard voice instead."
    elif condition in ("empty", "silent"):
        status = "short_sample"
        failure_cat = "silent"
        error_message = "We couldn't detect speech in this recording. You can continue with a standard voice."
    elif register_with_sarvam and settings.has_api_key and settings.content_studio_enabled and settings.voice_cloning_enabled:
        try:
            res = create_sarvam_voice_profile(saved_path, family_member_name.strip(), language_code)
            sarvam_voice_id = res["sarvam_voice_id"]
            reference_text = res["reference_text"]
            provider_meta_json = res["provider_metadata_json"]
            status = "active"
        except (SarvamServiceError, RuntimeError, ValueError) as exc:
            failure_cat, friendly = classify_voice_error(exc)
            status = "short_sample" if failure_cat == "vocal_duration" else "failed"
            error_message = friendly
    elif register_with_sarvam and not settings.has_api_key:
        status = "pending_registration"
        error_message = "Voice sample saved locally. Voice cloning is not connected yet."

    if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
        stored_ref = persist_upload_bytes(
            "voice_samples",
            profile_id,
            saved_path.suffix,
            saved_path.read_bytes(),
            mime_t or "audio/wav",
            settings.voice_samples_dir,
        )
        safe_unlink(str(saved_path))
    else:
        stored_ref = str(saved_path)

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO voice_profiles (
                id, companion_id, family_member_name, relationship, language_code, sarvam_voice_id,
                reference_audio_path, reference_filename, file_hash, reference_text, provider_metadata_json,
                sample_duration_seconds, vocal_duration_seconds, speech_detected, failure_category, sample_quality_note,
                consent_granted, consent_speaker_name, consent_rights_confirmed,
                consent_statement, consent_granted_at, status, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                profile_id,
                cid_val,
                family_member_name.strip(),
                relationship.strip(),
                language_code,
                sarvam_voice_id,
                stored_ref,
                safe_name,
                file_hash,
                reference_text,
                provider_meta_json,
                measured_duration,
                vocal_duration,
                1 if speech_detected else 0,
                failure_cat,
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
        if cid_val and status == "active":
            conn.execute(
                "UPDATE companions SET voice_profile_id = ?, voice_mode = 'cloned_voice', voice_creation_status = 'cloned_ready', updated_at = ? WHERE id = ?",
                (profile_id, now, cid_val),
            )
        elif cid_val:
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
    settings = get_settings()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
        if row["status"] == "revoked" or not (row["consent_granted"] and row["consent_rights_confirmed"]):
            raise HTTPException(status_code=400, detail="Consent has been revoked or is incomplete.")
        ref = row["reference_audio_path"]
        ref_name = row["reference_filename"] or "sample.wav"

    temp_path: Optional[Path] = None
    if is_remote_ref(ref):
        try:
            raw, _ctype = read_stored_bytes(ref)
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail="Reference audio clip is unavailable in storage.")
        ext = Path(ref_name).suffix.lower() or ".wav"
        settings.voice_samples_dir.mkdir(parents=True, exist_ok=True)
        temp_path = settings.voice_samples_dir / f"tmp-reg-{profile_id}{ext}"
        temp_path.write_bytes(raw)
        audio_path = temp_path
    else:
        audio_path = Path(ref)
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
    finally:
        if temp_path is not None:
            safe_unlink(str(temp_path))

    with get_db() as conn:
        now = _now_iso()
        conn.execute(
            """
            UPDATE voice_profiles
            SET sarvam_voice_id = ?, reference_text = ?, provider_metadata_json = ?, status = 'active', error_message = ''
            WHERE id = ?
            """,
            (res["sarvam_voice_id"], res["reference_text"], res["provider_metadata_json"], profile_id),
        )
        linked_cid = row["companion_id"]
        if linked_cid:
            conn.execute(
                """
                UPDATE companions
                SET voice_profile_id = ?,
                    voice_mode = 'cloned_voice',
                    voice_creation_status = 'cloned_ready',
                    last_voice_error = '',
                    updated_at = ?
                WHERE id = ?
                """,
                (profile_id, now, linked_cid),
            )
            record_audit_event(
                conn,
                "voice_clone_retried_active",
                "companion",
                linked_cid,
                detail=f"Retry succeeded; switched companion to cloned voice profile '{profile_id}'",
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

    if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
        stored_test_ref = persist_upload_bytes(
            "generated", f"voice-test-{profile_id}", ".wav", out_path.read_bytes(), "audio/wav", settings.generated_dir
        )
        safe_unlink(str(out_path))
    else:
        stored_test_ref = str(out_path)

    with get_db() as conn:
        conn.execute(
            "UPDATE voice_profiles SET test_phrase_audio_path = ? WHERE id = ?",
            (stored_test_ref, profile_id),
        )
        updated = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
    return _row_to_profile(updated)


@router.get("/{profile_id}/audio")
def get_profile_reference_audio(profile_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice profile not found.")
    try:
        return stored_file_response(row["reference_audio_path"], row["reference_filename"])
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Reference audio has been deleted or revoked.")


@router.get("/{profile_id}/test-audio")
def get_profile_test_audio(profile_id: str):
    with get_db() as conn:
        row = conn.execute(
            "SELECT test_phrase_audio_path FROM voice_profiles WHERE id = ?", (profile_id,)
        ).fetchone()
        if not row or not row["test_phrase_audio_path"]:
            raise HTTPException(status_code=404, detail="No test phrase generated for this profile yet.")
    try:
        return stored_file_response(
            row["test_phrase_audio_path"],
            f"test-phrase-{profile_id[:8]}.wav",
            media_type="audio/wav",
        )
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Generated test audio file is missing.")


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

    delete_stored_ref(ref_path)
    delete_stored_ref(test_path)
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
