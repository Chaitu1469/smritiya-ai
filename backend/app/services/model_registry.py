"""Centralized Sarvam AI & Token Factory model registry, live discovery, and routing engine."""

from __future__ import annotations

import threading
import time
from typing import Any, Optional

import httpx

from ..config import get_settings
from .language_registry import canonical_language_code, get_language_entry, is_supported_for

# Canonical model identifiers (single source of truth across backend)
MODEL_SAARAS_V4 = "saaras:v4"
MODEL_BULBUL_V4_FLASH = "bulbul:v4-flash"
MODEL_BULBUL_V3 = "bulbul:v3"
MODEL_IVC = "voice-cloning-ivc"
MODEL_SARVAM_105B = "sarvam-105b"
MODEL_SARVAM_105B_CONVERSATIONS = "sarvam-105b-conversations"
MODEL_SARVAM_PRISM = "sarvam-prism"
MODEL_CLEF = "clef"
MODEL_EMBEDDING_GEMMA_2 = "embeddinggemma-2"
MODEL_MAYURA_V1 = "mayura:v1"
MODEL_SARVAM_TRANSLATE_V1 = "sarvam-translate:v1"
MODEL_SARVAM_VISION_V1 = "sarvam-vision-v1"
MODEL_DICTATE_LATEST = "dictate-v1-2026-11-05"
MODEL_DICTATE_PREV = "dictate-v1-2026-11-04"

