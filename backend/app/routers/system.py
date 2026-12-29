import io
import json
import time
import uuid
import wave
from datetime import datetime, timezone
import httpx
from fastapi import APIRouter, Header, HTTPException, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from ..config import get_settings
from ..database import get_db, record_audit_event
from ..services.language_registry import list_languages
from ..services.model_registry import (
    MODEL_BULBUL_V4_FLASH,
    MODEL_MAYURA_V1,
    MODEL_SAARAS_V4,
    MODEL_SARVAM_105B_CONVERSATIONS,
    MODEL_SARVAM_TRANSLATE_V1,
    MODEL_SARVAM_VISION_V1,
    MODEL_DICTATE_LATEST,
    MODEL_EMBEDDING_GEMMA_2,
    MODEL_SARVAM_PRISM,
)
from ..services.sarvam_client import format_sarvam_api_error, get_sarvam_client
from ..services.storage_service import compute_storage_usage

router = APIRouter(prefix="/api", tags=["system"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _masked_key_label(api_key: str) -> str:
    if not api_key:
        return "Not configured"
    if len(api_key) <= 4:
        return "Configured (****)"
    return f"Configured (••••{api_key[-4:]})"


class SettingsUpdateIn(BaseModel):
    retain_conversation_audio: bool | None = None
    retain_conversation_transcripts: bool | None = None
    default_response_length: str | None = None
    default_language: str | None = None
    auto_vad_enabled: bool | None = None
    simplified_mode: bool | None = None
    larger_text: bool | None = None
    notifications_enabled: bool | None = None
    playback_speed: str | None = None


def _classify_sarvam_auth_probe(settings) -> tuple[str, str]:
    """Perform a single safe non-retried GET /v2/models auth probe and classify 8 exact states."""
    if not settings.has_api_key:
        if settings.misnamed_sarvam_env_vars:
            return (
                "key_not_configured",
                f"Canonical SARVAM_API_KEY is missing (found non-canonical env var name: {', '.join(settings.misnamed_sarvam_env_vars)}). Rename it to SARVAM_API_KEY and redeploy.",
            )
        return (
            "key_not_configured",
            "SARVAM_API_KEY is not configured on the backend service.",
        )

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(
                f"{settings.sarvam_base_url}/v2/models",
                headers={"api-subscription-key": settings.sarvam_api_key},
            )
    except httpx.TimeoutException:
        return ("service_unavailable", "Sarvam API timed out while checking connectivity.")
    except Exception:
        return ("service_unavailable", "Unable to reach Sarvam API from backend.")

    if resp.status_code == 200:
        return ("verified_ok", "Sarvam authentication succeeded via a live request.")
    if resp.status_code == 401:
        return ("auth_rejected", "Sarvam rejected the API key (HTTP 401). Check or rotate SARVAM_API_KEY.")
    if resp.status_code == 403:
        return ("permission_denied", "API key authenticated but lacks permission for this endpoint/model (HTTP 403).")
    if resp.status_code == 429:
        return ("rate_limited", "Sarvam rate limit reached (HTTP 429). Retry shortly.")
    if 400 <= resp.status_code < 500:
        return ("invalid_request", f"Sarvam returned HTTP {resp.status_code} during health check.")
    return ("service_unavailable", f"Sarvam returned HTTP {resp.status_code}.")


@router.get("/health")
def health_check(verify: bool = False) -> dict[str, object]:
    settings = get_settings()
    db_ok = False
    db_note = ""
    if settings.database_mode == "unconfigured_ephemeral":
        db_ok = False
        db_note = (
            "Persistent PostgreSQL database (DATABASE_URL) is not configured on Vercel. "
            "Connect Neon Postgres or Supabase Postgres and redeploy."
        )
    else:
        try:
            with get_db() as conn:
                conn.execute("SELECT 1").fetchone()
            db_ok = True
            db_note = (
                "Connected to persistent PostgreSQL database."
                if settings.is_postgres
                else "Connected to local SQLite database."
            )
        except Exception:
            db_ok = False
            db_note = "Unable to connect to the configured database."

    storage_ok = False
    storage_note = ""
    if settings.object_storage_mode == "vercel_blob":
        storage_ok = bool(settings.blob_read_write_token)
        storage_note = "Vercel Blob private object storage configured."
    elif settings.object_storage_mode == "supabase_storage":
        storage_ok = bool(settings.supabase_url and settings.supabase_service_role_key)
        storage_note = "Supabase Storage private bucket configured."
    elif settings.object_storage_mode == "ephemeral_tmp":
        storage_ok = False
        storage_note = (
            "Persistent object storage is not configured on Vercel. "
            "Connect Vercel Blob (BLOB_READ_WRITE_TOKEN) or Supabase Storage for durable photos and voice samples."
        )
    else:
        try:
            settings.storage_dir.mkdir(parents=True, exist_ok=True)
            storage_ok = settings.storage_dir.exists() and settings.storage_dir.is_dir()
            storage_note = "Local disk storage available."
        except Exception:
            storage_ok = False
            storage_note = "Local storage directory unavailable."

    if verify:
        auth_state, sarvam_note = _classify_sarvam_auth_probe(settings)
    elif not settings.has_api_key:
        if settings.misnamed_sarvam_env_vars:
            auth_state = "key_not_configured"
            sarvam_note = (
                f"Canonical SARVAM_API_KEY is missing (detected {', '.join(settings.misnamed_sarvam_env_vars)}). "
                "Rename to SARVAM_API_KEY on the backend service and redeploy."
            )
        else:
            auth_state = "key_not_configured"
            sarvam_note = "SARVAM_API_KEY is not configured on the backend service."
    else:
        auth_state = "key_configured_unverified"
        sarvam_note = "SARVAM_API_KEY is present on the backend (use ?verify=true to test live authentication)."

    return {
        "status": "ok" if db_ok else "degraded",
        "service": "smritiya-ai-backend",
        "version": settings.app_version,
        "environment": settings.deployment_env,
        "database_available": db_ok,
        "database_mode": settings.database_mode,
        "database_persistent": settings.has_persistent_db,
        "database_note": db_note,
        "storage_available": storage_ok,
        "object_storage_mode": settings.object_storage_mode,
        "storage_ephemeral": not settings.has_persistent_object_storage,
        "storage_note": storage_note,
        "websocket_supported": not settings.is_ephemeral_serverless,
        "transport_mode": "http_turns" if settings.is_ephemeral_serverless else "websocket_realtime",
        "sarvam_api_configured": settings.has_api_key,
        "sarvam_auth_state": auth_state,
        "sarvam_note": sarvam_note,
    }


@router.get("/admin/diagnostics")
def get_protected_diagnostics(x_admin_token: str | None = Header(default=None)) -> dict[str, object]:
    """Protected developer diagnostics (disabled in production unless ADMIN_DIAGNOSTICS_TOKEN matches)."""
    settings = get_settings()
    is_local = settings.deployment_env == "local"
    if not is_local:
        if not settings.admin_diagnostics_token or x_admin_token != settings.admin_diagnostics_token:
            raise HTTPException(status_code=403, detail="Developer diagnostics are restricted in production.")
    auth_state, note = _classify_sarvam_auth_probe(settings)
    with get_db() as conn:
        usage = [
            dict(r)
            for r in conn.execute("SELECT * FROM api_usage_records ORDER BY created_at DESC LIMIT 25").fetchall()
        ]
    return {
        "environment": settings.deployment_env,
        "version": settings.app_version,
        "storage_ephemeral": settings.is_ephemeral_serverless,
        "storage": compute_storage_usage(settings),
        "sarvam_auth_state": auth_state,
        "sarvam_note": note,
        "misnamed_env_vars": settings.misnamed_sarvam_env_vars,
        "models": {
            "stt": settings.stt_model,
            "conversation": settings.conversation_model,
            "story": settings.story_model,
        },
        "recent_usage": usage,
    }


@router.get("/capabilities")
def get_capabilities() -> dict[str, object]:
    settings = get_settings()
    configured = settings.has_api_key
    key_note = (
        "API key configured on backend (run live probe in Settings to verify real connectivity)."
        if configured
        else "SARVAM_API_KEY is not configured in backend/.env yet. Endpoints are integrated and awaiting API key verification."
    )
    langs = list_languages()
    return {
        "sarvam_api_configured": configured,
        "sarvam_base_url": settings.sarvam_base_url,
        "realtime_voice_enabled": settings.realtime_voice_enabled,
        "language_summary": {
            "total": len(langs),
            "full_support": sum(1 for l in langs if l["availability_tier"] == "full"),
            "voice_cloning": sum(1 for l in langs if l["supports_voice_cloning"]),
            "rtl_codes": [l["code"] for l in langs if l["dir"] == "rtl"],
        },
        "products": {
            "saaras": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": settings.stt_model or MODEL_SAARAS_V4,
                "detail": f"Saaras v4 REST (<30s), Batch Job (>30s), and Realtime WebSocket (/speech-to-text-realtime/ws). 23 languages. {key_note}",
            },
            "sarvam_105b": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": settings.conversation_model or MODEL_SARVAM_105B_CONVERSATIONS,
                "detail": f"Sarvam 105B Conversations (live calls, 32K) & Sarvam 105B (story intelligence/reasoning, 128K). 11 native languages; translation-assisted for 12 more. {key_note}",
            },
            "content_studio_ivc": {
                "status": (
                    "disabled_by_config"
                    if not (settings.content_studio_enabled and settings.voice_cloning_enabled)
                    else ("configured_unverified" if configured else "awaiting_api_key")
                ),
                "enabled": settings.content_studio_enabled and settings.voice_cloning_enabled,
                "detail": f"Sarvam Instant Voice Cloning (POST /voices/create, /voices/clone, wss://api.sarvam.ai/voices/clone/ws). 12 languages incl. Assamese. Consent-gated beta. {key_note}",
            },
            "bulbul_fallback": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_BULBUL_V4_FLASH,
                "detail": "Separately labeled AI narrator preset option (11 languages; never substituted silently for cloned voices).",
            },
            "sarvam_translate": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_SARVAM_TRANSLATE_V1,
                "detail": "23-language formal translation (with English pivot for Indic-to-Indic).",
            },
            "mayura_translate": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_MAYURA_V1,
                "detail": "11-language colloquial & code-mixed translation and transliteration (<=1,000 chars).",
            },
            "sarvam_vision": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_SARVAM_VISION_V1,
                "detail": "23-language scanned family document OCR (human review required before saving).",
            },
            "dictate": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_DICTATE_LATEST,
                "detail": "23-language polished dictation for clean story notes.",
            },
            "embeddinggemma": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_EMBEDDING_GEMMA_2,
                "detail": "768-dim multilingual embeddings (/v2/embeddings) for companion-isolated semantic retrieval.",
            },
            "sarvam_prism": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": MODEL_SARVAM_PRISM,
                "detail": "Structured System-1 decision routing (/v2/systemone).",
            },
        },
    }


