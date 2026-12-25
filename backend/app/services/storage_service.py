from pathlib import Path
import re
import wave
from typing import Optional
from fastapi import HTTPException, UploadFile

from ..config import get_settings

ALLOWED_AUDIO_EXTENSIONS = {
    ".wav", ".mp3", ".webm", ".ogg", ".opus", ".m4a", ".mp4", ".aac", ".flac", ".amr", ".wma"
}

EXTENSION_MIME_FALLBACK = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
    ".opus": "audio/opus",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".aac": "audio/aac",
    ".flac": "audio/flac",
}


def sanitize_filename(name: str) -> str:
    base = Path(name or "recording.wav").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "recording.wav"


def infer_wav_duration_seconds(path: Path) -> Optional[float]:
    if path.suffix.lower() != ".wav":
        return None
    try:
        with wave.open(str(path), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            if rate > 0:
                return round(frames / float(rate), 2)
    except Exception:
        return None
    return None


async def save_validated_audio_upload(
    upload: UploadFile,
    target_dir: Path,
    item_id: str,
) -> tuple[Path, str, str, int, Optional[float]]:
    settings = get_settings()
    safe_name = sanitize_filename(upload.filename or "recording.wav")
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{ext or 'unknown'}'. Allowed: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}",
        )

    raw_bytes = await upload.read()
    size_bytes = len(raw_bytes)
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
    if size_bytes > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Audio file exceeds maximum size of {settings.max_upload_mb} MB.",
        )

    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / f"{item_id}{ext}"
    target_path.write_bytes(raw_bytes)

    mime_type = (upload.content_type or "").split(";")[0].strip()
    if not mime_type or mime_type == "application/octet-stream":
        mime_type = EXTENSION_MIME_FALLBACK.get(ext, "audio/wav")

    duration_seconds = infer_wav_duration_seconds(target_path)
    return target_path, safe_name, mime_type, size_bytes, duration_seconds


def safe_unlink(path_str: str) -> None:
    if not path_str:
        return
    try:
        p = Path(path_str)
        if p.exists() and p.is_file():
            p.unlink()
    except OSError:
        pass
