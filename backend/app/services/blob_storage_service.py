"""
Persistent object storage adapter supporting:
- Vercel Blob REST API (`BLOB_READ_WRITE_TOKEN`, private access by default)
- Supabase Storage REST API (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`)
- Local disk storage (for local development and offline tests)

Never exposes private storage credentials to clients or logs.
"""

from pathlib import Path
from typing import Optional
from urllib.parse import quote

import httpx
from fastapi.responses import FileResponse, Response

from ..config import get_settings

BLOB_PREFIX = "blob://"
SUPABASE_PREFIX = "supabase://"
VERCEL_BLOB_API_BASE = "https://blob.vercel-storage.com"


def is_remote_ref(ref: str) -> bool:
    return bool(ref and (ref.startswith(BLOB_PREFIX) or ref.startswith(SUPABASE_PREFIX)))


def _mime_from_ext(ref: str, fallback: str = "application/octet-stream") -> str:
    ext = Path(ref.split("?")[0]).suffix.lower()
    mapping = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".opus": "audio/opus",
        ".webm": "audio/webm",
        ".flac": "audio/flac",
        ".aac": "audio/aac",
        ".pdf": "application/pdf",
    }
    return mapping.get(ext, fallback)


def persist_upload_bytes(
    category: str,
    item_id: str,
    ext: str,
    data: bytes,
    content_type: str = "application/octet-stream",
    local_dir: Optional[Path] = None,
) -> str:
    """
    Persist uploaded bytes to the configured storage provider and return an opaque storage ref.
    Falls back to local disk only in local dev (or if Vercel Blob/Supabase aren't configured).
    """
    settings = get_settings()
    clean_ext = ext if ext.startswith(".") else f".{ext}" if ext else ""
    logical_key = f"{category}/{item_id}{clean_ext}".lstrip("/")

    if settings.object_storage_mode == "vercel_blob":
        url = f"{VERCEL_BLOB_API_BASE}/{quote(logical_key, safe='/')}"
        headers = {
            "Authorization": f"Bearer {settings.blob_read_write_token}",
            "x-content-type": content_type or _mime_from_ext(logical_key),
            "x-add-random-suffix": "0",
            "x-allow-overwrite": "1",
            "x-vercel-blob-access": "private",
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.put(url, content=data, headers=headers)
        if resp.status_code not in (200, 201):
            raise RuntimeError(f"Vercel Blob upload failed (HTTP {resp.status_code}).")
        payload = resp.json()
        blob_url = str(payload.get("url") or "")
        if not blob_url:
            raise RuntimeError("Vercel Blob returned an empty URL.")
        return f"{BLOB_PREFIX}{blob_url}"

    if settings.object_storage_mode == "supabase_storage":
        bucket = quote(settings.supabase_storage_bucket, safe="")
        obj_url = f"{settings.supabase_url}/storage/v1/object/{bucket}/{quote(logical_key, safe='/')}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "apikey": settings.supabase_service_role_key,
            "Content-Type": content_type or _mime_from_ext(logical_key),
            "x-upsert": "true",
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(obj_url, content=data, headers=headers)
        if resp.status_code not in (200, 201):
            raise RuntimeError(f"Supabase Storage upload failed (HTTP {resp.status_code}).")
        return f"{SUPABASE_PREFIX}{settings.supabase_storage_bucket}/{logical_key}"

    target_dir = local_dir or (settings.storage_dir / category)
    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / f"{item_id}{clean_ext}"
    target_path.write_bytes(data)
    return str(target_path)


def read_stored_bytes(ref: str) -> tuple[bytes, str]:
    """Read bytes and content type from Vercel Blob, Supabase Storage, or local disk."""
    settings = get_settings()
    if not ref:
        raise FileNotFoundError("Storage reference is empty.")

    if ref.startswith(BLOB_PREFIX):
        blob_url = ref[len(BLOB_PREFIX) :]
        headers = {"Authorization": f"Bearer {settings.blob_read_write_token}"} if settings.blob_read_write_token else {}
        with httpx.Client(timeout=30.0, follow_redirects=True) as client:
            resp = client.get(blob_url, headers=headers)
        if resp.status_code != 200:
            raise FileNotFoundError(f"Remote blob unavailable (HTTP {resp.status_code}).")
        ctype = resp.headers.get("Content-Type") or _mime_from_ext(blob_url)
        return resp.content, ctype

    if ref.startswith(SUPABASE_PREFIX):
        remainder = ref[len(SUPABASE_PREFIX) :]
        obj_url = f"{settings.supabase_url}/storage/v1/object/authenticated/{quote(remainder, safe='/')}"
        headers = {
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "apikey": settings.supabase_service_role_key,
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.get(obj_url, headers=headers)
        if resp.status_code != 200:
            raise FileNotFoundError(f"Supabase Storage object unavailable (HTTP {resp.status_code}).")
        ctype = resp.headers.get("Content-Type") or _mime_from_ext(remainder)
        return resp.content, ctype

    path = Path(ref)
    if not path.exists():
        raise FileNotFoundError("File missing on local disk.")
    return path.read_bytes(), _mime_from_ext(str(path))


def delete_stored_ref(ref: str) -> None:
    """Best-effort delete across Vercel Blob, Supabase Storage, or local disk."""
    if not ref:
        return
    settings = get_settings()
    try:
        if ref.startswith(BLOB_PREFIX) and settings.blob_read_write_token:
            blob_url = ref[len(BLOB_PREFIX) :]
            with httpx.Client(timeout=15.0) as client:
                client.post(
                    f"{VERCEL_BLOB_API_BASE}/delete",
                    headers={"Authorization": f"Bearer {settings.blob_read_write_token}"},
                    json={"urls": [blob_url]},
                )
            return

        if ref.startswith(SUPABASE_PREFIX) and settings.supabase_url and settings.supabase_service_role_key:
            remainder = ref[len(SUPABASE_PREFIX) :]
            bucket, _, obj_path = remainder.partition("/")
            with httpx.Client(timeout=15.0) as client:
                client.delete(
                    f"{settings.supabase_url}/storage/v1/object/{quote(bucket, safe='')}",
                    headers={
                        "Authorization": f"Bearer {settings.supabase_service_role_key}",
                        "apikey": settings.supabase_service_role_key,
                    },
                    json={"prefixes": [obj_path]},
                )
            return

        p = Path(ref)
        if p.exists() and p.is_file():
            p.unlink()
    except Exception:
        pass


def stored_ref_exists(ref: str) -> bool:
    if not ref:
        return False
    if is_remote_ref(ref):
        return True
    return Path(ref).exists()


def stored_file_response(ref: str, filename: str, media_type: Optional[str] = None):
    """Return a FastAPI response streaming either a remote private object or local file."""
    if is_remote_ref(ref):
        data, ctype = read_stored_bytes(ref)
        return Response(
            content=data,
            media_type=media_type or ctype,
            headers={
                "Content-Disposition": f'inline; filename="{filename}"',
                "Cache-Control": "private, max-age=300",
            },
        )
    path = Path(ref)
    if not path.exists():
        raise FileNotFoundError("File missing on local disk.")
    return FileResponse(path=str(path), media_type=media_type, filename=filename)
