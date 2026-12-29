"""Real backend integrations for Sarvam Translate, Mayura, Transliteration,
EmbeddingGemma 2, Sarvam Prism, Sarvam Vision (Document AI), and Dictate.
"""

from __future__ import annotations

import hashlib
import math
import tempfile
import zipfile
from pathlib import Path
from typing import Any, Optional

import httpx

from ..config import get_settings
from .language_registry import (
    canonical_language_code,
    get_language_entry,
    is_supported_for,
    normalize_for_service,
)
from .model_registry import (
    MODEL_DICTATE_LATEST,
    MODEL_EMBEDDING_GEMMA_2,
    MODEL_MAYURA_V1,
    MODEL_SARVAM_PRISM,
    MODEL_SARVAM_TRANSLATE_V1,
    MODEL_SARVAM_VISION_V1,
)
from .sarvam_client import format_sarvam_api_error, get_sarvam_client


def translate_text_with_sarvam(
    text: str,
    source_language: str,
    target_language: str,
    *,
    model: str = "auto",
    mode: str = "formal",
    output_script: Optional[str] = None,
) -> dict[str, Any]:
    """
    Translate text using `sarvam-translate:v1` (23 langs, formal, English pivot for Indic->Indic)
    or `mayura:v1` (11 langs, colloquial/code-mixed, <= 1000 chars).
    """
    cleaned = (text or "").strip()
    if not cleaned:
        raise ValueError("Text to translate cannot be empty.")

    src = canonical_language_code(source_language or "auto")
    dst = canonical_language_code(target_language or "en-IN")
    if src == dst and src != "auto":
        return {
            "translated_text": cleaned,
            "model_used": "identity",
            "source_language": src,
            "target_language": dst,
            "pivoted_via_english": False,
        }

    chosen_model = model
    if chosen_model == "auto":
        if (
            mode in ("modern-colloquial", "classic-colloquial", "code-mixed")
            and is_supported_for(dst, "mayura")
            and (src == "auto" or is_supported_for(src, "mayura"))
            and len(cleaned) <= 950
        ):
            chosen_model = MODEL_MAYURA_V1
        else:
            chosen_model = MODEL_SARVAM_TRANSLATE_V1

    if chosen_model == MODEL_MAYURA_V1:
        if not is_supported_for(dst, "mayura") or (src != "auto" and not is_supported_for(src, "mayura")):
            raise ValueError(
                f"Mayura ({MODEL_MAYURA_V1}) supports the 11-language set only. Use {MODEL_SARVAM_TRANSLATE_V1} for {src} -> {dst}."
            )
        if len(cleaned) > 1000:
            raise ValueError("Mayura accepts up to 1,000 characters per request. Use sarvam-translate:v1 for longer text.")

    src_code = "auto" if src in ("", "unknown", "auto") else normalize_for_service(src, "translate")
    dst_code = normalize_for_service(dst, "translate")
    if not is_supported_for(dst_code, "translate"):
        raise ValueError(f"Unsupported translation target language: {dst}")

    client = get_sarvam_client()
    pivoted = False
    try:
        # Per Sarvam-Translate documentation, Indic<->Indic translates cleanly by pivoting via en-IN
        if (
            chosen_model == MODEL_SARVAM_TRANSLATE_V1
            and src_code not in ("en-IN", "auto")
            and dst_code != "en-IN"
        ):
            step1 = client.text.translate(
                input=cleaned,
                source_language_code=src_code,
                target_language_code="en-IN",
                model=MODEL_SARVAM_TRANSLATE_V1,
                mode="formal",
            )
            mid_text = (step1.translated_text or "").strip()
            step2 = client.text.translate(
                input=mid_text,
                source_language_code="en-IN",
                target_language_code=dst_code,
                model=MODEL_SARVAM_TRANSLATE_V1,
                mode="formal",
            )
            out_text = (step2.translated_text or "").strip()
            pivoted = True
        else:
            kwargs: dict[str, Any] = {
                "input": cleaned,
                "source_language_code": src_code,
                "target_language_code": dst_code,
                "model": chosen_model,
            }
            if chosen_model == MODEL_SARVAM_TRANSLATE_V1:
                kwargs["mode"] = "formal"
            elif mode in ("formal", "modern-colloquial", "classic-colloquial", "code-mixed"):
                kwargs["mode"] = mode
            if output_script in ("roman", "fully-native", "spoken-form-in-native"):
                kwargs["output_script"] = output_script
            resp = client.text.translate(**kwargs)
            out_text = (resp.translated_text or "").strip()
    except Exception as exc:
        raise format_sarvam_api_error(exc, f"Sarvam Translate ({chosen_model})") from exc

    return {
        "translated_text": out_text,
        "model_used": chosen_model,
        "source_language": src_code,
        "target_language": dst_code,
        "pivoted_via_english": pivoted,
    }


