import base64
import json
import math
import struct
import wave
from pathlib import Path
from typing import Any, Optional

from ..config import get_settings
from .language_registry import (
    VOICE_CLONING_12_CODES,
    get_language_entry,
    is_supported_for,
    normalize_for_service,
)
from .sarvam_client import format_sarvam_api_error, get_sarvam_client

SUPPORTED_CLONING_LANGUAGES = VOICE_CLONING_12_CODES


def _require_cloning_language(language_code: str) -> str:
    chosen = normalize_for_service(language_code, "voice_cloning")
    if not chosen or not is_supported_for(chosen, "voice_cloning"):
        entry = get_language_entry(language_code)
        label = entry["name"] if entry else language_code
        raise ValueError(
            f"Sarvam Instant Voice Cloning does not currently support {label} ({language_code}). "
            f"Supported cloning languages (12): {', '.join(sorted(VOICE_CLONING_12_CODES))}."
        )
    return chosen


def validate_voice_sample_quality(audio_path: Path) -> dict[str, Any]:
    """
    Validate duration and signal clarity heuristics locally before uploading to Sarvam.
    For uncompressed PCM WAV files, inspects duration, sample rate, silence ratio, and RMS level.
    """
    size_bytes = audio_path.stat().st_size if audio_path.exists() else 0
    if size_bytes == 0:
        raise ValueError("Voice reference sample file is empty.")

    notes: list[str] = []
    duration_seconds: Optional[float] = None
    sample_rate: Optional[int] = None
    rms_normalized: Optional[float] = None

    if audio_path.suffix.lower() == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                channels = wf.getnchannels()
                sampwidth = wf.getsampwidth()
                sample_rate = wf.getframerate()
                frames_count = wf.getnframes()
                if sample_rate > 0:
                    duration_seconds = round(frames_count / float(sample_rate), 2)

                if duration_seconds is not None and duration_seconds < 5.0:
                    raise ValueError(
                        f"Reference voice clip is {duration_seconds:.1f}s. Sarvam Instant Voice Cloning requires at least 5 seconds (10–15 seconds recommended)."
                    )
                if duration_seconds is not None and duration_seconds < 10.0:
                    notes.append("Short sample (<10s): 10–15s yields stronger voice similarity.")
                elif duration_seconds is not None and duration_seconds > 25.0:
                    notes.append("Sample exceeds 25s; a clean 10–15s single-speaker clip works best.")

                if sample_rate < 16000:
                    notes.append(f"Sample rate is {sample_rate} Hz; 16 kHz+ gives cleaner voice cloning.")

                if sampwidth == 2 and frames_count > 0:
                    raw = wf.readframes(min(frames_count, sample_rate * 20))
                    count = len(raw) // 2
                    if count > 0:
                        samples = struct.unpack(f"<{count}h", raw[: count * 2])
                        stride = max(1, count // 16000)
                        sampled = samples[::stride]
                        mean_sq = sum(s * s for s in sampled) / len(sampled)
                        rms = math.sqrt(mean_sq) / 32768.0
                        rms_normalized = round(rms, 4)
                        if rms < 0.008:
                            notes.append("Audio level appears very quiet; ensure clear speech without silence.")
        except ValueError:
            raise
        except Exception:
            notes.append("Non-PCM WAV container; uploaded directly for Sarvam validation.")

    return {
        "duration_seconds": duration_seconds,
        "sample_rate": sample_rate,
        "rms_level": rms_normalized,
        "quality_note": " ".join(notes) if notes else "Clear audio sample validated.",
    }


def create_sarvam_voice_profile(
    audio_path: Path,
    profile_name: str,
    language_code: str,
    style: str = "conversational",
) -> dict[str, Any]:
    settings = get_settings()
    if not settings.content_studio_enabled or not settings.voice_cloning_enabled:
        raise RuntimeError("Content Studio Instant Voice Cloning is disabled in server configuration.")

    chosen_lang = _require_cloning_language(language_code)
    try:
        client = get_sarvam_client()
        with open(audio_path, "rb") as fh:
            resp = client.voice_cloning.create_voice(
                file=fh,
                name=(profile_name or "Family Companion")[:64],
                language=chosen_lang,
                style=style,
                remove_background_noise=True,
            )
        meta = {
            "voice_id": resp.data.voice_id,
            "name": getattr(resp.data, "name", profile_name),
            "language": chosen_lang,
            "status": resp.data.status,
            "created_at": getattr(resp.data, "created_at", ""),
        }
        return {
            "sarvam_voice_id": resp.data.voice_id,
            "status": resp.data.status,
            "reference_text": resp.data.reference_text or "",
            "provider_metadata_json": json.dumps(meta),
        }
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam Instant Voice Cloning (POST /voices/create)") from exc


def get_sarvam_voice_details(sarvam_voice_id: str) -> dict[str, Any]:
    if not sarvam_voice_id:
        raise ValueError("Missing Sarvam voice_id.")
    try:
        client = get_sarvam_client()
        resp = client.voice_cloning.get_voice(sarvam_voice_id)
        data = getattr(resp, "data", resp)
        return {
            "voice_id": sarvam_voice_id,
            "status": getattr(data, "status", "active"),
            "name": getattr(data, "name", ""),
            "language": getattr(data, "language", ""),
        }
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam Voice Retrieval (GET /voices/{id})") from exc


def generate_cloned_test_phrase(
    sarvam_voice_id: str,
    text: str,
    language_code: str,
    output_path: Path,
) -> Path:
    settings = get_settings()
    if not settings.content_studio_enabled or not settings.voice_cloning_enabled:
        raise RuntimeError("Content Studio voice cloning is disabled in server configuration.")
    if not sarvam_voice_id:
        raise ValueError("Voice profile does not have an active Sarvam voice_id yet.")

    chosen_lang = _require_cloning_language(language_code)
    clean_text = (text or "").strip()[:950]
    if not clean_text:
        raise ValueError("Test phrase text cannot be empty.")

    try:
        client = get_sarvam_client()
        resp = client.voice_cloning.convert(
            voice_id=sarvam_voice_id,
            text=clean_text,
            language_code=chosen_lang,
            output_audio_codec="wav",
            enable_text_normalization=True,
        )
        audio_b64 = getattr(resp, "audio_b64", None) or getattr(resp, "audio", None)
        if not audio_b64:
            raise ValueError("Sarvam voice cloning returned no audio bytes.")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(base64.b64decode(audio_b64))
        return output_path
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam Cloned Test Phrase (POST /voices/clone)") from exc


def delete_sarvam_voice_profile(sarvam_voice_id: str) -> None:
    if not sarvam_voice_id:
        return
    settings = get_settings()
    if not settings.has_api_key:
        return
    try:
        client = get_sarvam_client()
        client.voice_cloning.delete_voice(sarvam_voice_id)
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam Voice Deletion (DELETE /voices/delete/{id})") from exc
