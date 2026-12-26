import hashlib
from pathlib import Path
import re
import struct
import wave
from typing import Any, Optional
from fastapi import HTTPException, UploadFile

from ..config import Settings, get_settings

ALLOWED_AUDIO_EXTENSIONS = {
    ".wav", ".mp3", ".webm", ".ogg", ".opus", ".m4a", ".mp4", ".aac", ".flac", ".amr", ".wma"
}

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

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
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def sanitize_filename(name: str) -> str:
    base = Path(name or "recording.wav").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "recording.wav"


def inspect_wav_metadata(path: Path) -> dict[str, Optional[float]]:
    if path.suffix.lower() != ".wav":
        return {"duration_seconds": None, "sample_rate": None, "channels": None}
    try:
        with wave.open(str(path), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            channels = wf.getnchannels()
            duration = round(frames / float(rate), 2) if rate > 0 else None
            return {
                "duration_seconds": duration,
                "sample_rate": float(rate) if rate else None,
                "channels": float(channels) if channels else None,
            }
    except Exception:
        return {"duration_seconds": None, "sample_rate": None, "channels": None}


def infer_wav_duration_seconds(path: Path) -> Optional[float]:
    return inspect_wav_metadata(path)["duration_seconds"]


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


async def save_validated_image_upload(
    upload: UploadFile,
    target_dir: Path,
    item_id: str,
    max_mb: int = 10,
) -> tuple[Path, str, str, int]:
    safe_name = sanitize_filename(upload.filename or "photo.jpg")
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image format '{ext or 'unknown'}'. Allowed: JPG, JPEG, PNG, WEBP.",
        )

    raw_bytes = await upload.read()
    size_bytes = len(raw_bytes)
    if size_bytes == 0:
        raise HTTPException(status_code=400, detail="Uploaded photograph is empty.")
    if size_bytes > max_mb * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=f"Photograph exceeds maximum size of {max_mb} MB.",
        )

    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / f"{item_id}{ext}"
    target_path.write_bytes(raw_bytes)
    mime_type = (upload.content_type or "").split(";")[0].strip() or EXTENSION_MIME_FALLBACK.get(ext, "image/jpeg")
    return target_path, safe_name, mime_type, size_bytes


def safe_unlink(path_str: str) -> None:
    if not path_str:
        return
    try:
        p = Path(path_str)
        if p.exists() and p.is_file():
            p.unlink()
    except OSError:
        pass


def compute_sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_file_sha256(path: Path) -> str:
    if not path.exists() or not path.is_file():
        return ""
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(65536):
            h.update(chunk)
    return h.hexdigest()


