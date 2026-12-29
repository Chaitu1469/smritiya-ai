import base64
import io
import re
import wave
from pathlib import Path
from typing import Optional

from ..config import get_settings
from .language_registry import is_supported_for, normalize_for_service
from .model_registry import (
    MODEL_BULBUL_V3,
    MODEL_BULBUL_V4_FLASH,
    MODEL_MAYURA_V1,
    MODEL_SARVAM_105B,
    MODEL_SARVAM_TRANSLATE_V1,
)
from .sarvam_advanced_services import translate_text_with_sarvam
from .sarvam_client import format_sarvam_api_error, get_sarvam_client
from .voice_cloning_service import (
    create_sarvam_voice_profile,
    delete_sarvam_voice_profile,
)

DEFAULT_BULBUL_SPEAKER_BY_LANG = {
    "en-IN": "shubh_en_narration_gentle",
    "hi-IN": "roopa_hi_narration",
    "te-IN": "kavitha_te_narration",
    "ta-IN": "vijay_ta_narration",
    "kn-IN": "chaitra_kn_narration",
    "mr-IN": "neha_mr_narration",
    "bn-IN": "roopa_bn_conversational",
    "gu-IN": "pooja_gu_conversational",
    "pa-IN": "harpreet_pa_narration",
    "ml-IN": "shubh",
    "od-IN": "shubh",
    "as-IN": "shubh",
}


def chunk_text_for_speech(text: str, max_chars: int) -> list[str]:
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    sentences = re.split(r"(?<=[.!?।॥])\s+", cleaned)
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        if len(sentence) > max_chars:
            if current:
                chunks.append(current.strip())
                current = ""
            words = sentence.split(" ")
            part = ""
            for w in words:
                candidate = f"{part} {w}".strip()
                if len(candidate) <= max_chars:
                    part = candidate
                else:
                    if part:
                        chunks.append(part)
                    part = w[:max_chars]
            if part:
                chunks.append(part)
            continue

        candidate = f"{current} {sentence}".strip()
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current.strip())
            current = sentence
    if current:
        chunks.append(current.strip())
    return chunks


def merge_wav_chunks(wav_bytes_list: list[bytes], output_path: Path) -> Path:
    if not wav_bytes_list:
        raise ValueError("No audio chunks returned by synthesis service.")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if len(wav_bytes_list) == 1:
        output_path.write_bytes(wav_bytes_list[0])
        return output_path

    params = None
    frames_parts: list[bytes] = []
    for raw in wav_bytes_list:
        with wave.open(io.BytesIO(raw), "rb") as wf:
            if params is None:
                params = wf.getparams()
            frames_parts.append(wf.readframes(wf.getnframes()))

    with wave.open(str(output_path), "wb") as out_wf:
        out_wf.setparams(params)
        for part in frames_parts:
            out_wf.writeframes(part)
    return output_path


def create_cloned_voice_in_sarvam(
    audio_path: Path,
    profile_name: str,
    language_code: str,
) -> dict[str, str]:
    res = create_sarvam_voice_profile(audio_path, profile_name, language_code)
    return {
        "sarvam_voice_id": res["sarvam_voice_id"],
        "status": res["status"],
        "reference_text": res["reference_text"],
    }


def delete_cloned_voice_in_sarvam(sarvam_voice_id: str) -> None:
    delete_sarvam_voice_profile(sarvam_voice_id)