STATIC_MODEL_CATALOG: list[dict[str, Any]] = [
    # Speech models
    {
        "id": MODEL_SAARAS_V4,
        "display_name": "Saaras v4",
        "category": "speech_to_text",
        "provider": "sarvam",
        "context_length": None,
        "endpoints": ["/speech-to-text", "/speech-to-text-realtime/ws", "batch_job"],
        "language_count": 23,
        "role": "Primary STT, live WebSocket streaming, verbatim/codemix/translit modes.",
        "implemented": True,
        "default_status": "api_service",
    },
    {
        "id": MODEL_DICTATE_LATEST,
        "display_name": "Dictate (2026-11-05)",
        "category": "dictation",
        "provider": "sarvam",
        "context_length": None,
        "endpoints": ["/v2/dictate", "/v2/dictate/jobs", "/v2/dictate/ws"],
        "language_count": 23,
        "role": "Clean formatted dictation for long recordings and filler removal.",
        "implemented": True,
        "default_status": "api_service",
    },
    {
        "id": MODEL_DICTATE_PREV,
        "display_name": "Dictate (2026-11-04)",
        "category": "dictation",
        "provider": "sarvam",
        "context_length": None,
        "endpoints": ["/v2/dictate", "/v2/dictate/jobs"],
        "language_count": 23,
        "role": "Previous dated Dictate fallback snapshot.",
        "implemented": False,
        "default_status": "fallback_candidate",
    },
    {
        "id": MODEL_BULBUL_V4_FLASH,
        "display_name": "Bulbul v4 Flash",
        "category": "text_to_speech",
        "provider": "sarvam",
        "context_length": None,
        "endpoints": ["/text-to-speech", "/text-to-speech/ws"],
        "language_count": 11,
        "role": "Fast narrator TTS & browser audio check (explicit opt-in; never masks cloned voices).",
        "implemented": True,
        "default_status": "api_service",
    },
    {
        "id": MODEL_BULBUL_V3,
        "display_name": "Bulbul v3",
        "category": "text_to_speech",
        "provider": "sarvam",
        "context_length": None,
        "endpoints": ["/text-to-speech", "/text-to-speech/ws"],
        "language_count": 11,
        "role": "Stable TTS fallback for standard preset speaker IDs.",
        "implemented": True,
        "default_status": "fallback_candidate",
    },
    {
        "id": MODEL_IVC,
        "display_name": "Sarvam Instant Voice Cloning",
        "category": "voice_cloning",
        "provider": "sarvam_content_studio",
        "context_length": None,
        "endpoints": ["/voices/create", "/voices/clone", "/voices/clone/ws"],
        "language_count": 12,
        "role": "Consent-gated per-person reusable voice profiles (12 Indian languages incl. Assamese).",
        "implemented": True,
        "default_status": "beta_service",
    },
    # Translation & Document AI
    {
        "id": MODEL_SARVAM_TRANSLATE_V1,
        "display_name": "Sarvam Translate v1",
        "category": "translation",
        "provider": "sarvam",
        "context_length": 8192,
        "endpoints": ["/translate"],
        "language_count": 23,
        "role": "23-language formal document & conversation pivot translation.",
        "implemented": True,
        "default_status": "api_service",
    },
    {
        "id": MODEL_MAYURA_V1,
        "display_name": "Mayura v1",
        "category": "translation",
        "provider": "sarvam",
        "context_length": 1000,
        "endpoints": ["/translate", "/transliterate"],
        "language_count": 11,
        "role": "Colloquial, code-mixed translation and transliteration (<=1,000 chars).",
        "implemented": True,
        "default_status": "api_service",
    },
    {
        "id": MODEL_SARVAM_VISION_V1,
        "display_name": "Sarvam Vision v1",
        "category": "document_ai",
        "provider": "sarvam",
        "context_length": None,
        "endpoints": ["document_intelligence"],
        "language_count": 23,
        "role": "OCR & structured extraction for scanned family letters/records (review before saving).",
        "implemented": True,
        "default_status": "api_service",
    },
    # Conversational, Reasoning, Decisions, Embeddings
    {
        "id": MODEL_SARVAM_105B_CONVERSATIONS,
        "display_name": "Sarvam 105B Conversations",
        "category": "conversation",
        "provider": "sarvam",
        "context_length": 32000,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": 11,
        "role": "Primary low-latency real-time voice dialogue model.",
        "implemented": True,
        "default_status": "catalog_only",
    },
    {
        "id": MODEL_SARVAM_105B,
        "display_name": "Sarvam 105B",
        "category": "reasoning",
        "provider": "sarvam",
        "context_length": 128000,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": 11,
        "role": "Deep reasoning, story intelligence, call prompts, and long-context memory turns.",
        "implemented": True,
        "default_status": "catalog_only",
    },
    {
        "id": MODEL_SARVAM_PRISM,
        "display_name": "Sarvam Prism",
        "category": "decisions",
        "provider": "sarvam",
        "context_length": 32768,
        "endpoints": ["/v2/systemone"],
        "language_count": 11,
        "role": "Fast structured routing/scoring decisions (yes/no, choice, score).",
        "implemented": True,
        "default_status": "catalog_only",
    },
    {
        "id": MODEL_CLEF,
        "display_name": "Clef",
        "category": "decisions",
        "provider": "token_factory",
        "context_length": 65536,
        "endpoints": ["/v2/systemone"],
        "language_count": None,
        "role": "Alternative System-1 decision model (evaluated via discovery).",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": MODEL_EMBEDDING_GEMMA_2,
        "display_name": "EmbeddingGemma 2",
        "category": "embeddings",
        "provider": "token_factory",
        "context_length": 8192,
        "endpoints": ["/v2/embeddings"],
        "language_count": None,
        "role": "768-dim multilingual embeddings for companion-isolated semantic memory retrieval.",
        "implemented": True,
        "default_status": "catalog_only",
    },
    # Token Factory Open-Weight LLM Candidates
    {
        "id": "glm5.3-flash",
        "display_name": "GLM-5.3 Flash",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1048576,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Open-weight fast long-context candidate (unvalidated for Indic nuance).",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "glm5.3",
        "display_name": "GLM-5.3",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1048576,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Open-weight long-context candidate (unvalidated for Indic nuance).",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "gemma4",
        "display_name": "Gemma 4 31B",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 262144,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Multilingual open-weight candidate (evaluated, not default for live voice).",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "deepseekv4.1-flash-1214",
        "display_name": "DeepSeek V4.1 Flash 1214",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1048576,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Open-weight fast reasoning candidate.",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "deepseekv4.1-flash-1017",
        "display_name": "DeepSeek V4.1 Flash 1017",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1048576,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Open-weight flash snapshot candidate.",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "deepseekv4.1-flash-1017-interactive",
        "display_name": "DeepSeek V4.1 Flash 1017 Interactive",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1048576,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Open-weight interactive candidate.",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "deepseekv4-pro",
        "display_name": "DeepSeek V4 Pro",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1000000,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Beta open-weight deep reasoning candidate.",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "kimi-k3.1-pro",
        "display_name": "Kimi K3.1 Pro",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 1048576,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Beta open-weight long-context candidate.",
        "implemented": False,
        "default_status": "catalog_only",
    },
    {
        "id": "qwen38-27b",
        "display_name": "Qwen 3.8 27B",
        "category": "token_factory_llm",
        "provider": "token_factory",
        "context_length": 262144,
        "endpoints": ["/v2/chat/completions", "/v2/responses"],
        "language_count": None,
        "role": "Open-weight multilingual candidate.",
        "implemented": False,
        "default_status": "catalog_only",
    },
]