@router.get("/system/workspace-summary")
def get_workspace_summary(include_storage: bool = True) -> dict[str, object]:
    settings = get_settings()
    storage = (
        compute_storage_usage(settings)
        if include_storage
        else {"total_bytes": 0, "total_files": 0, "by_category": {}}
    )
    with get_db() as conn:
        pending_contribs = conn.execute(
            "SELECT c.id, c.companion_id, co.name AS companion_name, c.contributor_name, c.title, c.contribution_type, c.created_at "
            "FROM memory_contributions c LEFT JOIN companions co ON co.id = c.companion_id "
            "WHERE c.status = 'pending' ORDER BY c.created_at DESC LIMIT 8"
        ).fetchall()
        recent_contribs = conn.execute(
            "SELECT c.id, c.companion_id, co.name AS companion_name, c.contributor_name, c.title, c.status, c.created_at "
            "FROM memory_contributions c LEFT JOIN companions co ON co.id = c.companion_id "
            "ORDER BY c.created_at DESC LIMIT 5"
        ).fetchall()
        pending_voices = conn.execute(
            "SELECT id, family_member_name, status, error_message, created_at FROM voice_profiles WHERE status IN ('pending_registration', 'failed') ORDER BY created_at DESC LIMIT 8"
        ).fetchall()
        latest_health = conn.execute(
            "SELECT s1.* FROM service_health_checks s1 "
            "INNER JOIN (SELECT service_key, MAX(checked_at) AS max_t FROM service_health_checks GROUP BY service_key) s2 "
            "ON s1.service_key = s2.service_key AND s1.checked_at = s2.max_t"
        ).fetchall()
        counts = {
            "companions": conn.execute("SELECT COUNT(*) FROM companions").fetchone()[0],
            "memories": conn.execute("SELECT COUNT(*) FROM memories").fetchone()[0],
            "companion_facts": conn.execute("SELECT COUNT(*) FROM companion_facts").fetchone()[0],
            "family_events": conn.execute("SELECT COUNT(*) FROM family_events").fetchone()[0],
            "pending_contributions": conn.execute("SELECT COUNT(*) FROM memory_contributions WHERE status = 'pending'").fetchone()[0],
            "pending_voice_profiles": conn.execute("SELECT COUNT(*) FROM voice_profiles WHERE status != 'active'").fetchone()[0],
            "legacy_messages": conn.execute("SELECT COUNT(*) FROM legacy_messages").fetchone()[0],
            "journals": conn.execute("SELECT COUNT(*) FROM user_journals").fetchone()[0],
        }
    return {
        "counts": counts,
        "storage": storage,
        "pending_contributions": [dict(r) for r in pending_contribs],
        "recent_contributions": [dict(r) for r in recent_contribs],
        "pending_voice_profiles": [dict(r) for r in pending_voices],
        "service_health": [dict(r) for r in latest_health],
    }


