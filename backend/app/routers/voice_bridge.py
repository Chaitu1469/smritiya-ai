import uuid
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import get_db
from ..models import VoiceBridgeOutputOut, VoiceBridgeRequest
from ..services.sarvam_client import SarvamServiceError
from ..services.storage_service import safe_unlink
from ..services.voice_bridge_service import (
    synthesize_bulbul_fallback_audio,
    synthesize_cloned_voice_audio,
    translate_story_for_family,
)

router = APIRouter(prefix="/api/voice-bridge", tags=["voice-bridge"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_output(row) -> VoiceBridgeOutputOut:
    has_audio = bool(row["generated_audio_path"]) and Path(row["generated_audio_path"]).exists()
    return VoiceBridgeOutputOut(
        id=row["id"],
        memory_id=row["memory_id"],
        source_language=row["source_language"],
        target_language=row["target_language"],
        translated_text=row["translated_text"],
        translation_provider=row["translation_provider"],
        audio_provider=row["audio_provider"],
        voice_profile_id=row["voice_profile_id"],
        generated_audio_url=f"/api/voice-bridge/outputs/{row['id']}/audio" if has_audio else None,
        is_ai_generated=bool(row["is_ai_generated"]),
        consent_verified=bool(row["consent_verified"]),
        status=row["status"],
        error_message=row["error_message"],
        created_at=row["created_at"],
    )


@router.get("/memories/{memory_id}", response_model=list[VoiceBridgeOutputOut])
def list_outputs_for_memory(memory_id: str) -> list[VoiceBridgeOutputOut]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM voice_bridge_outputs WHERE memory_id = ? ORDER BY created_at DESC",
            (memory_id,),
        ).fetchall()
    return [_row_to_output(r) for r in rows]


@router.post("/memories/{memory_id}", response_model=VoiceBridgeOutputOut, status_code=201)
def create_voice_bridge_output(memory_id: str, payload: VoiceBridgeRequest) -> VoiceBridgeOutputOut:
    allowed_modes = {"cloned_voice", "bulbul_tts", "text_only"}
    if payload.mode not in allowed_modes:
        raise HTTPException(status_code=400, detail=f"Invalid mode '{payload.mode}'.")

    with get_db() as conn:
        mem = conn.execute("SELECT * FROM memories WHERE id = ?", (memory_id,)).fetchone()
        if not mem:
            raise HTTPException(status_code=404, detail="Memory not found.")

        source_text = (
            mem["detailed_story"]
            or mem["edited_transcript"]
            or mem["transcript"]
            or mem["short_summary"]
            or ""
        ).strip()
        if not source_text:
            raise HTTPException(
                status_code=400,
                detail="Memory has no transcript or story text yet. Transcribe or edit the transcript first.",
            )

        source_lang = mem["detected_language"] or mem["spoken_language"] or "unknown"

        profile = None
        if payload.mode == "cloned_voice":
            if not payload.consent_confirmed:
                raise HTTPException(
                    status_code=400,
                    detail="Explicit speaker consent confirmation is required to synthesize cloned voice audio.",
                )
            if not payload.voice_profile_id:
                raise HTTPException(
                    status_code=400,
                    detail="Select a consented voice profile, or switch to Standard AI Voice (Bulbul) / Text-Only translation.",
                )
            profile = conn.execute(
                "SELECT * FROM voice_profiles WHERE id = ?", (payload.voice_profile_id,)
            ).fetchone()
            if not profile:
                raise HTTPException(status_code=404, detail="Selected voice profile was not found.")
            if not (profile["consent_granted"] and profile["consent_rights_confirmed"]) or profile["status"] == "revoked":
                raise HTTPException(
                    status_code=400,
                    detail="Voice cloning consent for this profile is missing or revoked.",
                )
            if not profile["sarvam_voice_id"]:
                raise HTTPException(
                    status_code=400,
                    detail="Selected voice profile has not been registered with Sarvam Content Studio yet. Register it first or use Standard AI Voice (Bulbul).",
                )

    try:
        translated_text, translation_provider = translate_story_for_family(
            text=source_text,
            source_language=source_lang,
            target_language=payload.target_language,
        )
    except (SarvamServiceError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    settings = get_settings()
    output_id = str(uuid.uuid4())
    audio_path_str = ""
    audio_provider = "none"
    consent_verified = False
    status = "text_only"
    error_message = ""

    if payload.mode == "cloned_voice" and profile is not None:
        out_path = settings.generated_dir / f"{output_id}.wav"
        try:
            synthesize_cloned_voice_audio(
                text=translated_text,
                target_language=payload.target_language,
                sarvam_voice_id=profile["sarvam_voice_id"],
                output_path=out_path,
            )
            audio_path_str = str(out_path)
            audio_provider = "content-studio-ivc"
            consent_verified = True
            status = "completed"
        except (SarvamServiceError, RuntimeError, ValueError) as exc:
            status = "text_only"
            error_message = f"Cloned voice synthesis unavailable ({exc}). Translated text was preserved; you may retry or choose Standard AI Voice (Bulbul)."

    elif payload.mode == "bulbul_tts":
        out_path = settings.generated_dir / f"{output_id}.wav"
        try:
            synthesize_bulbul_fallback_audio(
                text=translated_text,
                target_language=payload.target_language,
                output_path=out_path,
                speaker=payload.bulbul_speaker,
            )
            audio_path_str = str(out_path)
            audio_provider = "bulbul:v4-flash"
            status = "completed"
        except (SarvamServiceError, ValueError) as exc:
            status = "text_only"
            error_message = f"Bulbul TTS synthesis failed ({exc}). Translated text was preserved."

    now = _now_iso()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO voice_bridge_outputs (
                id, memory_id, source_language, target_language, translated_text,
                translation_provider, audio_provider, voice_profile_id, generated_audio_path,
                is_ai_generated, consent_verified, status, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
            """,
            (
                output_id,
                memory_id,
                source_lang,
                payload.target_language,
                translated_text,
                translation_provider,
                audio_provider,
                payload.voice_profile_id,
                audio_path_str,
                1 if consent_verified else 0,
                status,
                error_message,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM voice_bridge_outputs WHERE id = ?", (output_id,)).fetchone()
    return _row_to_output(row)


@router.get("/outputs/{output_id}/audio")
def get_generated_bridge_audio(output_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_bridge_outputs WHERE id = ?", (output_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice bridge output not found.")
    audio_path = Path(row["generated_audio_path"] or "")
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Generated audio file is not available.")
    return FileResponse(
        path=str(audio_path),
        media_type="audio/wav",
        filename=f"smritiya-ai-generated-{output_id[:8]}.wav",
    )


@router.delete("/outputs/{output_id}")
def delete_voice_bridge_output(output_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM voice_bridge_outputs WHERE id = ?", (output_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Voice bridge output not found.")
        audio_path = row["generated_audio_path"]
        conn.execute("DELETE FROM voice_bridge_outputs WHERE id = ?", (output_id,))
    safe_unlink(audio_path)
    return {"deleted": True, "output_id": output_id}