def transliterate_text_with_sarvam(
    text: str,
    source_language: str,
    target_language: str,
) -> dict[str, Any]:
    cleaned = (text or "").strip()
    if not cleaned:
        raise ValueError("Text to transliterate cannot be empty.")
    src = canonical_language_code(source_language or "auto")
    dst = canonical_language_code(target_language or "en-IN")
    if not is_supported_for(dst, "transliteration") or (src != "auto" and not is_supported_for(src, "transliteration")):
        raise ValueError(
            f"Transliteration supports the 11-language set only ({src} -> {dst} is unsupported)."
        )
    try:
        client = get_sarvam_client()
        resp = client.text.transliterate(
            input=cleaned[:1000],
            source_language_code="auto" if src in ("", "unknown", "auto") else src,
            target_language_code=dst,
        )
        return {
            "transliterated_text": (resp.transliterated_text or "").strip(),
            "source_language": src,
            "target_language": dst,
            "model_used": "sarvam-transliterate",
        }
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam Transliteration") from exc


def embed_texts_with_embeddinggemma(
    texts: list[str],
    *,
    is_query: bool = False,
) -> list[list[float]]:
    """
    Generate 768-dim dense embeddings using `POST /v2/embeddings` (`embeddinggemma-2`).
    Uses EmbeddingGemma task prefixes for optimal semantic retrieval alignment.
    """
    settings = get_settings()
    if not settings.has_api_key:
        raise RuntimeError("SARVAM_API_KEY is not configured.")
    if not texts:
        return []
    prefixed = [
        (f"task: search result | query: {t.strip()[:2000]}" if is_query else f"title: none | text: {t.strip()[:2000]}")
        for t in texts
    ]
    with httpx.Client(timeout=20.0) as client:
        resp = client.post(
            f"{settings.sarvam_base_url}/v2/embeddings",
            headers={
                "api-subscription-key": settings.sarvam_api_key,
                "Content-Type": "application/json",
            },
            json={"model": MODEL_EMBEDDING_GEMMA_2, "input": prefixed},
        )
    if resp.status_code != 200:
        raise RuntimeError(f"EmbeddingGemma 2 failed (HTTP {resp.status_code}): {resp.text[:300]}")
    body = resp.json()
    items = body.get("data") or []
    items_sorted = sorted(items, key=lambda x: x.get("index", 0))
    return [list(item.get("embedding") or []) for item in items_sorted]


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def hash_text_content(text: str) -> str:
    return hashlib.sha256((text or "").encode("utf-8")).hexdigest()[:24]


def decide_route_with_prism(
    user_message: str,
    companion_name: str,
) -> dict[str, Any]:
    """Optional structured decision call via `sarvam-prism` (`/v2/systemone`)."""
    try:
        client = get_sarvam_client()
        resp = client.decisions.create(
            model=MODEL_SARVAM_PRISM,
            state=f"Family companion: {companion_name}. User message: {user_message[:1200]}",
            questions={
                "complexity": {
                    "type": "choice",
                    "instructions": "Classify how complex this user message is for memory lookup and reasoning.",
                    "criteria": {
                        "simple_chat": "Simple greeting or casual small talk needing minimal lookup.",
                        "memory_recall": "Asks about specific saved family memories, facts, dates, or events.",
                        "deep_story_reasoning": "Asks for deep reflection, synthesis across multiple memories, or detailed storytelling.",
                    },
                },
                "needs_family_memory": {
                    "type": "noul",
                    "instructions": "Does this question ask about specific saved family memories, facts, dates, or events?",
                },
            },
        )
        raw_answers = getattr(resp, "answers", None) or getattr(resp, "results", None) or resp
        return {
            "model_used": MODEL_SARVAM_PRISM,
            "raw": raw_answers.model_dump() if hasattr(raw_answers, "model_dump") else str(raw_answers)[:1000],
        }
    except Exception as exc:
        raise format_sarvam_api_error(exc, f"Sarvam Prism ({MODEL_SARVAM_PRISM})") from exc


