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
from .sarvam_client import SarvamServiceError, format_sarvam_api_error, get_sarvam_client
from .standard_voice_catalog import select_standard_voice

SUPPORTED_CLONING_LANGUAGES = VOICE_CLONING_12_CODES
MIN_VOCAL_SECONDS_FOR_CLONING = 4.0

# Magic byte prefixes for sanity-checking non-WAV containers against corrupted uploads
_CONTAINER_MAGIC = {
    ".mp3": (b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2", b"\xff\xe3"),
    ".flac": (b"fLaC",),
    ".ogg": (b"OggS",),
    ".opus": (b"OggS",),
    ".webm": (b"\x1aE\xdf\xa3",),
    ".m4a": (b"ftyp",),
    ".mp4": (b"ftyp",),
    ".aac": (b"\xff\xf1", b"\xff\xf9", b"ADIF", b"ftyp"),
    ".amr": (b"#!AMR",),
}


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


def _decode_pcm_frames(raw: bytes, sampwidth: int, channels: int) -> list[float]:
    """Decode mono-averaged PCM samples normalized to [-1.0, 1.0] using stdlib only."""
    if not raw or channels <= 0:
        return []
    frame_size = sampwidth * channels
    frame_count = len(raw) // frame_size
    if frame_count <= 0:
        return []

    out: list[float] = []
    if sampwidth == 2:
        total_ints = frame_count * channels
        vals = struct.unpack(f"<{total_ints}h", raw[: total_ints * 2])
        if channels == 1:
            out = [v / 32768.0 for v in vals]
        else:
            out = [
                sum(vals[i * channels : (i + 1) * channels]) / (channels * 32768.0)
                for i in range(frame_count)
            ]
    elif sampwidth == 1:
        total = frame_count * channels
        vals = raw[:total]
        if channels == 1:
            out = [(b - 128) / 128.0 for b in vals]
        else:
            out = [
                sum((vals[i * channels + c] - 128) for c in range(channels)) / (channels * 128.0)
                for i in range(frame_count)
            ]
    elif sampwidth == 3:
        for i in range(frame_count):
            acc = 0.0
            for c in range(channels):
                off = (i * channels + c) * 3
                val = int.from_bytes(raw[off : off + 3], byteorder="little", signed=True)
                acc += val / 8388608.0
            out.append(acc / channels)
    elif sampwidth == 4:
        total_ints = frame_count * channels
        vals = struct.unpack(f"<{total_ints}i", raw[: total_ints * 4])
        if channels == 1:
            out = [v / 2147483648.0 for v in vals]
        else:
            out = [
                sum(vals[i * channels : (i + 1) * channels]) / (channels * 2147483648.0)
                for i in range(frame_count)
            ]
    return out


def analyze_voice_sample(audio_path: Path) -> dict[str, Any]:
    """
    Thoroughly inspect a voice sample without modifying audio or adding silence.
    Distinguishes file duration from actual detected vocal/speech duration via 20ms frame VAD.

    Returns condition in:
      - 'empty'
      - 'corrupted'
      - 'silent'
      - 'short_speech'
      - 'sufficient'
      - 'needs_provider_check' (valid compressed container; Sarvam checks vocal duration)
    """
    if not audio_path.exists():
        return {
            "condition": "empty",
            "speech_detected": False,
            "duration_seconds": 0.0,
            "vocal_duration_seconds": 0.0,
            "silence_ratio": 1.0,
            "sample_rate": None,
            "channels": None,
            "rms_level": 0.0,
            "clipping_ratio": 0.0,
            "quality_note": "No voice recording was found.",
        }

    size_bytes = audio_path.stat().st_size
    if size_bytes == 0:
        return {
            "condition": "empty",
            "speech_detected": False,
            "duration_seconds": 0.0,
            "vocal_duration_seconds": 0.0,
            "silence_ratio": 1.0,
            "sample_rate": None,
            "channels": None,
            "rms_level": 0.0,
            "clipping_ratio": 0.0,
            "quality_note": "Uploaded audio file is empty.",
        }

    ext = audio_path.suffix.lower()
    if ext == ".wav":
        try:
            with wave.open(str(audio_path), "rb") as wf:
                channels = wf.getnchannels()
                sampwidth = wf.getsampwidth()
                sample_rate = wf.getframerate()
                frames_count = wf.getnframes()

                if channels <= 0 or sample_rate <= 0 or frames_count <= 0 or sampwidth not in (1, 2, 3, 4):
                    return {
                        "condition": "corrupted",
                        "speech_detected": False,
                        "duration_seconds": 0.0,
                        "vocal_duration_seconds": 0.0,
                        "silence_ratio": 1.0,
                        "sample_rate": sample_rate or None,
                        "channels": channels or None,
                        "rms_level": 0.0,
                        "clipping_ratio": 0.0,
                        "quality_note": "Audio header is invalid or contains zero frames.",
                    }

                duration_seconds = round(frames_count / float(sample_rate), 2)
                max_frames = min(frames_count, sample_rate * 60)
                raw = wf.readframes(max_frames)
                samples = _decode_pcm_frames(raw, sampwidth, channels)
                if not samples:
                    return {
                        "condition": "corrupted",
                        "speech_detected": False,
                        "duration_seconds": duration_seconds,
                        "vocal_duration_seconds": 0.0,
                        "silence_ratio": 1.0,
                        "sample_rate": sample_rate,
                        "channels": channels,
                        "rms_level": 0.0,
                        "clipping_ratio": 0.0,
                        "quality_note": "Audio frames could not be decoded.",
                    }

                frame_len = max(1, int(sample_rate * 0.02))  # 20ms frame
                frame_rms: list[float] = []
                clipped = 0
                sum_sq_all = 0.0
                for start in range(0, len(samples), frame_len):
                    seg = samples[start : start + frame_len]
                    if not seg:
                        continue
                    sq = 0.0
                    for s in seg:
                        sq += s * s
                        if abs(s) >= 0.99:
                            clipped += 1
                    sum_sq_all += sq
                    frame_rms.append(math.sqrt(sq / len(seg)))

                overall_rms = round(math.sqrt(sum_sq_all / len(samples)), 4)
                clipping_ratio = round(clipped / len(samples), 4)
                peak_rms = max(frame_rms) if frame_rms else 0.0

                if not frame_rms or peak_rms < 0.002 or overall_rms < 0.0005:
                    return {
                        "condition": "silent",
                        "speech_detected": False,
                        "duration_seconds": duration_seconds,
                        "vocal_duration_seconds": 0.0,
                        "silence_ratio": 1.0,
                        "sample_rate": sample_rate,
                        "channels": channels,
                        "rms_level": overall_rms,
                        "clipping_ratio": clipping_ratio,
                        "quality_note": "We couldn't detect meaningful speech in this recording (silent or very quiet audio).",
                    }

                # Estimate ambient noise floor only when real quiet gaps exist;
                # for continuous clean speech (little silence), never let the speaker's own voice set the threshold.
                sorted_rms = sorted(frame_rms)
                noise_floor = sorted_rms[max(0, int(len(sorted_rms) * 0.1))]
                if noise_floor < peak_rms * 0.35:
                    speech_thresh = max(0.003, min(0.035, noise_floor * 2.2))
                else:
                    speech_thresh = max(0.003, peak_rms * 0.2)
                active_flags = [r >= speech_thresh for r in frame_rms]

                # Smooth brief 40ms consonant gaps inside spoken phrases (not adding silence to audio!)
                smoothed = list(active_flags)
                for i in range(1, len(smoothed) - 1):
                    if not smoothed[i] and active_flags[i - 1] and active_flags[i + 1]:
                        smoothed[i] = True

                active_frames = sum(1 for flag in smoothed if flag)
                vocal_seconds = round(active_frames * 0.02, 2)
                silence_ratio = round(1.0 - (active_frames / len(frame_rms)), 3)

                notes: list[str] = []
                if sample_rate < 16000:
                    notes.append(f"Sample rate is {sample_rate} Hz (16 kHz+ recommended).")
                if clipping_ratio > 0.02:
                    notes.append("Minor microphone clipping detected.")

                if vocal_seconds < 0.2:
                    return {
                        "condition": "silent",
                        "speech_detected": False,
                        "duration_seconds": duration_seconds,
                        "vocal_duration_seconds": vocal_seconds,
                        "silence_ratio": silence_ratio,
                        "sample_rate": sample_rate,
                        "channels": channels,
                        "rms_level": overall_rms,
                        "clipping_ratio": clipping_ratio,
                        "quality_note": "We couldn't detect clear speech in this recording.",
                    }

                if vocal_seconds < MIN_VOCAL_SECONDS_FOR_CLONING:
                    notes.insert(
                        0,
                        f"File duration is {duration_seconds:.1f}s, with about {vocal_seconds:.1f}s of detected speech (Sarvam cloning requires at least 4s of speech).",
                    )
                    return {
                        "condition": "short_speech",
                        "speech_detected": True,
                        "duration_seconds": duration_seconds,
                        "vocal_duration_seconds": vocal_seconds,
                        "silence_ratio": silence_ratio,
                        "sample_rate": sample_rate,
                        "channels": channels,
                        "rms_level": overall_rms,
                        "clipping_ratio": clipping_ratio,
                        "quality_note": " ".join(notes),
                    }

                if not notes:
                    notes.append(
                        f"Detected ~{vocal_seconds:.1f}s of clear speech in a {duration_seconds:.1f}s clip."
                    )
                return {
                    "condition": "sufficient",
                    "speech_detected": True,
                    "duration_seconds": duration_seconds,
                    "vocal_duration_seconds": vocal_seconds,
                    "silence_ratio": silence_ratio,
                    "sample_rate": sample_rate,
                    "channels": channels,
                    "rms_level": overall_rms,
                    "clipping_ratio": clipping_ratio,
                    "quality_note": " ".join(notes),
                }
        except (wave.Error, EOFError, struct.error, OSError):
            return {
                "condition": "corrupted",
                "speech_detected": False,
                "duration_seconds": 0.0,
                "vocal_duration_seconds": 0.0,
                "silence_ratio": 1.0,
                "sample_rate": None,
                "channels": None,
                "rms_level": 0.0,
                "clipping_ratio": 0.0,
                "quality_note": "This WAV file could not be read or appears corrupted.",
            }

    # Sanity-check compressed containers using header magic bytes before calling Sarvam
    try:
        header = audio_path.read_bytes()[:16]
    except OSError:
        return {
            "condition": "corrupted",
            "speech_detected": False,
            "duration_seconds": None,
            "vocal_duration_seconds": None,
            "silence_ratio": None,
            "sample_rate": None,
            "channels": None,
            "rms_level": None,
            "clipping_ratio": None,
            "quality_note": "Unable to read the uploaded audio file.",
        }

    magics = _CONTAINER_MAGIC.get(ext)
    if magics:
        if ext in (".m4a", ".mp4"):
            header_ok = b"ftyp" in header or size_bytes >= 64
        else:
            header_ok = any(header.startswith(m) for m in magics)
        if not header_ok:
            return {
                "condition": "corrupted",
                "speech_detected": False,
                "duration_seconds": None,
                "vocal_duration_seconds": None,
                "silence_ratio": None,
                "sample_rate": None,
                "channels": None,
                "rms_level": None,
                "clipping_ratio": None,
                "quality_note": f"This {ext.upper().lstrip('.')} file appears damaged or unsupported.",
            }

    return {
        "condition": "needs_provider_check",
        "speech_detected": True,
        "duration_seconds": None,
        "vocal_duration_seconds": None,
        "silence_ratio": None,
        "sample_rate": None,
        "channels": None,
        "rms_level": None,
        "clipping_ratio": None,
        "quality_note": "Compressed audio accepted; Sarvam will verify speech duration.",
    }


def validate_voice_sample_quality(audio_path: Path) -> dict[str, Any]:
    """
    Backwards-compatible wrapper around `analyze_voice_sample` that never hard-rejects
    short/silent recordings so callers can preserve them and fall back cleanly.
    """
    return analyze_voice_sample(audio_path)


def _extract_sarvam_detail(exc: Exception) -> str:
    """Pull concise, safe validation reason from Sarvam SDK exceptions without leaking secrets."""
    body = getattr(exc, "body", None)
    if isinstance(body, dict):
        parts: list[str] = []
        reasons = body.get("failure_reasons")
        if isinstance(reasons, list) and reasons:
            parts.append("; ".join(str(x) for x in reasons[:3]))
        checks = body.get("failed_checks")
        if isinstance(checks, list) and checks:
            parts.append("checks: " + ", ".join(str(x) for x in checks[:4]))
        detail = body.get("detail") or body.get("message")
        if detail and not parts:
            parts.append(str(detail))
        if parts:
            return " | ".join(parts)[:240]
    raw = str(exc or "").strip()
    return raw[:220] if raw else ""


def classify_voice_error(exc: Exception) -> tuple[str, str]:
    """Parse real Sarvam API/validation errors into structured category + friendly explanation."""
    raw = str(exc or "").lower()
    detail = _extract_sarvam_detail(exc)
    if "vocal_duration" in raw or "speech duration" in raw or "too short" in raw or "at least 4 seconds" in raw or "at least 5 seconds" in raw:
        return (
            "vocal_duration",
            "Your voice sample is saved, but Sarvam needs at least 5 seconds (10–15s recommended) of clear speech for voice cloning. We've selected a standard voice for now.",
        )
    if "401" in raw or "unauthorized" in raw or "invalid api" in raw or "authentication" in raw:
        return (
            "auth",
            "Voice cloning could not authenticate right now. We've selected a standard voice instead.",
        )
    if "tier_limit" in raw:
        return (
            "rate_limit",
            "Your Sarvam account has reached its cloned voice limit. Delete an unused cloned voice or continue with a standard voice.",
        )
    if "403" in raw or "permission" in raw or "forbidden" in raw:
        return (
            "permission",
            "Voice cloning is not enabled for this account right now. We've selected a standard voice instead.",
        )
    if "429" in raw or "rate limit" in raw or "quota" in raw:
        return (
            "rate_limit",
            "Voice cloning is temporarily busy. Your sample is saved and we've selected a standard voice instead.",
        )
    if "does not currently support" in raw or "unsupported language" in raw:
        return (
            "unsupported_language",
            "Voice cloning isn't supported for this language yet. We've selected a standard voice instead.",
        )
    if "format" in raw or "codec" in raw or "corrupt" in raw or "decode" in raw:
        return (
            "format",
            "This audio format couldn't be processed for cloning. You can continue with a standard voice.",
        )
    if "volume" in raw or "silent" in raw or "noise" in raw or "validation_failed" in raw:
        suffix = f" ({detail})" if detail and "sk_" not in detail.lower() else ""
        return (
            "quality",
            f"Your recording is saved, but Sarvam asked for a clearer sample to clone this voice{suffix}. Standard voice is ready meanwhile.",
        )
    suffix = f" ({detail})" if detail and "sk_" not in detail.lower() and len(detail) < 160 else ""
    return (
        "service_error",
        f"Your recording is saved, but the voice profile could not be created right now{suffix}. We've selected a standard voice instead.",
    )


def resolve_voice_route(
    companion: dict[str, Any],
    voice_profile: Optional[dict[str, Any]],
    target_language: str,
) -> dict[str, Any]:
    """
    Centralized backend voice routing: returns internal mode CLONED | STANDARD | UNAVAILABLE.
    Never returns an empty cloned_voice_id and never pretends a standard voice is cloned.
    """
    pref = companion.get("voice_preference") or "choose"
    requested_mode = companion.get("voice_mode") or "bulbul_preset"
    explicit_std = companion.get("standard_voice_id") or companion.get("bulbul_speaker") or ""

    has_active_clone = bool(
        voice_profile
        and voice_profile.get("consent_granted")
        and voice_profile.get("consent_rights_confirmed")
        and voice_profile.get("status") == "active"
        and (voice_profile.get("sarvam_voice_id") or "").strip()
    )

    if requested_mode == "cloned_voice" and has_active_clone and is_supported_for(target_language, "voice_cloning"):
        return {
            "mode": "CLONED",
            "provider": "content-studio-ivc",
            "cloned_voice_id": str(voice_profile["sarvam_voice_id"]).strip(),  # type: ignore[index]
            "standard_voice": select_standard_voice(target_language, pref, explicit_std),
            "language_code": normalize_for_service(target_language, "voice_cloning"),
            "is_cloned": True,
            "note": "",
        }

    std = select_standard_voice(target_language, pref, explicit_std)
    if std["supported"] and std["voice_id"]:
        return {
            "mode": "STANDARD",
            "provider": std["model"],
            "cloned_voice_id": "",
            "standard_voice": std,
            "language_code": std["language_code"],
            "is_cloned": False,
            "note": "" if requested_mode != "cloned_voice" else "Using a standard voice because the saved clone isn't active for this language.",
        }

    return {
        "mode": "UNAVAILABLE",
        "provider": "text_only",
        "cloned_voice_id": "",
        "standard_voice": std,
        "language_code": target_language,
        "is_cloned": False,
        "note": std.get("note") or f"Spoken audio is not yet available in {target_language}.",
    }


_AUDIO_MIME_BY_EXT = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
    ".webm": "audio/webm",
    ".flac": "audio/flac",
    ".aac": "audio/aac",
    ".amr": "audio/amr",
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
    mime_type = _AUDIO_MIME_BY_EXT.get(audio_path.suffix.lower(), "audio/wav")

    def _submit(denoise: bool):
        client = get_sarvam_client()
        with open(audio_path, "rb") as fh:
            return client.voice_cloning.create_voice(
                file=(audio_path.name, fh, mime_type),
                name=(profile_name or "Family Companion")[:64],
                language=chosen_lang,
                style=style,
                remove_background_noise=denoise,
            )

    try:
        try:
            resp = _submit(True)
        except Exception as first_exc:
            low = str(first_exc or "").lower()
            # If ML background-noise extraction strips a quiet or soft voice, retry once preserving original audio
            if ("422" in low or "validation_failed" in low) and "vocal_duration" not in low and "at least 5" not in low and "invalid_request" not in low:
                resp = _submit(False)
            else:
                raise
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
        detail = _extract_sarvam_detail(exc)
        err = format_sarvam_api_error(exc, "Sarvam Instant Voice Cloning (POST /voices/create)")
        if detail and detail.lower() not in str(err).lower() and "sk_" not in detail.lower():
            raise SarvamServiceError(f"{err} [{detail}]", getattr(err, "status_code", 502)) from exc
        raise err from exc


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
