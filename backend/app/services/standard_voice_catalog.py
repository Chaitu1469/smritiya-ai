"""
Verified standard Sarvam Bulbul voice catalog and preference-based selector.

Every speaker ID in this module is copied verbatim from the installed `sarvamai` SDK
`text_to_speech.convert(speaker=...)` Literal definition. No voice IDs are invented,
and voice selection never infers preference from names, photos, relationships, or age.
"""

from typing import Any, Literal, Optional

from .language_registry import canonical_language_code, is_supported_for, normalize_for_service

VoicePreference = Literal["feminine", "masculine", "choose"]

NEUTRAL_VOICE_CONSENT_TEXT = (
    "I confirm that I have the necessary permission or authorization to create this "
    "private AI voice profile. I understand that generated speech is AI-generated and "
    "is not the person's original recording."
)

# Verified against installed `sarvamai` SDK text_to_speech.convert speaker Literal.
# `bulbul:v4-flash` speakers contain underscores (language-tuned); `bulbul:v3` base speakers do not.
STANDARD_VOICE_CATALOG: dict[str, list[dict[str, str]]] = {
    "en-IN": [
        {"voice_id": "aparna_en_companion", "label": "Aparna (Warm companion)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "sanchita_en_companion", "label": "Sanchita (Gentle companion)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "shubh_en_narration_gentle", "label": "Shubh (Gentle narrator)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "dev_en_conversational", "label": "Dev (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "hi-IN": [
        {"voice_id": "roopa_hi_conversational", "label": "Roopa (Conversational)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "suman_hi_companion", "label": "Suman (Warm companion)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "kavya_hi_conversational", "label": "Kavya (Natural)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "kabir_hi_conversational", "label": "Kabir (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "rahul_hi_conversational", "label": "Rahul (Friendly)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh_hi_stories_mixed", "label": "Shubh (Storyteller)", "presentation": "masculine", "model": "bulbul:v4-flash"},
    ],
    "te-IN": [
        {"voice_id": "kavitha_te_conversation", "label": "Kavitha (Conversational)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "pooja_te_conversation", "label": "Pooja (Friendly)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "kavitha_te_narration", "label": "Kavitha (Storyteller)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "tarun_te_narration", "label": "Tarun (Storyteller)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "ta-IN": [
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "priya", "label": "Priya (Classic warm)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "vijay_ta_narration", "label": "Vijay (Storyteller)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "gokul_ta_narration", "label": "Gokul (Narrator)", "presentation": "masculine", "model": "bulbul:v4-flash"},
    ],
    "kn-IN": [
        {"voice_id": "chaitra_kn_conversation", "label": "Chaitra (Conversational)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "suchitra_kn_narration", "label": "Suchitra (Storyteller)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "chetan_kn_conversation", "label": "Chetan (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "mr-IN": [
        {"voice_id": "ishita_mr_conversational", "label": "Ishita (Conversational)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "neha_mr_narration", "label": "Neha (Storyteller)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "rupali_mr_stories", "label": "Rupali (Stories)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "soham_mr_narration", "label": "Soham (Storyteller)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "nilesh_mr_conversation", "label": "Nilesh (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
    ],
    "bn-IN": [
        {"voice_id": "roopa_bn_conversational", "label": "Roopa (Conversational)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "arnab_bn_conversation", "label": "Arnab (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "gu-IN": [
        {"voice_id": "pooja_gu_conversational", "label": "Pooja (Conversational)", "presentation": "feminine", "model": "bulbul:v4-flash"},
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "bhavik_gu_conversation", "label": "Bhavik (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "pa-IN": [
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "priya", "label": "Priya (Classic warm)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "anand_pa_conversation", "label": "Anand (Conversational)", "presentation": "masculine", "model": "bulbul:v4-flash"},
        {"voice_id": "harpreet_pa_narration", "label": "Harpreet (Storyteller)", "presentation": "neutral", "model": "bulbul:v4-flash"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "ml-IN": [
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "priya", "label": "Priya (Classic warm)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
        {"voice_id": "aditya", "label": "Aditya (Classic calm)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
    "od-IN": [
        {"voice_id": "ritu", "label": "Ritu (Classic clear)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "priya", "label": "Priya (Classic warm)", "presentation": "feminine", "model": "bulbul:v3"},
        {"voice_id": "shubh", "label": "Shubh (Classic clear)", "presentation": "masculine", "model": "bulbul:v3"},
        {"voice_id": "aditya", "label": "Aditya (Classic calm)", "presentation": "masculine", "model": "bulbul:v3"},
    ],
}

ALL_VERIFIED_VOICE_IDS: dict[str, dict[str, str]] = {}
for _lang, _entries in STANDARD_VOICE_CATALOG.items():
    for _entry in _entries:
        ALL_VERIFIED_VOICE_IDS.setdefault(_entry["voice_id"], _entry)


def normalize_voice_preference(value: Optional[str]) -> str:
    clean = (value or "choose").strip().lower()
    if clean in ("feminine", "female", "f"):
        return "feminine"
    if clean in ("masculine", "male", "m"):
        return "masculine"
    return "choose"


def list_standard_voices(
    language_code: Optional[str] = None,
    voice_preference: Optional[str] = None,
) -> dict[str, Any]:
    pref = normalize_voice_preference(voice_preference) if voice_preference else None
    canon = canonical_language_code(language_code) if language_code else "en-IN"
    bulbul_lang = normalize_for_service(canon, "tts") if canon else ""
    native_supported = bool(bulbul_lang and bulbul_lang in STANDARD_VOICE_CATALOG)

    if native_supported:
        candidates = list(STANDARD_VOICE_CATALOG[bulbul_lang])
        note = ""
    else:
        candidates = list(STANDARD_VOICE_CATALOG["en-IN"])
        note = (
            f"Standard spoken voices are not yet supported directly in {language_code}. "
            "Showing English-compatible voices for written/translated fallback."
        )

    if pref in ("feminine", "masculine"):
        preferred = [c for c in candidates if c["presentation"] == pref]
        others = [c for c in candidates if c["presentation"] != pref]
        ordered = preferred + others
    else:
        ordered = candidates

    return {
        "language_code": canon or "en-IN",
        "tts_language_code": bulbul_lang if native_supported else "en-IN",
        "native_supported": native_supported,
        "note": note,
        "voices": [
            {
                **c,
                "language_code": bulbul_lang if native_supported else "en-IN",
                "matches_preference": (c["presentation"] == pref) if pref in ("feminine", "masculine") else True,
            }
            for c in ordered
        ],
    }


def select_standard_voice(
    language_code: str,
    voice_preference: str = "choose",
    explicit_voice_id: str = "",
) -> dict[str, Any]:
    """
    Resolve a real, SDK-verified Sarvam Bulbul voice ID for `(language_code, voice_preference)`.
    Never infers preference from name, photo, relationship, or age.
    """
    pref = normalize_voice_preference(voice_preference)
    canon = canonical_language_code(language_code or "en-IN")
    bulbul_lang = normalize_for_service(canon, "tts")
    native_supported = bool(bulbul_lang and is_supported_for(canon, "bulbul") and bulbul_lang in STANDARD_VOICE_CATALOG)

    if not native_supported:
        # Honest unavailability for non-Bulbul languages (text-only fallback)
        return {
            "supported": False,
            "voice_id": "",
            "model": "",
            "label": "",
            "presentation": "",
            "language_code": canon,
            "note": f"Standard spoken voice is not yet available in {canon}. Written conversation replies remain available.",
        }

    options = STANDARD_VOICE_CATALOG[bulbul_lang]
    chosen_explicit = (explicit_voice_id or "").strip().lower()
    if chosen_explicit:
        for opt in options:
            if opt["voice_id"] == chosen_explicit:
                return {"supported": True, **opt, "language_code": bulbul_lang, "note": ""}

    if pref in ("feminine", "masculine"):
        for opt in options:
            if opt["presentation"] == pref:
                return {"supported": True, **opt, "language_code": bulbul_lang, "note": ""}

    # Neutral default when user selected "Let me choose" and did not pick a specific speaker yet
    return {"supported": True, **options[0], "language_code": bulbul_lang, "note": ""}


def get_voice_model_for_speaker(speaker: str) -> str:
    clean = (speaker or "").strip().lower()
    if clean in ALL_VERIFIED_VOICE_IDS:
        return ALL_VERIFIED_VOICE_IDS[clean]["model"]
    return "bulbul:v4-flash" if "_" in clean else "bulbul:v3"