def translate_story_for_family(
    text: str,
    source_language: str,
    target_language: str,
    mode: str = "auto",
) -> tuple[str, str]:
    cleaned = (text or "").strip()
    if not cleaned:
        raise ValueError("Source story text is empty; transcribe or edit the memory first.")
    if source_language == target_language:
        return cleaned, "original-language"

    # Prefer dedicated Sarvam translation models before 105B fallback
    if mode in ("mayura", "colloquial") and is_supported_for(target_language, "mayura") and len(cleaned) <= 950:
        tr = translate_text_with_sarvam(cleaned, source_language, target_language, model=MODEL_MAYURA_V1, mode="modern-colloquial")
        return tr["translated_text"], tr["model_used"]

    if mode in ("auto", "sarvam_translate", "formal") and is_supported_for(target_language, "translate"):
        try:
            tr = translate_text_with_sarvam(cleaned, source_language, target_language, model=MODEL_SARVAM_TRANSLATE_V1, mode="formal")
            return tr["translated_text"], tr["model_used"]
        except Exception:
            if not is_supported_for(target_language, "sarvam_105b"):
                raise

    prompt = f"""Translate the following family story faithfully from {source_language or 'its spoken language'} into {target_language}.
Preserve every fact, person, place, and emotional tone naturally as spoken by a family member.
Do NOT invent or omit any detail. Output ONLY the translated text in the natural script of {target_language}.

Story:
{cleaned}"""
    try:
        client = get_sarvam_client()
        resp = client.chat.completions_v2(
            model=MODEL_SARVAM_105B,
            reasoning_effort="none",
            temperature=0.3,
            max_tokens=2000,
            messages=[
                {
                    "role": "system",
                    "content": "You are a warm, accurate Indian-language family translator. Output only the translated text.",
                },
                {"role": "user", "content": prompt},
            ],
        )
        translated = (resp.choices[0].message.content or "").strip()
        if not translated:
            raise ValueError("Sarvam 105B returned an empty translation.")
        return translated, MODEL_SARVAM_105B
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam 105B Multilingual Translation") from exc


def synthesize_cloned_voice_audio(
    text: str,
    target_language: str,
    sarvam_voice_id: str,
    output_path: Path,
) -> Path:
    settings = get_settings()
    if not settings.content_studio_enabled or not settings.voice_cloning_enabled:
        raise RuntimeError("Content Studio voice cloning is disabled in server configuration.")

    chunks = chunk_text_for_speech(text, max_chars=900)
    if not chunks:
        raise ValueError("No text available to synthesize.")

    wav_parts: list[bytes] = []
    try:
        client = get_sarvam_client()
        for chunk in chunks:
            resp = client.voice_cloning.convert(
                voice_id=sarvam_voice_id,
                text=chunk,
                language_code=target_language,
                output_audio_codec="wav",
                enable_text_normalization=True,
            )
            audio_b64 = resp.audio_b64 or resp.audio
            wav_parts.append(base64.b64decode(audio_b64))
        return merge_wav_chunks(wav_parts, output_path)
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Content Studio Instant Voice Cloning") from exc


def synthesize_bulbul_fallback_audio(
    text: str,
    target_language: str,
    output_path: Path,
    speaker: Optional[str] = None,
) -> Path:
    chunks = chunk_text_for_speech(text, max_chars=2200)
    if not chunks:
        raise ValueError("No text available to synthesize.")

    chosen_lang = normalize_for_service(target_language, "tts")
    if not chosen_lang or not is_supported_for(target_language, "bulbul"):
        raise ValueError(
            f"Bulbul TTS does not currently support {target_language} (11 supported languages only)."
        )
    chosen_speaker = (speaker or DEFAULT_BULBUL_SPEAKER_BY_LANG.get(chosen_lang, "shubh")).lower()
    model = MODEL_BULBUL_V4_FLASH if "_" in chosen_speaker else MODEL_BULBUL_V3

    wav_parts: list[bytes] = []
    try:
        client = get_sarvam_client()
        for chunk in chunks:
            resp = client.text_to_speech.convert(
                text=chunk,
                language_code=chosen_lang,
                model=model,
                speaker=chosen_speaker,
                output_audio_codec="wav",
                enable_preprocessing=True,
            )
            if not resp.audios:
                raise ValueError("Bulbul TTS returned no audio data.")
            wav_parts.append(base64.b64decode(resp.audios[0]))
        return merge_wav_chunks(wav_parts, output_path)
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Bulbul Text-to-Speech Fallback") from exc
