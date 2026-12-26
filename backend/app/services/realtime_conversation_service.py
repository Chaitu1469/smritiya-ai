import base64
import io
import json
import re
import time
import uuid
import wave
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Coroutine, Optional

from sarvamai.types import (
    ConfigureConnection,
    ConfigureConnectionData,
    FlushSignal,
    SendText,
    SendTextData,
    VoiceCloningConfigureConnection,
    VoiceCloningConfigureConnectionData,
    VoiceCloningSendText,
    VoiceCloningSendTextData,
)

from ..config import get_settings
from ..database import get_db
from .memory_retrieval_service import (
    build_companion_system_prompt,
    retrieve_companion_memories_scored,
)
from .sarvam_client import format_sarvam_api_error, get_async_sarvam_client
from .voice_bridge_service import DEFAULT_BULBUL_SPEAKER_BY_LANG

SUPPORTED_SPEECH_LANGS = {
    "as-IN", "bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN",
    "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN",
}

RESPONSE_LENGTH_TOKENS = {
    "concise": 180,
    "balanced": 360,
    "detailed": 640,
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log_api_usage(
    service_key: str,
    model: str,
    operation: str,
    companion_id: str,
    conversation_id: str,
    tokens_used: int = 0,
    chars_used: int = 0,
    latency_ms: Optional[float] = None,
    success: bool = True,
    error_message: str = "",
) -> None:
    try:
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO api_usage_records (
                    id, service_key, model, operation, companion_id, conversation_id,
                    tokens_used, chars_used, latency_ms, success, error_message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    service_key,
                    model,
                    operation,
                    companion_id,
                    conversation_id,
                    int(tokens_used),
                    int(chars_used),
                    latency_ms,
                    1 if success else 0,
                    error_message[:500],
                    now_iso(),
                ),
            )
    except Exception:
        pass


def pcm16_to_wav_bytes(pcm_bytes: bytes, sample_rate: int = 22050) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


def _detect_unknown_acknowledgment(text: str) -> bool:
    low = (text or "").lower()
    cues = (
        "not recorded",
        "haven't recorded",
        "have not recorded",
        "don't have that memory",
        "do not have that memory",
        "isn't saved",
        "wasn't shared",
        "not mentioned in the saved",
        "don't know that detail",
    )
    return any(c in low for c in cues)