@router.get("/settings")
def get_app_settings() -> dict[str, object]:
    settings = get_settings()
    with get_db() as conn:
        prefs = {
            r["key"]: r["value"]
            for r in conn.execute("SELECT key, value FROM app_settings").fetchall()
        }
        health = [
            dict(r)
            for r in conn.execute(
                "SELECT s1.* FROM service_health_checks s1 "
                "INNER JOIN (SELECT service_key, MAX(checked_at) AS max_t FROM service_health_checks GROUP BY service_key) s2 "
                "ON s1.service_key = s2.service_key AND s1.checked_at = s2.max_t "
                "ORDER BY s1.service_key ASC"
            ).fetchall()
        ]
        usage = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM api_usage_records ORDER BY created_at DESC LIMIT 25"
            ).fetchall()
        ]
    return {
        "sarvam_api_configured": settings.has_api_key,
        "masked_api_key": _masked_key_label(settings.sarvam_api_key),
        "sarvam_base_url": settings.sarvam_base_url,
        "models": {
            "stt": settings.stt_model,
            "conversation": settings.conversation_model,
            "story": settings.story_model,
        },
        "storage": compute_storage_usage(settings),
        "preferences": {
            "retain_conversation_audio": prefs.get("retain_conversation_audio", "true") == "true",
            "retain_conversation_transcripts": prefs.get("retain_conversation_transcripts", "true") == "true",
            "default_response_length": prefs.get("default_response_length", "balanced"),
            "default_language": prefs.get("default_language", "te-IN"),
            "auto_vad_enabled": prefs.get("auto_vad_enabled", "true") == "true",
            "simplified_mode": prefs.get("simplified_mode", "false") == "true",
            "larger_text": prefs.get("larger_text", "false") == "true",
            "notifications_enabled": prefs.get("notifications_enabled", "true") == "true",
            "playback_speed": prefs.get("playback_speed", "1.0"),
        },
        "service_health": health,
        "recent_usage": usage,
    }