def _parse_jpeg_exif(data: bytes) -> dict[str, Any]:
    """Parse JPEG SOF dimensions and standard TIFF IFD0/Exif tags using stdlib only."""
    info: dict[str, Any] = {"width": None, "height": None, "captured_at": "", "camera_model": ""}
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        return info

    idx = 2
    while idx + 4 < len(data):
        if data[idx] != 0xFF:
            break
        marker = data[idx + 1]
        idx += 2
        if marker in (0xD8, 0xD9) or (0xD0 <= marker <= 0xD7):
            continue
        if idx + 2 > len(data):
            break
        seg_len = struct.unpack(">H", data[idx : idx + 2])[0]
        if seg_len < 2 or idx + seg_len > len(data):
            break
        seg = data[idx + 2 : idx + seg_len]

        # SOF0 / SOF1 / SOF2 frame dimensions
        if marker in (0xC0, 0xC1, 0xC2) and len(seg) >= 5:
            h, w = struct.unpack(">HH", seg[1:5])
            info["width"] = w
            info["height"] = h

        # APP1 Exif header
        if marker == 0xE1 and seg.startswith(b"Exif\x00\x00") and len(seg) >= 14:
            tiff = seg[6:]
            endian = "<" if tiff[:2] == b"II" else ">" if tiff[:2] == b"MM" else ""
            if endian:
                try:
                    ifd0_offset = struct.unpack(f"{endian}I", tiff[4:8])[0]
                    if ifd0_offset + 2 <= len(tiff):
                        num_entries = struct.unpack(f"{endian}H", tiff[ifd0_offset : ifd0_offset + 2])[0]
                        exif_ifd_offset = None
                        model_val = ""
                        date_val = ""
                        for entry_i in range(num_entries):
                            pos = ifd0_offset + 2 + entry_i * 12
                            if pos + 12 > len(tiff):
                                break
                            tag, field_type, count, value_offset = struct.unpack(
                                f"{endian}HHII", tiff[pos : pos + 12]
                            )
                            if tag == 0x8769:
                                exif_ifd_offset = value_offset
                            elif tag in (0x0110, 0x0132) and field_type == 2 and count > 1:
                                start = value_offset
                                raw_s = tiff[start : start + count].split(b"\x00", 1)[0].decode("ascii", errors="ignore").strip()
                                if tag == 0x0110:
                                    model_val = raw_s
                                elif tag == 0x0132 and not date_val:
                                    date_val = raw_s
                        if exif_ifd_offset and exif_ifd_offset + 2 <= len(tiff):
                            exif_cnt = struct.unpack(f"{endian}H", tiff[exif_ifd_offset : exif_ifd_offset + 2])[0]
                            for entry_i in range(exif_cnt):
                                pos = exif_ifd_offset + 2 + entry_i * 12
                                if pos + 12 > len(tiff):
                                    break
                                tag, field_type, count, value_offset = struct.unpack(
                                    f"{endian}HHII", tiff[pos : pos + 12]
                                )
                                if tag == 0x9003 and field_type == 2 and count > 1:
                                    raw_s = tiff[value_offset : value_offset + count].split(b"\x00", 1)[0].decode("ascii", errors="ignore").strip()
                                    if raw_s:
                                        date_val = raw_s
                        info["camera_model"] = model_val
                        info["captured_at"] = date_val
                except Exception:
                    pass
        idx += seg_len
    return info


def extract_image_metadata(raw_bytes: bytes, ext: str) -> dict[str, Any]:
    """Extract verified real dimensions & EXIF metadata without fabricating absent fields."""
    ext_l = ext.lower()
    if ext_l == ".png" and len(raw_bytes) >= 24 and raw_bytes[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", raw_bytes[16:24])
        return {"width": w, "height": h, "captured_at": "", "camera_model": "", "format": "PNG"}
    if ext_l in (".jpg", ".jpeg"):
        meta = _parse_jpeg_exif(raw_bytes)
        meta["format"] = "JPEG"
        return meta
    if ext_l == ".webp" and len(raw_bytes) >= 30 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        chunk = raw_bytes[12:16]
        if chunk == b"VP8X" and len(raw_bytes) >= 30:
            w = 1 + int.from_bytes(raw_bytes[24:27], "little")
            h = 1 + int.from_bytes(raw_bytes[27:30], "little")
            return {"width": w, "height": h, "captured_at": "", "camera_model": "", "format": "WEBP"}
    return {"width": None, "height": None, "captured_at": "", "camera_model": "", "format": ext_l.lstrip(".").upper()}


def compute_storage_usage(settings: Optional[Settings] = None) -> dict[str, Any]:
    cfg = settings or get_settings()
    buckets = {
        "originals": cfg.originals_dir,
        "voice_samples": cfg.voice_samples_dir,
        "photos": cfg.photos_dir,
        "conversations": cfg.conversation_audio_dir,
        "generated": cfg.generated_dir,
        "legacy": cfg.legacy_dir,
    }
    by_category: dict[str, dict[str, int]] = {}
    total_bytes = 0
    total_files = 0
    for key, folder in buckets.items():
        b_size = 0
        f_cnt = 0
        if folder.exists():
            for fp in folder.rglob("*"):
                if fp.is_file():
                    sz = fp.stat().st_size
                    b_size += sz
                    f_cnt += 1
        by_category[key] = {"bytes": b_size, "files": f_cnt}
        total_bytes += b_size
        total_files += f_cnt
    return {
        "total_bytes": total_bytes,
        "total_files": total_files,
        "by_category": by_category,
    }
