"""API router exposing the 23-language registry, live model registry/discovery,
translation/transliteration, Dictate, Prism decision check, and Sarvam Vision Document AI.
"""

from __future__ import annotations

import hashlib
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..config import get_settings
from ..database import get_db, record_audit_event, sync_fact_fts
from ..services.language_registry import get_language_entry, list_languages
from ..services.model_registry import discover_live_models, route_conversation_pipeline
from ..services.sarvam_advanced_services import (
    decide_route_with_prism,
    extract_document_with_sarvam_vision,
    transcribe_with_dictate,
    translate_text_with_sarvam,
    transliterate_text_with_sarvam,
)

router = APIRouter(prefix="/api", tags=["languages_and_models"])

ALLOWED_DOC_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".zip"}
ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac", ".aac"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TranslateIn(BaseModel):
    text: str
    source_language: str = "auto"
    target_language: str = "en-IN"
    model: str = "auto"
    mode: str = "formal"
    output_script: Optional[str] = None


class TransliterateIn(BaseModel):
    text: str
    source_language: str = "auto"
    target_language: str = "en-IN"


class RoutePreviewIn(BaseModel):
    input_language: str = "en-IN"
    output_language: str = "en-IN"
    voice_mode: str = "cloned_voice"
    complexity: str = "balanced"
    requested_model: Optional[str] = None


class PrismCheckIn(BaseModel):
    user_message: str
    companion_name: str = "Family Member"


class DocumentApproveIn(BaseModel):
    companion_id: str
    title: Optional[str] = None
    reviewed_text: str


@router.get("/languages")
def get_languages() -> dict[str, object]:
    langs = list_languages()
    return {
        "total": len(langs),
        "full_support_count": sum(1 for l in langs if l["availability_tier"] == "full"),
        "voice_cloning_count": sum(1 for l in langs if l["supports_voice_cloning"]),
        "rtl_codes": [l["code"] for l in langs if l["dir"] == "rtl"],
        "languages": langs,
    }


@router.get("/models")
def get_models(refresh: bool = False) -> dict[str, object]:
    return discover_live_models(force_refresh=refresh)


@router.post("/models/route-preview")
def preview_model_route(payload: RoutePreviewIn) -> dict[str, object]:
    return route_conversation_pipeline(
        input_language=payload.input_language,
        output_language=payload.output_language,
        voice_mode=payload.voice_mode,
        complexity=payload.complexity,
        requested_model=payload.requested_model,
    )


@router.post("/models/prism-check")
def check_prism_decision(payload: PrismCheckIn) -> dict[str, object]:
    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is not configured on backend.")
    try:
        return decide_route_with_prism(payload.user_message, payload.companion_name)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/translate")