_CACHE_LOCK = threading.Lock()
_DISCOVERY_CACHE: tuple[float, dict[str, Any]] | None = None
_CACHE_TTL_SECONDS = 600.0


def discover_live_models(force_refresh: bool = False) -> dict[str, Any]:
    """Query `GET /v2/models` (cached 10m) and merge live availability onto the registry."""
    global _DISCOVERY_CACHE
    settings = get_settings()
    now = time.monotonic()
    with _CACHE_LOCK:
        if (
            not force_refresh
            and _DISCOVERY_CACHE is not None
            and (now - _DISCOVERY_CACHE[0]) < _CACHE_TTL_SECONDS
        ):
            return _DISCOVERY_CACHE[1]

    discovered_map: dict[str, dict[str, Any]] = {}
    discovery_ok = False
    discovery_error = ""

    if settings.has_api_key:
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(
                    f"{settings.sarvam_base_url}/v2/models",
                    headers={"api-subscription-key": settings.sarvam_api_key},
                )
            if resp.status_code == 200:
                payload = resp.json()
                data = payload.get("data") if isinstance(payload, dict) else []
                if isinstance(data, list):
                    for item in data:
                        if isinstance(item, dict) and item.get("id"):
                            discovered_map[str(item["id"])] = item
                    discovery_ok = True
            else:
                discovery_error = f"HTTP {resp.status_code} from /v2/models"
        except Exception as exc:
            discovery_error = str(exc)[:300]
    else:
        discovery_error = "SARVAM_API_KEY not configured on server."

    merged: list[dict[str, Any]] = []
    for entry in STATIC_MODEL_CATALOG:
        live = discovered_map.get(entry["id"])
        if live:
            merged.append(
                {
                    **entry,
                    "live_status": str(live.get("status") or "available"),
                    "available_on_account": True,
                    "context_length": live.get("context_length") or entry["context_length"],
                    "endpoints": live.get("supported_endpoints")
                    or live.get("endpoints")
                    or entry["endpoints"],
                    "pricing": live.get("pricing"),
                }
            )
        else:
            # Dedicated non-/v2/models services remain marked truthfully as api_service/beta_service
            live_status = entry["default_status"]
            if discovery_ok and entry["category"] in (
                "conversation", "reasoning", "decisions", "embeddings", "token_factory_llm"
            ):
                live_status = "unavailable_on_account"
            merged.append(
                {
                    **entry,
                    "live_status": live_status,
                    "available_on_account": None if not discovery_ok else (
                        entry["default_status"] in ("api_service", "beta_service", "fallback_candidate")
                    ),
                    "pricing": None,
                }
            )

    result = {
        "discovered_from_api": discovery_ok,
        "discovery_error": discovery_error,
        "discovered_v2_count": len(discovered_map),
        "models": merged,
        "routing_defaults": {
            "stt": settings.stt_model or MODEL_SAARAS_V4,
            "conversation": settings.conversation_model or MODEL_SARVAM_105B_CONVERSATIONS,
            "reasoning": settings.story_model or MODEL_SARVAM_105B,
            "translation_extended": MODEL_SARVAM_TRANSLATE_V1,
            "translation_colloquial": MODEL_MAYURA_V1,
            "tts_primary": MODEL_BULBUL_V4_FLASH,
            "tts_fallback": MODEL_BULBUL_V3,
            "voice_cloning": MODEL_IVC,
            "embeddings": MODEL_EMBEDDING_GEMMA_2,
            "decisions": MODEL_SARVAM_PRISM,
            "document_ai": MODEL_SARVAM_VISION_V1,
            "dictation": MODEL_DICTATE_LATEST,
        },
    }
    with _CACHE_LOCK:
        _DISCOVERY_CACHE = (now, result)
    return result