async def _synthesize_cloned_ws_turn(
    text: str,
    sarvam_voice_id: str,
    target_language: str,
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> tuple[bytes, int]:
    """
    Stream synthesized audio using the saved voice_id over wss://api.sarvam.ai/voices/clone/ws.
    Never substitutes a non-cloned Bulbul voice.
    """
    settings = get_settings()
    if not settings.content_studio_enabled or not settings.voice_cloning_enabled:
        raise RuntimeError("Content Studio voice cloning is disabled in server configuration.")
    if not sarvam_voice_id:
        raise RuntimeError("Active Sarvam voice_id is missing for this companion profile.")

    chosen_lang = target_language if target_language in SUPPORTED_SPEECH_LANGS else "en-IN"
    pcm_buffer = bytearray()
    sample_rate = 22050

    try:
        client = get_async_sarvam_client()
        async with client.voice_cloning_streaming.connect(send_completion_event="true") as vc_ws:
            await vc_ws.configure(
                VoiceCloningConfigureConnection(
                    data=VoiceCloningConfigureConnectionData(
                        voice_id=sarvam_voice_id,
                        target_language_code=chosen_lang,
                        output_audio_codec="linear16",
                        speech_sample_rate=sample_rate,
                        enable_pretts=True,
                        min_buffer_size=30,
                    )
                )
            )
            # Push sentences in clean <=2000 char segments
            cleaned = re.sub(r"\s+", " ", (text or "").strip())
            for start in range(0, len(cleaned), 2000):
                segment = cleaned[start : start + 2000]
                if segment:
                    await vc_ws.convert(VoiceCloningSendText(data=VoiceCloningSendTextData(text=segment)))
            await vc_ws.flush(FlushSignal())

            while True:
                msg = await vc_ws.recv()
                msg_type = getattr(msg, "type", None) or (msg.get("type") if isinstance(msg, dict) else None)
                if msg_type == "audio":
                    data = getattr(msg, "data", None) or (msg.get("data") if isinstance(msg, dict) else None)
                    audio_b64 = getattr(data, "audio", None) or (data.get("audio") if isinstance(data, dict) else None)
                    if audio_b64:
                        pcm_chunk = base64.b64decode(audio_b64)
                        pcm_buffer.extend(pcm_chunk)
                        if on_audio_chunk:
                            await on_audio_chunk(audio_b64, sample_rate, "content-studio-ivc")
                elif msg_type == "event":
                    data = getattr(msg, "data", None) or (msg.get("data") if isinstance(msg, dict) else None)
                    ev = getattr(data, "event_type", None) or (data.get("event_type") if isinstance(data, dict) else None)
                    if ev == "final":
                        break
                elif msg_type == "error":
                    data = getattr(msg, "data", None) or (msg.get("data") if isinstance(msg, dict) else None)
                    err_msg = getattr(data, "message", None) or str(data)
                    raise RuntimeError(f"Cloned voice streaming error: {err_msg}")
    except Exception as exc:
        raise format_sarvam_api_error(exc, "Sarvam Cloned Voice WebSocket (/voices/clone/ws)") from exc

    return pcm16_to_wav_bytes(bytes(pcm_buffer), sample_rate=sample_rate), sample_rate


async def _synthesize_bulbul_ws_turn(
    text: str,
    target_language: str,
    speaker: str = "",
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> tuple[bytes, int, str]:
    chosen_lang = target_language if target_language in SUPPORTED_SPEECH_LANGS else "en-IN"
    chosen_speaker = (speaker or DEFAULT_BULBUL_SPEAKER_BY_LANG.get(chosen_lang, "shubh")).lower()
    model = "bulbul:v4-flash" if "_" in chosen_speaker else "bulbul:v3"
    sample_rate = 22050
    pcm_buffer = bytearray()

    try:
        client = get_async_sarvam_client()
        async with client.text_to_speech_streaming.connect(model=model, send_completion_event="true") as tts_ws:
            await tts_ws.configure(
                ConfigureConnection(
                    data=ConfigureConnectionData(
                        language_code=chosen_lang,
                        speaker=chosen_speaker,
                        speech_sample_rate=sample_rate,
                        output_audio_codec="linear16",
                        enable_preprocessing=True,
                        min_buffer_size=30,
                    )
                )
            )
            cleaned = re.sub(r"\s+", " ", (text or "").strip())
            for start in range(0, len(cleaned), 2000):
                segment = cleaned[start : start + 2000]
                if segment:
                    await tts_ws.convert(SendText(data=SendTextData(text=segment)))
            await tts_ws.flush(FlushSignal())

            while True:
                msg = await tts_ws.recv()
                msg_type = getattr(msg, "type", None) or (msg.get("type") if isinstance(msg, dict) else None)
                if msg_type == "audio":
                    data = getattr(msg, "data", None) or (msg.get("data") if isinstance(msg, dict) else None)
                    audio_b64 = getattr(data, "audio", None) or (data.get("audio") if isinstance(data, dict) else None)
                    if audio_b64:
                        pcm_chunk = base64.b64decode(audio_b64)
                        pcm_buffer.extend(pcm_chunk)
                        if on_audio_chunk:
                            await on_audio_chunk(audio_b64, sample_rate, model)
                elif msg_type == "event":
                    data = getattr(msg, "data", None) or (msg.get("data") if isinstance(msg, dict) else None)
                    ev = getattr(data, "event_type", None) or (data.get("event_type") if isinstance(data, dict) else None)
                    if ev == "final":
                        break
                elif msg_type == "error":
                    data = getattr(msg, "data", None) or (msg.get("data") if isinstance(msg, dict) else None)
                    err_msg = getattr(data, "message", None) or str(data)
                    raise RuntimeError(f"Bulbul streaming error: {err_msg}")
    except Exception as exc:
        raise format_sarvam_api_error(exc, f"Sarvam Bulbul Streaming ({model})") from exc

    return pcm16_to_wav_bytes(bytes(pcm_buffer), sample_rate=sample_rate), sample_rate, model


async def generate_companion_turn(
    conversation_id: str,
    companion_id: str,
    user_text: str,
    detected_language: str,
    retain_audio: bool = True,
    retain_transcript: bool = True,
    response_length: str = "balanced",
    stt_latency_ms: Optional[float] = None,
    on_state: Optional[Callable[[str], Coroutine[Any, Any, None]]] = None,
    on_memories: Optional[Callable[[list[dict[str, Any]]], Coroutine[Any, Any, None]]] = None,
    on_text_delta: Optional[Callable[[str], Coroutine[Any, Any, None]]] = None,
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> dict[str, Any]:
    """
    Execute one faithful companion turn:
    1. Record user utterance in DB (if retain_transcript).
    2. Retrieve memories strictly for `companion_id` via FTS5 + lexical + provenance scoring.
    3. Stream reply from `sarvam-105b-conversations`.
    4. Synthesize speech via selected `voice_mode` (`cloned_voice` vs explicitly labeled `bulbul_preset`).
    5. Persist genuine per-stage measured latencies and usage telemetry.
    """
    settings = get_settings()
    turn_t0 = time.perf_counter()
    clean_user = (user_text or "").strip()
    if not clean_user:
        raise ValueError("Empty user utterance.")

    if on_state:
        await on_state("retrieving_memories")

    with get_db() as conn:
        companion, retrieved, ret_metrics = retrieve_companion_memories_scored(
            conn, companion_id, clean_user, limit=8
        )
        voice_profile = None
        if companion.get("voice_profile_id"):
            vp = conn.execute(
                "SELECT * FROM voice_profiles WHERE id = ?", (companion["voice_profile_id"],)
            ).fetchone()
            if vp:
                voice_profile = dict(vp)

        # Load recent 8 turns of THIS conversation only to preserve context without wasting tokens
        recent_rows = conn.execute(
            """
            SELECT speaker_role, text, turn_index
            FROM conversation_turns
            WHERE conversation_id = ?
            ORDER BY turn_index DESC
            LIMIT 8
            """,
            (conversation_id,),
        ).fetchall()
        next_idx = (recent_rows[0]["turn_index"] + 1) if recent_rows else 0

        user_turn_id = str(uuid.uuid4())
        user_created_at = now_iso()
        if retain_transcript:
            conn.execute(
                """
                INSERT INTO conversation_turns (
                    id, conversation_id, companion_id, turn_index, speaker_role,
                    text, detected_language, audio_path, audio_provider, is_ai_generated,
                    stt_latency_ms, retrieval_ms, created_at
                ) VALUES (?, ?, ?, ?, 'user', ?, ?, '', 'user_mic', 0, ?, ?, ?)
                """,
                (
                    user_turn_id,
                    conversation_id,
                    companion_id,
                    next_idx,
                    clean_user,
                    detected_language,
                    stt_latency_ms,
                    ret_metrics["retrieval_ms"],
                    user_created_at,
                ),
            )

    if on_memories:
        await on_memories(
            [
                {
                    "id": item["id"],
                    "title": item["title"],
                    "category": item["category"],
                    "provenance": item["provenance_label"],
                }
                for item in retrieved
            ]
        )

    target_lang = (
        detected_language
        if detected_language in SUPPORTED_SPEECH_LANGS
        else (companion.get("preferred_language") or "en-IN")
    )
    if target_lang not in SUPPORTED_SPEECH_LANGS:
        target_lang = "en-IN"

    system_prompt = build_companion_system_prompt(
        companion,
        retrieved,
        target_lang,
        response_length=response_length,
        evidence_sufficient=bool(ret_metrics["evidence_sufficient"]),
    )
    chat_messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for r in reversed(recent_rows):
        role = "user" if r["speaker_role"] == "user" else "assistant"
        chat_messages.append({"role": role, "content": r["text"]})
    chat_messages.append({"role": "user", "content": clean_user})

    if on_state:
        await on_state("generating_response")

    reply_chunks: list[str] = []
    usage_tokens = 0
    llm_t0 = time.perf_counter()
    llm_first_token_ms: Optional[float] = None
    max_tok = RESPONSE_LENGTH_TOKENS.get(response_length, 360)
    conv_model = settings.conversation_model or "sarvam-105b-conversations"
    try:
        async_client = get_async_sarvam_client()
        stream = await async_client.chat.completions_v2(
            model=conv_model,
            messages=chat_messages,
            temperature=0.55,
            max_tokens=max_tok,
            stream=True,
        )
        async for chunk in stream:
            choices = getattr(chunk, "choices", None) or []
            if choices:
                delta = getattr(choices[0], "delta", None)
                piece = getattr(delta, "content", None) or ""
                if piece:
                    if llm_first_token_ms is None:
                        llm_first_token_ms = round((time.perf_counter() - llm_t0) * 1000, 1)
                    reply_chunks.append(piece)
                    if on_text_delta:
                        await on_text_delta(piece)
            usage = getattr(chunk, "usage", None)
            if usage and getattr(usage, "total_tokens", None):
                usage_tokens = int(usage.total_tokens)
    except Exception as exc:
        err = format_sarvam_api_error(exc, "Sarvam 105B Conversations")
        _log_api_usage(
            "sarvam_105b",
            conv_model,
            "chat.completions_v2",
            companion_id,
            conversation_id,
            latency_ms=round((time.perf_counter() - llm_t0) * 1000, 1),
            success=False,
            error_message=str(err),
        )
        raise err from exc

    reply_text = "".join(reply_chunks).strip()
    if not reply_text:
        raise RuntimeError("Sarvam 105B Conversations returned an empty response.")

    if not usage_tokens:
        usage_tokens = max(1, (len(system_prompt) + len(clean_user) + len(reply_text)) // 4)

    _log_api_usage(
        "sarvam_105b",
        conv_model,
        "chat.completions_v2",
        companion_id,
        conversation_id,
        tokens_used=usage_tokens,
        latency_ms=round((time.perf_counter() - llm_t0) * 1000, 1),
        success=True,
    )

    # Synthesize speech strictly following companion voice configuration
    voice_mode = companion.get("voice_mode") or "cloned_voice"
    audio_provider = "none"
    wav_bytes = b""
    tts_t0 = time.perf_counter()
    first_audio_ms: Optional[float] = None

    async def _wrapped_audio_chunk(b64: str, sr: int, prov: str) -> None:
        nonlocal first_audio_ms
        if first_audio_ms is None:
            first_audio_ms = round((time.perf_counter() - tts_t0) * 1000, 1)
        if on_audio_chunk:
            await on_audio_chunk(b64, sr, prov)

    if voice_mode == "cloned_voice":
        if not voice_profile or not (voice_profile.get("consent_granted") and voice_profile.get("consent_rights_confirmed")):
            raise RuntimeError(
                f"Cannot generate cloned speech: no consented voice profile is linked to {companion['name']}. "
                "Complete voice cloning consent or switch voice mode to Bulbul Preset in Companion Settings."
            )
        if voice_profile.get("status") != "active" or not voice_profile.get("sarvam_voice_id"):
            raise RuntimeError(
                f"{companion['name']}'s voice clone is not yet active in Sarvam ({voice_profile.get('status')}). "
                "Register the reference clip with Sarvam Content Studio first (never silently falling back to a generic voice)."
            )
        if on_state:
            await on_state("generating_cloned_speech")
        try:
            wav_bytes, _sr = await _synthesize_cloned_ws_turn(
                text=reply_text,
                sarvam_voice_id=voice_profile["sarvam_voice_id"],
                target_language=target_lang,
                on_audio_chunk=_wrapped_audio_chunk,
            )
        except Exception as tts_exc:
            _log_api_usage(
                "content_studio_ivc",
                "voice-cloning-ws",
                "voices/clone/ws",
                companion_id,
                conversation_id,
                chars_used=len(reply_text),
                latency_ms=round((time.perf_counter() - tts_t0) * 1000, 1),
                success=False,
                error_message=str(tts_exc),
            )
            raise
        audio_provider = "content-studio-ivc"
        _log_api_usage(
            "content_studio_ivc",
            "voice-cloning-ws",
            "voices/clone/ws",
            companion_id,
            conversation_id,
            chars_used=len(reply_text),
            latency_ms=round((time.perf_counter() - tts_t0) * 1000, 1),
            success=True,
        )
    elif voice_mode == "bulbul_preset":
        if on_state:
            await on_state("generating_cloned_speech")
        try:
            wav_bytes, _sr, audio_provider = await _synthesize_bulbul_ws_turn(
                text=reply_text,
                target_language=target_lang,
                speaker=companion.get("bulbul_speaker") or "",
                on_audio_chunk=_wrapped_audio_chunk,
            )
        except Exception as tts_exc:
            _log_api_usage(
                "bulbul_tts",
                "bulbul-ws",
                "text-to-speech/ws",
                companion_id,
                conversation_id,
                chars_used=len(reply_text),
                latency_ms=round((time.perf_counter() - tts_t0) * 1000, 1),
                success=False,
                error_message=str(tts_exc),
            )
            raise
        _log_api_usage(
            "bulbul_tts",
            audio_provider,
            "text-to-speech/ws",
            companion_id,
            conversation_id,
            chars_used=len(reply_text),
            latency_ms=round((time.perf_counter() - tts_t0) * 1000, 1),
            success=True,
        )
    else:
        audio_provider = "none"

    assistant_turn_id = str(uuid.uuid4())
    assistant_created_at = now_iso()
    saved_audio_path = ""
    if retain_audio and wav_bytes:
        settings.conversation_audio_dir.mkdir(parents=True, exist_ok=True)
        out_path = settings.conversation_audio_dir / f"{assistant_turn_id}.wav"
        out_path.write_bytes(wav_bytes)
        saved_audio_path = str(out_path)

    total_turn_ms = round((time.perf_counter() - turn_t0) * 1000, 1)
    mem_ids = [m["id"] for m in retrieved]
    unknown_ack = _detect_unknown_acknowledgment(reply_text)
    assistant_turn_idx = next_idx + (1 if retain_transcript else 0)

    with get_db() as conn:
        if retain_transcript:
            conn.execute(
                """
                INSERT INTO conversation_turns (
                    id, conversation_id, companion_id, turn_index, speaker_role,
                    text, detected_language, audio_path, audio_provider, is_ai_generated,
                    retrieved_memory_ids_json, unknown_acknowledged,
                    stt_latency_ms, retrieval_ms, llm_first_token_ms, first_audio_ms,
                    total_turn_ms, evidence_score, evidence_sufficient, created_at
                ) VALUES (?, ?, ?, ?, 'companion', ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    assistant_turn_id,
                    conversation_id,
                    companion_id,
                    assistant_turn_idx,
                    reply_text,
                    target_lang,
                    saved_audio_path,
                    audio_provider,
                    json.dumps(mem_ids),
                    1 if unknown_ack else 0,
                    stt_latency_ms,
                    ret_metrics["retrieval_ms"],
                    llm_first_token_ms,
                    first_audio_ms,
                    total_turn_ms,
                    ret_metrics["evidence_score"],
                    1 if ret_metrics["evidence_sufficient"] else 0,
                    assistant_created_at,
                ),
            )
        conn.execute(
            """
            UPDATE conversations
            SET usage_chars_tts = usage_chars_tts + ?, usage_tokens_llm = usage_tokens_llm + ?
            WHERE id = ?
            """,
            (len(reply_text) if wav_bytes else 0, usage_tokens, conversation_id),
        )
        conn.execute(
            "UPDATE companions SET last_conversation_at = ?, updated_at = ? WHERE id = ?",
            (assistant_created_at, assistant_created_at, companion_id),
        )

    measured_metrics = {
        "stt_latency_ms": stt_latency_ms,
        "retrieval_ms": ret_metrics["retrieval_ms"],
        "llm_first_token_ms": llm_first_token_ms,
        "first_audio_ms": first_audio_ms,
        "total_turn_ms": total_turn_ms,
        "evidence_score": ret_metrics["evidence_score"],
        "evidence_sufficient": ret_metrics["evidence_sufficient"],
    }

    return {
        "user_turn_id": user_turn_id,
        "metrics": measured_metrics,
        "assistant_turn": {
            "id": assistant_turn_id,
            "conversation_id": conversation_id,
            "companion_id": companion_id,
            "turn_index": assistant_turn_idx,
            "speaker_role": "companion",
            "text": reply_text,
            "detected_language": target_lang,
            "audio_url": (
                f"/api/conversations/{conversation_id}/turns/{assistant_turn_id}/audio"
                if saved_audio_path
                else None
            ),
            "audio_provider": audio_provider,
            "is_ai_generated": True,
            "retrieved_memory_ids": mem_ids,
            "unknown_acknowledged": unknown_ack,
            "promoted_fact_id": "",
            **measured_metrics,
            "created_at": assistant_created_at,
        },
        "usage": {
            "tts_chars": len(reply_text) if wav_bytes else 0,
            "llm_tokens": usage_tokens,
        },
    }