@router.patch("/settings")
def update_app_settings(payload: SettingsUpdateIn) -> dict[str, object]:
    now = _now_iso()
    updates = payload.model_dump(exclude_unset=True)
    with get_db() as conn:
        for k, v in updates.items():
            val_str = ("true" if v else "false") if isinstance(v, bool) else str(v)
            conn.execute(
                "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                (k, val_str, now),
            )
        if updates:
            record_audit_event(
                conn,
                "settings_updated",
                "app_settings",
                "owner",
                detail=f"Updated settings: {', '.join(sorted(updates.keys()))}",
            )
    return get_app_settings()


@router.post("/settings/verify-sarvam")
def verify_sarvam_live_connectivity() -> dict[str, object]:
    """
    Execute genuine connectivity probes against Sarvam services.
    Never marks a service healthy simply because SARVAM_API_KEY is present.
    """
    settings = get_settings()
    now = _now_iso()
    results: list[dict[str, object]] = []

    if not settings.has_api_key:
        for key, detail in [
            ("sarvam_105b", "Not probed: SARVAM_API_KEY is unset in backend/.env."),
            ("saaras", "Not probed: SARVAM_API_KEY is unset in backend/.env."),
            ("content_studio_ivc", "Not probed: SARVAM_API_KEY is unset in backend/.env."),
            ("bulbul_tts", "Not probed: SARVAM_API_KEY is unset in backend/.env."),
        ]:
            rec = {
                "id": str(uuid.uuid4()),
                "service_key": key,
                "status": "not_configured",
                "latency_ms": None,
                "detail": detail,
                "checked_at": now,
            }
            results.append(rec)
        with get_db() as conn:
            for rec in results:
                conn.execute(
                    "INSERT INTO service_health_checks (id, service_key, status, latency_ms, detail, checked_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (rec["id"], rec["service_key"], rec["status"], rec["latency_ms"], rec["detail"], rec["checked_at"]),
                )
            record_audit_event(conn, "health_probe_unconfigured", "service_health", "sarvam", detail="Probe skipped cleanly: SARVAM_API_KEY unset")
        return {"probed": False, "reason": "SARVAM_API_KEY is missing in backend/.env.", "checks": results}

    client = get_sarvam_client()

    # 1. Sarvam 105B Probe
    t0 = time.perf_counter()
    try:
        res = client.chat.completions_v2(
            model=settings.conversation_model or "sarvam-105b-conversations",
            max_tokens=12,
            messages=[{"role": "user", "content": "Reply with OK"}],
        )
        lat = round((time.perf_counter() - t0) * 1000, 1)
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "sarvam_105b",
            "status": "healthy",
            "latency_ms": lat,
            "detail": f"Verified response in {lat} ms ({settings.conversation_model or 'sarvam-105b-conversations'}).",
            "checked_at": _now_iso(),
        })
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        err = format_sarvam_api_error(exc, "Sarvam 105B")
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "sarvam_105b",
            "status": "error",
            "latency_ms": lat,
            "detail": str(err),
            "checked_at": _now_iso(),
        })

    # 2. Content Studio IVC Library List Probe (non-billable read check)
    t0 = time.perf_counter()
    try:
        client.voice_cloning.list_voices(limit=5)
        lat = round((time.perf_counter() - t0) * 1000, 1)
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "content_studio_ivc",
            "status": "healthy",
            "latency_ms": lat,
            "detail": f"Voice library API reachable in {lat} ms.",
            "checked_at": _now_iso(),
        })
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        err = format_sarvam_api_error(exc, "Content Studio IVC")
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "content_studio_ivc",
            "status": "error",
            "latency_ms": lat,
            "detail": str(err),
            "checked_at": _now_iso(),
        })

    # 3. Bulbul TTS Probe + Saaras STT Probe
    t0 = time.perf_counter()
    probe_wav = b""
    try:
        import base64

        tts_res = client.text_to_speech.convert(
            text="Namaste",
            language_code="en-IN",
            model="bulbul:v4-flash",
            speaker="shubh_en_narration_gentle",
            output_audio_codec="wav",
        )
        probe_wav = base64.b64decode(tts_res.audios[0])
        lat = round((time.perf_counter() - t0) * 1000, 1)
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "bulbul_tts",
            "status": "healthy",
            "latency_ms": lat,
            "detail": f"Generated {len(probe_wav)}B probe WAV in {lat} ms.",
            "checked_at": _now_iso(),
        })
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        err = format_sarvam_api_error(exc, "Bulbul TTS")
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "bulbul_tts",
            "status": "error",
            "latency_ms": lat,
            "detail": str(err),
            "checked_at": _now_iso(),
        })

    t0 = time.perf_counter()
    try:
        if not probe_wav:
            buf = io.BytesIO()
            with wave.open(buf, "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(16000)
                wf.writeframes(b"\x00\x00" * 16000)
            probe_wav = buf.getvalue()
        stt_res = client.speech_to_text.transcribe(
            file=("probe.wav", io.BytesIO(probe_wav), "audio/wav"),
            model=settings.stt_model or "saaras:v4",
            mode="transcribe",
            language_code="en-IN",
        )
        lat = round((time.perf_counter() - t0) * 1000, 1)
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "saaras",
            "status": "healthy",
            "latency_ms": lat,
            "detail": f"Saaras probe ok in {lat} ms (transcript={stt_res.transcript!r}).",
            "checked_at": _now_iso(),
        })
    except Exception as exc:
        lat = round((time.perf_counter() - t0) * 1000, 1)
        err = format_sarvam_api_error(exc, "Saaras STT")
        results.append({
            "id": str(uuid.uuid4()),
            "service_key": "saaras",
            "status": "error",
            "latency_ms": lat,
            "detail": str(err),
            "checked_at": _now_iso(),
        })

    with get_db() as conn:
        for rec in results:
            conn.execute(
                "INSERT INTO service_health_checks (id, service_key, status, latency_ms, detail, checked_at) VALUES (?, ?, ?, ?, ?, ?)",
                (rec["id"], rec["service_key"], rec["status"], rec["latency_ms"], rec["detail"], rec["checked_at"]),
            )
        record_audit_event(conn, "health_probe_executed", "service_health", "sarvam", detail="Executed real Sarvam connectivity probes")

    return {"probed": True, "checks": results}


