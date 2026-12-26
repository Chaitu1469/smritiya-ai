from fastapi import APIRouter

from ..config import get_settings

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health_check() -> dict[str, object]:
    settings = get_settings()
    return {
        "status": "ok",
        "service": "smritiya-ai-backend",
        "sarvam_api_configured": settings.has_api_key,
    }


@router.get("/capabilities")
def get_capabilities() -> dict[str, object]:
    settings = get_settings()
    configured = settings.has_api_key
    key_note = (
        "API key configured on backend (run scripts/verify_sarvam_apis.py to confirm live responses)."
        if configured
        else "SARVAM_API_KEY is not configured in .env yet. Endpoints are integrated and awaiting API key verification."
    )
    return {
        "sarvam_api_configured": configured,
        "sarvam_base_url": settings.sarvam_base_url,
        "realtime_voice_enabled": settings.realtime_voice_enabled,
        "products": {
            "saaras": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": settings.stt_model or "saaras:v4",
                "detail": f"Saaras REST (<30s), Batch Job (>30s), and Realtime WebSocket (/speech-to-text-realtime/ws). {key_note}",
            },
            "sarvam_105b": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": settings.conversation_model or "sarvam-105b-conversations",
                "detail": f"Sarvam 105B Conversations (live calls) & Sarvam 105B (story intelligence/translation). {key_note}",
            },
            "content_studio_ivc": {
                "status": (
                    "disabled_by_config"
                    if not (settings.content_studio_enabled and settings.voice_cloning_enabled)
                    else ("configured_unverified" if configured else "awaiting_api_key")
                ),
                "enabled": settings.content_studio_enabled and settings.voice_cloning_enabled,
                "detail": f"Sarvam Instant Voice Cloning (POST /voices/create, /voices/clone, wss://api.sarvam.ai/voices/clone/ws). Consent-gated beta. {key_note}",
            },
            "bulbul_fallback": {
                "status": "configured_unverified" if configured else "awaiting_api_key",
                "model": "bulbul:v4-flash",
                "detail": "Separately labeled AI narrator preset option (never substituted silently for cloned voices).",
            },
            "mayura_translate": {
                "status": "evaluated_fallback",
                "model": "mayura:v1",
                "detail": "Evaluated colloquial text translation alternative (11 languages, 1,000 char cap).",
            },
        },
    }
