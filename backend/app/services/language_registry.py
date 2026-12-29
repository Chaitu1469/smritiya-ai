"""Centralized 23-language registry for Smritiya AI (22 Scheduled Indian languages + English).

Capability flags are grounded directly in the installed `sarvamai` SDK type definitions
and verified against live Sarvam API endpoints. Never assume a language is supported by
every model just because it appears in this registry.
"""

from __future__ import annotations

from typing import Any

# Official 11-language set supported natively by Bulbul, Mayura, Transliteration, and primary 105B
NATIVE_11_CODES = {
    "hi-IN", "bn-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN",
    "pa-IN", "ta-IN", "te-IN", "en-IN", "gu-IN",
}

# Official 12-language set supported by Sarvam Instant Voice Cloning (POST /voices/create, /voices/clone)
VOICE_CLONING_12_CODES = NATIVE_11_CODES | {"as-IN"}

# All 23 languages use Saaras v4, Dictate, Sarvam Translate, and Sarvam Vision Document AI
# Note: Saaras realtime/batch & Dictate use `or-IN` for Odia; Translate/IVC/Bulbul/DocDigitization use `od-IN`.
ALL_23_SPEC: list[dict[str, Any]] = [
    {
        "code": "hi-IN",
        "name": "Hindi",
        "native_name": "हिन्दी",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "hi-IN",
        "dictate_code": "hi-IN",
        "doc_code": "hi-IN",
        "translate_code": "hi-IN",
        "tts_code": "hi-IN",
        "cloning_code": "hi-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Primary Indic voice, cloning, translation, OCR, and live conversation language.",
    },
    {
        "code": "bn-IN",
        "name": "Bengali",
        "native_name": "বাংলা",
        "script": "Bengali",
        "dir": "ltr",
        "saaras_code": "bn-IN",
        "dictate_code": "bn-IN",
        "doc_code": "bn-IN",
        "translate_code": "bn-IN",
        "tts_code": "bn-IN",
        "cloning_code": "bn-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified sarvam-translate:v1, Bulbul v4 Flash, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "kn-IN",
        "name": "Kannada",
        "native_name": "ಕನ್ನಡ",
        "script": "Kannada",
        "dir": "ltr",
        "saaras_code": "kn-IN",
        "dictate_code": "kn-IN",
        "doc_code": "kn-IN",
        "translate_code": "kn-IN",
        "tts_code": "kn-IN",
        "cloning_code": "kn-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified Bulbul TTS, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "ml-IN",
        "name": "Malayalam",
        "native_name": "മലയാളം",
        "script": "Malayalam",
        "dir": "ltr",
        "saaras_code": "ml-IN",
        "dictate_code": "ml-IN",
        "doc_code": "ml-IN",
        "translate_code": "ml-IN",
        "tts_code": "ml-IN",
        "cloning_code": "ml-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified sarvam-translate:v1, Bulbul v3, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "mr-IN",
        "name": "Marathi",
        "native_name": "मराठी",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "mr-IN",
        "dictate_code": "mr-IN",
        "doc_code": "mr-IN",
        "translate_code": "mr-IN",
        "tts_code": "mr-IN",
        "cloning_code": "mr-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified sarvam-translate:v1, Bulbul v4 Flash, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "od-IN",
        "name": "Odia",
        "native_name": "ଓଡ଼ିଆ",
        "script": "Odia",
        "dir": "ltr",
        "saaras_code": "od-IN",
        "saaras_realtime_code": "or-IN",
        "dictate_code": "or-IN",
        "doc_code": "od-IN",
        "translate_code": "od-IN",
        "tts_code": "od-IN",
        "cloning_code": "od-IN",
        "tested_status": "verified_live",
        "limitations": "API uses `od-IN` for Saaras REST/TTS/IVC/Translate and `or-IN` for Saaras Realtime WS/Dictate (normalized automatically).",
        "notes": "Verified sarvam-translate:v1, Bulbul v3, and Saaras v4 REST round-trip (`od-IN`).",
    },
    {
        "code": "pa-IN",
        "name": "Punjabi",
        "native_name": "ਪੰਜਾਬੀ",
        "script": "Gurmukhi",
        "dir": "ltr",
        "saaras_code": "pa-IN",
        "dictate_code": "pa-IN",
        "doc_code": "pa-IN",
        "translate_code": "pa-IN",
        "tts_code": "pa-IN",
        "cloning_code": "pa-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified sarvam-translate:v1, Bulbul v4 Flash, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "ta-IN",
        "name": "Tamil",
        "native_name": "தமிழ்",
        "script": "Tamil",
        "dir": "ltr",
        "saaras_code": "ta-IN",
        "dictate_code": "ta-IN",
        "doc_code": "ta-IN",
        "translate_code": "ta-IN",
        "tts_code": "ta-IN",
        "cloning_code": "ta-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified Bulbul TTS, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "te-IN",
        "name": "Telugu",
        "native_name": "తెలుగు",
        "script": "Telugu",
        "dir": "ltr",
        "saaras_code": "te-IN",
        "dictate_code": "te-IN",
        "doc_code": "te-IN",
        "translate_code": "te-IN",
        "tts_code": "te-IN",
        "cloning_code": "te-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified live 16 kHz WebSocket STT -> 105B -> Cloned Voice WS pipeline.",
    },
    {
        "code": "en-IN",
        "name": "English",
        "native_name": "English",
        "script": "Latin",
        "dir": "ltr",
        "saaras_code": "en-IN",
        "dictate_code": "en-IN",
        "doc_code": "en-IN",
        "translate_code": "en-IN",
        "tts_code": "en-IN",
        "cloning_code": "en-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified live 16 kHz WebSocket STT -> 105B -> Cloned Voice WS pipeline and Bulbul audio check.",
    },
    {
        "code": "gu-IN",
        "name": "Gujarati",
        "native_name": "ગુજરાતી",
        "script": "Gujarati",
        "dir": "ltr",
        "saaras_code": "gu-IN",
        "dictate_code": "gu-IN",
        "doc_code": "gu-IN",
        "translate_code": "gu-IN",
        "tts_code": "gu-IN",
        "cloning_code": "gu-IN",
        "tested_status": "verified_live",
        "limitations": "",
        "notes": "Verified sarvam-translate:v1, Bulbul v4 Flash, Saaras v4 STT, and Sarvam 105B Conversations round-trip.",
    },
    {
        "code": "as-IN",
        "name": "Assamese",
        "native_name": "অসমীয়া",
        "script": "Bengali-Assamese",
        "dir": "ltr",
        "saaras_code": "as-IN",
        "dictate_code": "as-IN",
        "doc_code": "as-IN",
        "translate_code": "as-IN",
        "tts_code": None,
        "cloning_code": "as-IN",
        "tested_status": "partially_tested",
        "limitations": "Supported by Instant Voice Cloning, Saaras v4, Dictate, Translate, and Vision. Not in Bulbul SDK language literal or primary 105B 11-language set (uses translation-assisted LLM routing).",
        "notes": "Live verified with `sarvam-translate:v1`; cloning-capable without preset Bulbul voice.",
    },
    {
        "code": "ur-IN",
        "name": "Urdu",
        "native_name": "اردو",
        "script": "Perso-Arabic (Nastaliq)",
        "dir": "rtl",
        "saaras_code": "ur-IN",
        "dictate_code": "ur-IN",
        "doc_code": "ur-IN",
        "translate_code": "ur-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Right-to-left display enabled. Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "ne-IN",
        "name": "Nepali",
        "native_name": "नेपाली",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "ne-IN",
        "dictate_code": "ne-IN",
        "doc_code": "ne-IN",
        "translate_code": "ne-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "kok-IN",
        "name": "Konkani",
        "native_name": "कोंकणी",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "kok-IN",
        "dictate_code": "kok-IN",
        "doc_code": "kok-IN",
        "translate_code": "kok-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "ks-IN",
        "name": "Kashmiri",
        "native_name": "کٲشُر",
        "script": "Perso-Arabic (Kashmiri)",
        "dir": "rtl",
        "saaras_code": "ks-IN",
        "dictate_code": "ks-IN",
        "doc_code": "ks-IN",
        "translate_code": "ks-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Right-to-left display enabled. Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "sd-IN",
        "name": "Sindhi",
        "native_name": "سنڌي",
        "script": "Devanagari / Perso-Arabic",
        "dir": "rtl",
        "saaras_code": "sd-IN",
        "dictate_code": "sd-IN",
        "doc_code": "sd-IN",
        "translate_code": "sd-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet. Note: `sarvam-translate:v1` emits Devanagari Sindhi output.",
        "notes": "Live verified with `sarvam-translate:v1` (returned Devanagari script).",
    },
    {
        "code": "sa-IN",
        "name": "Sanskrit",
        "native_name": "संस्कृतम्",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "sa-IN",
        "dictate_code": "sa-IN",
        "doc_code": "sa-IN",
        "translate_code": "sa-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "sat-IN",
        "name": "Santali",
        "native_name": "ᱥᱟᱱᱛᱟᱲᱤ",
        "script": "Ol Chiki",
        "dir": "ltr",
        "saaras_code": "sat-IN",
        "dictate_code": "sat-IN",
        "doc_code": "sat-IN",
        "translate_code": "sat-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; requires Ol Chiki font rendering on client devices.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "mni-IN",
        "name": "Manipuri",
        "native_name": "মৈতৈলোন্",
        "script": "Meetei Mayek",
        "dir": "ltr",
        "saaras_code": "mni-IN",
        "dictate_code": "mni-IN",
        "doc_code": "mni-IN",
        "translate_code": "mni-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; `sarvam-translate:v1` emits Meetei Mayek script.",
        "notes": "Live verified with `sarvam-translate:v1` (Meetei Mayek output).",
    },
    {
        "code": "brx-IN",
        "name": "Bodo",
        "native_name": "बड़ो",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "brx-IN",
        "dictate_code": "brx-IN",
        "doc_code": "brx-IN",
        "translate_code": "brx-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "mai-IN",
        "name": "Maithili",
        "native_name": "मैथिली",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "mai-IN",
        "dictate_code": "mai-IN",
        "doc_code": "mai-IN",
        "translate_code": "mai-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
    {
        "code": "doi-IN",
        "name": "Dogri",
        "native_name": "डोगरी",
        "script": "Devanagari",
        "dir": "ltr",
        "saaras_code": "doi-IN",
        "dictate_code": "doi-IN",
        "doc_code": "doi-IN",
        "translate_code": "doi-IN",
        "tts_code": None,
        "cloning_code": None,
        "tested_status": "partially_tested",
        "limitations": "No Bulbul TTS or Instant Voice Cloning support yet; conversations use translation-assisted text replies.",
        "notes": "Live verified with `sarvam-translate:v1`.",
    },
]


def _enrich_entry(raw: dict[str, Any]) -> dict[str, Any]:
    code = raw["code"]
    in_11 = code in NATIVE_11_CODES
    in_12 = code in VOICE_CLONING_12_CODES
    if in_11:
        tier = "full"
    elif in_12:
        tier = "limited"
    else:
        tier = "translation_assisted"
    return {
        **raw,
        "input_models": ["saaras:v4", "dictate-v1-2026-11-05"],
        "translation_models": (
            ["sarvam-translate:v1", "mayura:v1"] if in_11 else ["sarvam-translate:v1"]
        ),
        "output_models": (
            (["voice-cloning-ivc"] if in_12 else [])
            + (["bulbul:v4-flash", "bulbul:v3"] if in_11 else [])
        ),
        "conversation_model": (
            "sarvam-105b-conversations" if in_11 else "sarvam-105b-conversations (translation-assisted)"
        ),
        "document_model": "sarvam-vision-v1",
        "supports_saaras_v4": True,
        "supports_dictate": True,
        "supports_sarvam_translate": True,
        "supports_sarvam_vision": True,
        "supports_mayura": in_11,
        "supports_sarvam_105b_native": in_11,
        "supports_sarvam_105b_conversations_native": in_11,
        "supports_bulbul_v4": in_11,
        "supports_bulbul_v3": in_11,
        "supports_voice_cloning": in_12,
        "supports_transliteration": in_11,
        "supports_codemix": in_11,
        "availability_tier": tier,
    }


LANGUAGE_REGISTRY: list[dict[str, Any]] = [_enrich_entry(e) for e in ALL_23_SPEC]
LANGUAGE_BY_CODE: dict[str, dict[str, Any]] = {e["code"]: e for e in LANGUAGE_REGISTRY}


def canonical_language_code(code: str) -> str:
    raw = (code or "").strip()
    if raw == "or-IN":
        return "od-IN"
    return raw


def get_language_entry(code: str) -> dict[str, Any] | None:
    canon = canonical_language_code(code)
    return LANGUAGE_BY_CODE.get(canon)


def list_languages() -> list[dict[str, Any]]:
    return [dict(entry) for entry in LANGUAGE_REGISTRY]


def normalize_for_service(code: str, service: str, *, allow_auto: bool = False) -> str:
    """Normalize a BCP-47 code for a specific Sarvam service (`saaras`, `dictate`, `translate`, `tts`, `voice_cloning`, `document`)."""
    raw = (code or "").strip()
    if not raw or raw in ("unknown", "auto"):
        if service == "dictate":
            return "auto"
        if service in ("saaras", "saaras_realtime"):
            return "auto" if allow_auto else "unknown"
        if service == "translate":
            return "auto"
        return "en-IN"

    canon = canonical_language_code(raw)
    entry = LANGUAGE_BY_CODE.get(canon)
    if not entry:
        return raw

    if service == "saaras":
        return entry["saaras_code"]
    if service == "saaras_realtime":
        return entry.get("saaras_realtime_code") or entry["saaras_code"]
    if service == "dictate":
        return entry["dictate_code"]
    if service == "document":
        return entry["doc_code"]
    if service == "translate":
        return entry["translate_code"]
    if service in ("tts", "bulbul"):
        return entry["tts_code"] or ""
    if service in ("voice_cloning", "ivc"):
        return entry["cloning_code"] or ""
    return entry["code"]


def is_supported_for(code: str, capability: str) -> bool:
    entry = get_language_entry(code)
    if not entry:
        return False
    cap_map = {
        "saaras": "supports_saaras_v4",
        "dictate": "supports_dictate",
        "translate": "supports_sarvam_translate",
        "sarvam_translate": "supports_sarvam_translate",
        "mayura": "supports_mayura",
        "vision": "supports_sarvam_vision",
        "sarvam_105b": "supports_sarvam_105b_native",
        "sarvam_105b_conversations": "supports_sarvam_105b_conversations_native",
        "bulbul": "supports_bulbul_v4",
        "bulbul_v4": "supports_bulbul_v4",
        "bulbul_v3": "supports_bulbul_v3",
        "voice_cloning": "supports_voice_cloning",
        "transliteration": "supports_transliteration",
        "codemix": "supports_codemix",
    }
    key = cap_map.get(capability, capability)
    return bool(entry.get(key, False))
