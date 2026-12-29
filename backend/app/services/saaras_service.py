import json
import tempfile
from pathlib import Path
from typing import Optional

from sarvamai.core.api_error import ApiError

from .language_registry import normalize_for_service
from .model_registry import MODEL_SAARAS_V4
from .sarvam_client import format_sarvam_api_error, get_sarvam_client


def normalize_saaras_language(language_code: str, *, allow_auto: bool = False) -> str:
    """Map UI BCP-47 tags to Saaras STT codes (REST uses `od-IN`; Realtime WS uses `or-IN`)."""
    service = "saaras_realtime" if allow_auto else "saaras"
    return normalize_for_service(language_code, service, allow_auto=allow_auto)


def _transcribe_batch(
    audio_path: Path,
    language_code: str,
    mode: str,
    with_diarization: bool = False,
) -> dict[str, str]:
    client = get_sarvam_client()
    job = client.speech_to_text_job.create_job(
        model=MODEL_SAARAS_V4,
        mode=mode,
        with_diarization=with_diarization,
        with_timestamps=True,
        language_code=normalize_saaras_language(language_code),
    )
    job.upload_files([str(audio_path)])
    job.start()
    status = job.wait_until_complete(poll_interval=3, timeout=180)
    if status.job_state.lower() == "failed":
        raise RuntimeError(
            f"Saaras batch transcription failed: {status.error_message or 'Unknown error'}"
        )

    with tempfile.TemporaryDirectory() as tmpdir:
        job.download_outputs(tmpdir)
        out_file = Path(tmpdir) / f"{audio_path.name}.json"
        if not out_file.exists():
            candidates = list(Path(tmpdir).glob("*.json"))
            if not candidates:
                raise RuntimeError(
                    "Saaras batch job completed but no transcript JSON output was downloaded."
                )
            out_file = candidates[0]
        payload = json.loads(out_file.read_text(encoding="utf-8"))
        return {
            "transcript": str(payload.get("transcript", "")).strip(),
            "language_code": str(payload.get("language_code") or "").strip(),
            "request_id": str(payload.get("request_id") or "").strip(),
            "method": "batch",
        }


def transcribe_audio_with_saaras(
    audio_path: Path,
    language_code: str = "unknown",
    mode: str = "transcribe",
    duration_seconds: Optional[float] = None,
    with_diarization: bool = False,
) -> dict[str, str]:
    valid_modes = {"transcribe", "translate", "verbatim", "translit", "codemix"}
    chosen_mode = mode if mode in valid_modes else "transcribe"
    chosen_lang = normalize_saaras_language(language_code)

    try:
        client = get_sarvam_client()
        # REST endpoint supports <= 30s; longer files or diarization use Saaras Batch API.
        if with_diarization or (duration_seconds is not None and duration_seconds > 29.0):
            return _transcribe_batch(
                audio_path, chosen_lang, chosen_mode, with_diarization=with_diarization
            )

        try:
            with open(audio_path, "rb") as fh:
                resp = client.speech_to_text.transcribe(
                    file=fh,
                    model=MODEL_SAARAS_V4,
                    mode=chosen_mode,
                    language_code=chosen_lang,
                )
            return {
                "transcript": (resp.transcript or "").strip(),
                "language_code": (resp.language_code or "").strip(),
                "request_id": (resp.request_id or "").strip(),
                "method": "rest",
            }
        except ApiError as api_err:
            status_code = getattr(api_err, "status_code", None)
            msg = str(getattr(api_err, "body", "") or api_err).lower()
            if status_code == 400 and ("30" in msg or "duration" in msg or "longer" in msg):
                return _transcribe_batch(
                    audio_path, chosen_lang, chosen_mode, with_diarization=with_diarization
                )
            raise
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Saaras Speech-to-Text") from exc