def route_conversation_pipeline(
    *,
    input_language: str,
    output_language: str,
    voice_mode: str = "cloned_voice",
    complexity: str = "balanced",
    requested_model: Optional[str] = None,
) -> dict[str, Any]:
    """
    Determine exact, truthful model routing for a conversation turn.
    Never claims 23-language native LLM or TTS support when the model covers 11 or 12.
    """
    settings = get_settings()
    in_code = canonical_language_code(input_language or "en-IN")
    out_code = canonical_language_code(output_language or in_code)
    in_entry = get_language_entry(in_code)
    out_entry = get_language_entry(out_code)

    in_llm_native = is_supported_for(in_code, "sarvam_105b_conversations")
    out_llm_native = is_supported_for(out_code, "sarvam_105b_conversations")
    needs_input_pivot = not in_llm_native
    needs_output_pivot = not out_llm_native
    translation_assisted = needs_input_pivot or needs_output_pivot

    # Choose LLM based on explicit override or task complexity (avoid unnecessary reasoning latency)
    allowed_llms = {MODEL_SARVAM_105B_CONVERSATIONS, MODEL_SARVAM_105B}
    if requested_model and requested_model in allowed_llms:
        llm_model = requested_model
    elif complexity == "detailed":
        llm_model = settings.story_model or MODEL_SARVAM_105B
    else:
        llm_model = settings.conversation_model or MODEL_SARVAM_105B_CONVERSATIONS

    # Check exact speech synthesis compatibility without ever substituting another person's voice
    if voice_mode == "cloned_voice":
        tts_supported = is_supported_for(out_code, "voice_cloning")
        tts_model = MODEL_IVC if tts_supported else None
        tts_limitation = (
            ""
            if tts_supported
            else f"Sarvam Instant Voice Cloning does not support {out_entry['name'] if out_entry else out_code} yet (12 supported languages only). Replies will stay text-only."
        )
    elif voice_mode == "bulbul_preset":
        tts_supported = is_supported_for(out_code, "bulbul_v4")
        tts_model = MODEL_BULBUL_V4_FLASH if tts_supported else None
        tts_limitation = (
            ""
            if tts_supported
            else f"Bulbul TTS does not support {out_entry['name'] if out_entry else out_code} yet (11 supported languages only). Replies will stay text-only."
        )
    else:
        tts_supported = False
        tts_model = None
        tts_limitation = "Text-only mode selected."

    llm_language = "en-IN" if needs_output_pivot else out_code
    notes: list[str] = []
    if needs_input_pivot:
        notes.append(
            f"Input ({in_code}) translated to en-IN via {MODEL_SARVAM_TRANSLATE_V1} before {llm_model}."
        )
    if needs_output_pivot:
        notes.append(
            f"Reply generated in en-IN via {llm_model} and translated to {out_code} via {MODEL_SARVAM_TRANSLATE_V1}."
        )
    elif in_code != out_code and not needs_input_pivot:
        notes.append(f"Cross-language turn: {in_code} input -> {out_code} native {llm_model} reply.")
    if tts_limitation:
        notes.append(tts_limitation)

    return {
        "stt_model": settings.stt_model or MODEL_SAARAS_V4,
        "input_language": in_code,
        "output_language": out_code,
        "output_dir": out_entry["dir"] if out_entry else "ltr",
        "llm_model": llm_model,
        "llm_language": llm_language,
        "pipeline_mode": "translation_assisted" if translation_assisted else "native",
        "translation_model": MODEL_SARVAM_TRANSLATE_V1 if translation_assisted else None,
        "needs_input_pivot": needs_input_pivot,
        "needs_output_pivot": needs_output_pivot,
        "tts_supported": tts_supported,
        "tts_model": tts_model,
        "tts_limitation": tts_limitation,
        "notes": notes,
    }