def transcribe_with_dictate(
    audio_path: Path,
    language_code: str = "auto",
) -> dict[str, Any]:
    """Clean polished dictation via Sarvam Dictate (`POST /v2/dictate`)."""
    chosen_lang = normalize_for_service(language_code, "dictate", allow_auto=True)
    try:
        client = get_sarvam_client()
        with open(audio_path, "rb") as fh:
            resp = client.dictate.transcribe(
                file=fh,
                language_code=chosen_lang,
                model=MODEL_DICTATE_LATEST,
            )
        return {
            "raw_transcript": str(getattr(resp, "transcript", "") or "").strip(),
            "clean_text": str(getattr(resp, "text", "") or getattr(resp, "transcript", "") or "").strip(),
            "language_code": str(getattr(resp, "language_code", chosen_lang) or chosen_lang),
            "model_used": MODEL_DICTATE_LATEST,
        }
    except Exception as exc:
        raise format_sarvam_api_error(exc, f"Sarvam Dictate ({MODEL_DICTATE_LATEST})") from exc


def extract_document_with_sarvam_vision(
    file_path: Path,
    language_code: str = "en-IN",
    output_format: str = "md",
) -> dict[str, Any]:
    """
    Digitize a scanned family letter or record using Sarvam Vision (`document_intelligence`).
    PDFs upload directly; single PNG/JPEG images are wrapped cleanly in a temporary `.zip`
    per `DocumentIntelligenceJob.upload_file` requirements.
    """
    chosen_lang = normalize_for_service(language_code, "document")
    entry = get_language_entry(language_code)
    if not entry or not entry["supports_sarvam_vision"]:
        raise ValueError(f"Unsupported document language: {language_code}")

    fmt = output_format if output_format in ("md", "html") else "md"
    try:
        client = get_sarvam_client()
        job = client.document_intelligence.create_job(language=chosen_lang, output_format=fmt)

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            ext = file_path.suffix.lower()
            if ext == ".pdf" or ext == ".zip":
                upload_target = file_path
            elif ext in (".png", ".jpg", ".jpeg", ".webp"):
                zip_target = tmp_path / f"{file_path.stem}.zip"
                with zipfile.ZipFile(zip_target, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                    zf.write(file_path, arcname=file_path.name)
                upload_target = zip_target
            else:
                raise ValueError("Supported document formats: PDF, PNG, JPEG, or ZIP of images.")

            job.upload_file(str(upload_target))
            job.start()
            job.wait_until_complete(poll_interval=3, timeout=180)
            out_zip = tmp_path / "vision_output.zip"
            job.download_output(str(out_zip))

            extracted_parts: list[str] = []
            if out_zip.exists() and zipfile.is_zipfile(out_zip):
                with zipfile.ZipFile(out_zip, "r") as zf:
                    for member in sorted(zf.namelist()):
                        if member.lower().endswith((".md", ".txt", ".html")):
                            data = zf.read(member).decode("utf-8", errors="replace").strip()
                            if data:
                                extracted_parts.append(data)
            elif out_zip.exists():
                extracted_parts.append(out_zip.read_text(encoding="utf-8", errors="replace").strip())

            return {
                "sarvam_job_id": job.job_id,
                "model_used": MODEL_SARVAM_VISION_V1,
                "language_code": chosen_lang,
                "extracted_text": "\n\n---\n\n".join(extracted_parts).strip(),
            }
    except Exception as exc:
        raise format_sarvam_api_error(exc, f"Sarvam Vision ({MODEL_SARVAM_VISION_V1})") from exc