@router.get("/privacy/audit")
def get_privacy_audit_log() -> list[dict[str, object]]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 100"
        ).fetchall()
    return [dict(r) for r in rows]


@router.get("/privacy/export")
def export_user_archive() -> JSONResponse:
    """Export all user-owned family records cleanly without secrets or raw internal disk paths."""
    with get_db() as conn:
        export_payload = {
            "exported_at": _now_iso(),
            "product": "Smritiya AI — Living Family Archive",
            "companions": [
                {k: r[k] for k in r.keys() if k != "photo_path"}
                for r in conn.execute("SELECT * FROM companions ORDER BY created_at DESC").fetchall()
            ],
            "companion_facts": [
                {k: r[k] for k in r.keys() if k != "media_path"}
                for r in conn.execute("SELECT * FROM companion_facts ORDER BY created_at DESC").fetchall()
            ],
            "audio_memories": [
                {k: r[k] for k in r.keys() if k != "original_audio_path"}
                for r in conn.execute("SELECT * FROM memories ORDER BY created_at DESC").fetchall()
            ],
            "voice_profiles": [
                {k: r[k] for k in r.keys() if k not in ("reference_audio_path", "test_phrase_audio_path")}
                for r in conn.execute("SELECT * FROM voice_profiles ORDER BY created_at DESC").fetchall()
            ],
            "family_events": [dict(r) for r in conn.execute("SELECT * FROM family_events ORDER BY created_at DESC").fetchall()],
            "memory_contributions": [
                {k: r[k] for k in r.keys() if k != "media_path"}
                for r in conn.execute("SELECT * FROM memory_contributions ORDER BY created_at DESC").fetchall()
            ],
            "memory_assets": [
                {k: r[k] for k in r.keys() if k != "file_path"}
                for r in conn.execute("SELECT * FROM memory_assets ORDER BY created_at DESC").fetchall()
            ],
            "family_relationships": [dict(r) for r in conn.execute("SELECT * FROM family_relationships ORDER BY created_at DESC").fetchall()],
            "conversations": [dict(r) for r in conn.execute("SELECT * FROM conversations ORDER BY started_at DESC").fetchall()],
            "conversation_turns": [
                {k: r[k] for k in r.keys() if k != "audio_path"}
                for r in conn.execute("SELECT * FROM conversation_turns ORDER BY created_at DESC").fetchall()
            ],
            "legacy_messages": [
                {k: r[k] for k in r.keys() if k != "audio_path"}
                for r in conn.execute("SELECT * FROM legacy_messages ORDER BY created_at DESC").fetchall()
            ],
            "user_journals": [
                {k: r[k] for k in r.keys() if k != "audio_path"}
                for r in conn.execute("SELECT * FROM user_journals ORDER BY created_at DESC").fetchall()
            ],
            "audit_events": [dict(r) for r in conn.execute("SELECT * FROM audit_events ORDER BY created_at DESC").fetchall()],
        }
        record_audit_event(conn, "archive_exported", "privacy", "owner", detail="Exported complete user archive JSON")

    return JSONResponse(
        content=json.loads(json.dumps(export_payload)),
        headers={"Content-Disposition": 'attachment; filename="smritiya-archive-export.json"'},
    )


@router.post("/system/test-audio")
def generate_system_speaker_test_wav() -> Response:
    """Return a genuine Sarvam Bulbul WAV clip so the user can test browser speaker playback in Settings."""
    import base64

    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is missing in backend/.env.")

    try:
        client = get_sarvam_client()
        resp = client.text_to_speech.convert(
            text="Smritiya AI browser audio check is working cleanly.",
            language_code="en-IN",
            model="bulbul:v4-flash",
            speaker="shubh_en_narration_gentle",
            output_audio_codec="wav",
            enable_preprocessing=True,
        )
        wav_bytes = base64.b64decode(resp.audios[0])
        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={"Cache-Control": "no-store", "X-Audio-Provider": "bulbul:v4-flash"},
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(format_sarvam_api_error(exc, "Sarvam Audio Output Test")))