def translate_text(payload: TranslateIn) -> dict[str, object]:
    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is not configured on backend.")
    try:
        return translate_text_with_sarvam(
            payload.text,
            payload.source_language,
            payload.target_language,
            model=payload.model,
            mode=payload.mode,
            output_script=payload.output_script,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/transliterate")
def transliterate_text(payload: TransliterateIn) -> dict[str, object]:
    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is not configured on backend.")
    try:
        return transliterate_text_with_sarvam(
            payload.text, payload.source_language, payload.target_language
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/dictate/transcribe")
def dictate_audio(
    file: UploadFile = File(...),
    language_code: str = Form("auto"),
) -> dict[str, object]:
    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is not configured on backend.")
    ext = Path(file.filename or "clip.wav").suffix.lower() or ".wav"
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported audio format '{ext}'.")
    tmp_path = settings.originals_dir / f"dictate-{uuid.uuid4()}{ext}"
    settings.originals_dir.mkdir(parents=True, exist_ok=True)
    try:
        with open(tmp_path, "wb") as out:
            shutil.copyfileobj(file.file, out)
        return transcribe_with_dictate(tmp_path, language_code=language_code)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def _doc_row_to_out(row: dict) -> dict[str, object]:
    return {
        "id": row["id"],
        "companion_id": row["companion_id"],
        "title": row["title"],
        "language_code": row["language_code"],
        "original_filename": row["original_filename"],
        "file_url": f"/api/documents/{row['id']}/file",
        "mime_type": row["mime_type"],
        "file_size_bytes": row["file_size_bytes"],
        "model_used": row["model_used"],
        "sarvam_job_id": row["sarvam_job_id"],
        "extracted_text": row["extracted_text"],
        "extraction_status": row["extraction_status"],
        "extraction_error": row["extraction_error"],
        "review_status": row["review_status"],
        "promoted_fact_id": row["promoted_fact_id"],
        "consent_confirmed": bool(row["consent_confirmed"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.get("/documents")
def list_archive_documents(companion_id: Optional[str] = None) -> list[dict[str, object]]:
    with get_db() as conn:
        if companion_id:
            rows = conn.execute(
                "SELECT * FROM archive_documents WHERE companion_id = ? ORDER BY created_at DESC",
                (companion_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM archive_documents ORDER BY created_at DESC"
            ).fetchall()
    return [_doc_row_to_out(dict(r)) for r in rows]


@router.post("/documents/extract", status_code=201)
def upload_and_extract_document(
    file: UploadFile = File(...),
    title: str = Form(""),
    language_code: str = Form("en-IN"),
    companion_id: str = Form(""),
    consent_confirmed: str = Form("false"),
    run_ocr: str = Form("true"),
) -> dict[str, object]:
    settings = get_settings()
    consented = consent_confirmed.lower() in ("1", "true", "yes")
    if not consented:
        raise HTTPException(
            status_code=400,
            detail="Confirm authorization to store and process this family document.",
        )
    if not get_language_entry(language_code):
        raise HTTPException(status_code=400, detail=f"Unsupported language code: {language_code}")

    filename = Path(file.filename or "document.pdf").name
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported document format '{ext}'. Upload PDF, PNG, JPEG, or ZIP.",
        )

    doc_id = str(uuid.uuid4())
    settings.documents_dir.mkdir(parents=True, exist_ok=True)
    stored_path = settings.documents_dir / f"{doc_id}{ext}"
    hasher = hashlib.sha256()
    size = 0
    with open(stored_path, "wb") as out:
        while True:
            chunk = file.file.read(65536)
            if not chunk:
                break
            size += len(chunk)
            if size > settings.max_upload_bytes:
                out.close()
                stored_path.unlink(missing_ok=True)
                raise HTTPException(status_code=400, detail=f"Document exceeds {settings.max_upload_mb} MB limit.")
            hasher.update(chunk)
            out.write(chunk)

    extracted_text = ""
    sarvam_job_id = ""
    status = "pending"
    error_msg = ""

    if run_ocr.lower() in ("1", "true", "yes"):
        if not settings.has_api_key:
            status = "failed"
            error_msg = "SARVAM_API_KEY is missing on backend; original document saved for later OCR."
        else:
            try:
                res = extract_document_with_sarvam_vision(stored_path, language_code=language_code, output_format="md")
                extracted_text = res["extracted_text"]
                sarvam_job_id = res["sarvam_job_id"]
                status = "completed"
            except Exception as exc:
                status = "failed"
                error_msg = str(exc)[:500]

    now = _now_iso()
    clean_title = (title or Path(filename).stem or "Family document").strip()[:140]
    cid_val = companion_id.strip() or None
    with get_db() as conn:
        if cid_val:
            exists = conn.execute("SELECT 1 FROM companions WHERE id = ?", (cid_val,)).fetchone()
            if not exists:
                stored_path.unlink(missing_ok=True)
                raise HTTPException(status_code=404, detail="Selected companion profile not found.")
        conn.execute(
            """
            INSERT INTO archive_documents (
                id, companion_id, title, language_code, original_filename, file_path,
                mime_type, file_size_bytes, file_hash, model_used, sarvam_job_id,
                extracted_text, extraction_status, extraction_error, review_status,
                promoted_fact_id, consent_confirmed, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sarvam-vision-v1', ?, ?, ?, ?, 'pending_review', '', 1, ?, ?)
            """,
            (
                doc_id, cid_val, clean_title, language_code, filename, str(stored_path),
                file.content_type or "application/octet-stream", size, hasher.hexdigest(),
                sarvam_job_id, extracted_text, status, error_msg, now, now,
            ),
        )
        record_audit_event(conn, "document_uploaded", "archive_document", doc_id, detail=f"Uploaded {filename} (OCR: {status})")
        row = conn.execute("SELECT * FROM archive_documents WHERE id = ?", (doc_id,)).fetchone()
    return _doc_row_to_out(dict(row))


@router.get("/documents/{doc_id}/file")
def download_archive_document(doc_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute("SELECT file_path, original_filename, mime_type FROM archive_documents WHERE id = ?", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    fp = Path(row["file_path"])
    if not fp.exists():
        raise HTTPException(status_code=404, detail="Document file is missing from storage.")
    return FileResponse(fp, media_type=row["mime_type"], filename=row["original_filename"])


@router.post("/documents/{doc_id}/approve")
def approve_document_into_memory(doc_id: str, payload: DocumentApproveIn) -> dict[str, object]:
    """Promote human-reviewed OCR text into a companion's isolated verified memory."""
    cleaned_text = (payload.reviewed_text or "").strip()
    if not cleaned_text:
        raise HTTPException(status_code=400, detail="Reviewed text cannot be empty.")
    now = _now_iso()
    fact_id = str(uuid.uuid4())
    with get_db() as conn:
        doc = conn.execute("SELECT * FROM archive_documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found.")
        comp = conn.execute("SELECT id FROM companions WHERE id = ?", (payload.companion_id,)).fetchone()
        if not comp:
            raise HTTPException(status_code=404, detail="Companion not found.")
        title = (payload.title or doc["title"] or "Reviewed Document").strip()[:140]
        conn.execute(
            """
            INSERT INTO companion_facts (
                id, companion_id, category, provenance, source_type, memory_id,
                title, content, language_code, media_path, media_filename,
                important_date, is_favorite, is_verified_approved, created_at, updated_at
            ) VALUES (?, ?, 'letter', 'family_provided', 'document_ocr_reviewed', NULL, ?, ?, ?, '', ?, '', 0, 1, ?, ?)
            """,
            (fact_id, payload.companion_id, title, cleaned_text, doc["language_code"], doc["original_filename"], now, now),
        )
        sync_fact_fts(conn, fact_id)
        conn.execute(
            "UPDATE archive_documents SET companion_id = ?, extracted_text = ?, review_status = 'approved', promoted_fact_id = ?, updated_at = ? WHERE id = ?",
            (payload.companion_id, cleaned_text, fact_id, now, doc_id),
        )
        record_audit_event(conn, "document_approved", "archive_document", doc_id, detail=f"Promoted reviewed OCR into fact {fact_id}")
        updated = conn.execute("SELECT * FROM archive_documents WHERE id = ?", (doc_id,)).fetchone()
    return _doc_row_to_out(dict(updated))


@router.delete("/documents/{doc_id}")
def delete_archive_document(doc_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT file_path FROM archive_documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found.")
        fp = Path(row["file_path"])
        conn.execute("DELETE FROM archive_documents WHERE id = ?", (doc_id,))
        record_audit_event(conn, "document_deleted", "archive_document", doc_id, detail="Removed archive document")
    if fp.exists():
        fp.unlink(missing_ok=True)
    return {"deleted": True, "document_id": doc_id}
