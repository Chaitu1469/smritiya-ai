import asyncio
import base64
import contextlib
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
    FlushSignal,
    VoiceCloningConfigureConnection,
    VoiceCloningConfigureConnectionData,
    VoiceCloningSendText,
    VoiceCloningSendTextData,
)

from ..config import get_settings
from ..database import get_db
from .language_registry import (
    VOICE_CLONING_12_CODES,
    canonical_language_code,
    is_supported_for,
    normalize_for_service,
)
from .memory_retrieval_service import (
    build_companion_system_prompt,
    retrieve_companion_memories_scored,
)
from .model_registry import (
    MODEL_BULBUL_V3,
    MODEL_BULBUL_V4_FLASH,
    MODEL_SARVAM_TRANSLATE_V1,
    route_conversation_pipeline,
)
from .sarvam_advanced_services import translate_text_with_sarvam
from .sarvam_client import format_sarvam_api_error, get_async_sarvam_client
from .voice_bridge_service import DEFAULT_BULBUL_SPEAKER_BY_LANG
from .voice_cloning_service import resolve_voice_route

SUPPORTED_SPEECH_LANGS = VOICE_CLONING_12_CODES


def normalize_tts_language(language_code: str, fallback: str = "en-IN") -> str:
    """Map Saaras codes (`or-IN`) to Sarvam Voice Cloning / Bulbul codes (`od-IN`)."""
    canon = canonical_language_code(language_code)
    if canon in SUPPORTED_SPEECH_LANGS:
        return normalize_for_service(canon, "voice_cloning")
    fb = canonical_language_code(fallback)
    return normalize_for_service(fb, "voice_cloning") if fb in SUPPORTED_SPEECH_LANGS else "en-IN"

RESPONSE_LENGTH_TOKENS = {
    "concise": 180,
    "balanced": 360,
    "detailed": 640,
}

SENTENCE_END_RE = re.compile(r"([.!?।॥\n]+(?:\s+|$))")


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


async def _stream_cloned_tts_from_queue(
    phrase_queue: "asyncio.Queue[Optional[str]]",
    sarvam_voice_id: str,
    target_language: str,
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> tuple[bytes, int]:
    """
    Open wss://api.sarvam.ai/voices/clone/ws once and send text phrases incrementally
    from `phrase_queue` as LLM sentences arrive, minimizing first-audio latency.
    Never substitutes a non-cloned Bulbul preset voice.
    """
    settings = get_settings()
    if not settings.content_studio_enabled or not settings.voice_cloning_enabled:
        raise RuntimeError("Content Studio voice cloning is disabled in server configuration.")
    if not sarvam_voice_id:
        raise RuntimeError("Active Sarvam voice_id is missing for this companion profile.")

    chosen_lang = normalize_tts_language(target_language)
    pcm_buffer = bytearray()
    sample_rate = 22050
    emitted_any_chunk = False
    checked_wav_header = False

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

            async def _sender() -> bool:
                sent_any = False
                while True:
                    phrase = await phrase_queue.get()
                    if phrase is None:
                        break
                    cleaned = re.sub(r"\s+", " ", phrase).strip()
                    for start in range(0, len(cleaned), 2000):
                        segment = cleaned[start : start + 2000]
                        if segment:
                            await vc_ws.convert(
                                VoiceCloningSendText(data=VoiceCloningSendTextData(text=segment))
                            )
                            sent_any = True
                if sent_any:
                    await vc_ws.flush(FlushSignal())
                return sent_any

            sender_task = asyncio.create_task(_sender())
            try:
                while True:
                    if sender_task.done():
                        exc = sender_task.exception()
                        if exc:
                            raise exc
                        if not sender_task.result():
                            break
                    recv_timeout = 4.0 if (sender_task.done() and len(pcm_buffer) > 0) else 15.0
                    try:
                        msg = await asyncio.wait_for(vc_ws.recv(), timeout=recv_timeout)
                    except asyncio.TimeoutError:
                        # Sarvam /voices/clone/ws sometimes omits event="final" after multi-sentence flush;
                        # once all text is flushed and audio chunks stopped arriving, finish cleanly.
                        if sender_task.done() and len(pcm_buffer) > 0:
                            break
                        raise
                    msg_type = getattr(msg, "type", None) or (
                        msg.get("type") if isinstance(msg, dict) else None
                    )
                    if msg_type == "audio":
                        data = getattr(msg, "data", None) or (
                            msg.get("data") if isinstance(msg, dict) else None
                        )
                        audio_b64 = getattr(data, "audio", None) or (
                            data.get("audio") if isinstance(data, dict) else None
                        )
                        if audio_b64:
                            raw_bytes = base64.b64decode(audio_b64)
                            if not checked_wav_header:
                                checked_wav_header = True
                                if raw_bytes.startswith(b"RIFF") and len(raw_bytes) > 44:
                                    raw_bytes = raw_bytes[44:]
                                    audio_b64 = base64.b64encode(raw_bytes).decode("ascii")
                            if raw_bytes:
                                pcm_buffer.extend(raw_bytes)
                                emitted_any_chunk = True
                                if on_audio_chunk:
                                    await on_audio_chunk(audio_b64, sample_rate, "content-studio-ivc")
                    elif msg_type == "event":
                        data = getattr(msg, "data", None) or (
                            msg.get("data") if isinstance(msg, dict) else None
                        )
                        ev = getattr(data, "event_type", None) or (
                            data.get("event_type") if isinstance(data, dict) else None
                        )
                        if ev == "final":
                            break
                    elif msg_type == "error":
                        data = getattr(msg, "data", None) or (
                            msg.get("data") if isinstance(msg, dict) else None
                        )
                        err_msg = getattr(data, "message", None) or str(data)
                        raise RuntimeError(f"Cloned voice streaming error: {err_msg}")
            finally:
                if not sender_task.done():
                    sender_task.cancel()
                    with contextlib.suppress(asyncio.CancelledError, Exception):
                        await sender_task
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        if not emitted_any_chunk or not pcm_buffer:
            raise format_sarvam_api_error(exc, "Sarvam Cloned Voice WebSocket (/voices/clone/ws)") from exc

    return pcm16_to_wav_bytes(bytes(pcm_buffer), sample_rate=sample_rate), sample_rate


async def _synthesize_cloned_tts_rest_fallback(
    text: str,
    sarvam_voice_id: str,
    target_language: str,
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> tuple[bytes, int]:
    """
    Authorized fallback via POST /voices/clone using the exact same cloned `voice_id`
    when the beta WebSocket endpoint drops or times out before emitting audio.
    Never substitutes a preset Bulbul voice.
    """
    chosen_lang = normalize_tts_language(target_language)
    sample_rate = 22050
    pcm_buffer = bytearray()
    clean_text = re.sub(r"\s+", " ", text or "").strip()
    if not clean_text:
        return b"", sample_rate

    client = get_async_sarvam_client()
    # Chunk under 900 chars at sentence/word boundaries
    segments: list[str] = []
    remaining = clean_text
    while remaining:
        if len(remaining) <= 900:
            segments.append(remaining)
            break
        split_at = max(remaining.rfind(". ", 0, 900), remaining.rfind("? ", 0, 900), remaining.rfind("! ", 0, 900))
        if split_at < 200:
            split_at = remaining.rfind(" ", 0, 900)
        if split_at <= 0:
            split_at = 900
        else:
            split_at += 1
        segments.append(remaining[:split_at].strip())
        remaining = remaining[split_at:].strip()

    for seg in segments:
        resp = await client.voice_cloning.convert(
            voice_id=sarvam_voice_id,
            text=seg,
            language_code=chosen_lang,
            output_audio_codec="wav",
            speech_sample_rate=sample_rate,
            enable_text_normalization=True,
        )
        audio_b64 = getattr(resp, "audio_b64", None) or getattr(resp, "audio", None)
        if not audio_b64:
            continue
        wav_part = base64.b64decode(audio_b64)
        with wave.open(io.BytesIO(wav_part), "rb") as wf:
            sample_rate = wf.getframerate() or sample_rate
            pcm_part = wf.readframes(wf.getnframes())
        pcm_buffer.extend(pcm_part)
        if on_audio_chunk and pcm_part:
            for offset in range(0, len(pcm_part), 16384):
                chunk_b64 = base64.b64encode(pcm_part[offset : offset + 16384]).decode("ascii")
                await on_audio_chunk(chunk_b64, sample_rate, "content-studio-ivc-rest")

    return pcm16_to_wav_bytes(bytes(pcm_buffer), sample_rate=sample_rate), sample_rate


async def _stream_bulbul_tts_from_queue(
    phrase_queue: "asyncio.Queue[Optional[str]]",
    target_language: str,
    speaker: str = "",
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> tuple[bytes, int, str]:
    chosen_lang = normalize_for_service(target_language, "tts")
    if not chosen_lang or not is_supported_for(target_language, "bulbul"):
        raise RuntimeError(f"Bulbul TTS does not support {target_language} yet (11 languages only).")
    chosen_speaker = (speaker or DEFAULT_BULBUL_SPEAKER_BY_LANG.get(chosen_lang, "shubh")).lower()
    model = MODEL_BULBUL_V4_FLASH if "_" in chosen_speaker else MODEL_BULBUL_V3
    sample_rate = 22050
    pcm_buffer = bytearray()
    emitted_any_chunk = False

    try:
        client = get_async_sarvam_client()
        async with client.text_to_speech_streaming.connect(
            model=model, send_completion_event="true"
        ) as tts_ws:
            await tts_ws.configure(
                target_language_code=chosen_lang,
                speaker=chosen_speaker,
                speech_sample_rate=sample_rate,
                output_audio_codec="linear16",
                enable_preprocessing=True,
                min_buffer_size=30,
            )

            async def _sender() -> bool:
                sent_any = False
                while True:
                    phrase = await phrase_queue.get()
                    if phrase is None:
                        break
                    cleaned = re.sub(r"\s+", " ", phrase).strip()
                    for start in range(0, len(cleaned), 2000):
                        segment = cleaned[start : start + 2000]
                        if segment:
                            await tts_ws.convert(segment)
                            sent_any = True
                if sent_any:
                    await tts_ws.flush()
                return sent_any

            sender_task = asyncio.create_task(_sender())
            try:
                while True:
                    if sender_task.done():
                        exc = sender_task.exception()
                        if exc:
                            raise exc
                        if not sender_task.result():
                            break
                    recv_timeout = 4.0 if (sender_task.done() and len(pcm_buffer) > 0) else 15.0
                    try:
                        msg = await asyncio.wait_for(tts_ws.recv(), timeout=recv_timeout)
                    except asyncio.TimeoutError:
                        if sender_task.done() and len(pcm_buffer) > 0:
                            break
                        raise
                    msg_type = getattr(msg, "type", None) or (
                        msg.get("type") if isinstance(msg, dict) else None
                    )
                    if msg_type == "audio":
                        data = getattr(msg, "data", None) or (
                            msg.get("data") if isinstance(msg, dict) else None
                        )
                        audio_b64 = getattr(data, "audio", None) or (
                            data.get("audio") if isinstance(data, dict) else None
                        )
                        if audio_b64:
                            pcm_buffer.extend(base64.b64decode(audio_b64))
                            emitted_any_chunk = True
                            if on_audio_chunk:
                                await on_audio_chunk(audio_b64, sample_rate, model)
                    elif msg_type == "event":
                        data = getattr(msg, "data", None) or (
                            msg.get("data") if isinstance(msg, dict) else None
                        )
                        ev = getattr(data, "event_type", None) or (
                            data.get("event_type") if isinstance(data, dict) else None
                        )
                        if ev == "final":
                            break
                    elif msg_type == "error":
                        data = getattr(msg, "data", None) or (
                            msg.get("data") if isinstance(msg, dict) else None
                        )
                        err_msg = getattr(data, "message", None) or str(data)
                        raise RuntimeError(f"Bulbul streaming error: {err_msg}")
            finally:
                if not sender_task.done():
                    sender_task.cancel()
                    with contextlib.suppress(asyncio.CancelledError, Exception):
                        await sender_task
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        if not emitted_any_chunk or not pcm_buffer:
            raise format_sarvam_api_error(exc, f"Sarvam Bulbul Streaming ({model})") from exc

    return pcm16_to_wav_bytes(bytes(pcm_buffer), sample_rate=sample_rate), sample_rate, model


async def _synthesize_bulbul_tts_rest_fallback(
    text: str,
    target_language: str,
    speaker: str = "",
    model: str = "",
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> tuple[bytes, int, str]:
    """REST fallback for Bulbul TTS when WS streaming drops or serverless environment prefers HTTP."""
    chosen_lang = normalize_for_service(target_language, "tts")
    if not chosen_lang or not is_supported_for(target_language, "bulbul"):
        raise RuntimeError(f"Bulbul TTS does not support {target_language} yet.")
    chosen_speaker = (speaker or DEFAULT_BULBUL_SPEAKER_BY_LANG.get(chosen_lang, "shubh")).lower()
    chosen_model = model or (MODEL_BULBUL_V4_FLASH if "_" in chosen_speaker else MODEL_BULBUL_V3)
    sample_rate = 22050
    pcm_buffer = bytearray()
    clean_text = re.sub(r"\s+", " ", text or "").strip()
    if not clean_text:
        return b"", sample_rate, chosen_model

    client = get_async_sarvam_client()
    segments: list[str] = []
    remaining = clean_text
    while remaining:
        if len(remaining) <= 1800:
            segments.append(remaining)
            break
        split_at = max(remaining.rfind(". ", 0, 1800), remaining.rfind("? ", 0, 1800), remaining.rfind("! ", 0, 1800))
        if split_at < 200:
            split_at = remaining.rfind(" ", 0, 1800)
        if split_at <= 0:
            split_at = 1800
        else:
            split_at += 1
        segments.append(remaining[:split_at].strip())
        remaining = remaining[split_at:].strip()

    for seg in segments:
        resp = await client.text_to_speech.convert(
            text=seg,
            language_code=chosen_lang,
            model=chosen_model,
            speaker=chosen_speaker,
            output_audio_codec="wav",
            speech_sample_rate=sample_rate,
            enable_preprocessing=True,
        )
        if not getattr(resp, "audios", None):
            continue
        wav_part = base64.b64decode(resp.audios[0])
        with wave.open(io.BytesIO(wav_part), "rb") as wf:
            sample_rate = wf.getframerate() or sample_rate
            pcm_part = wf.readframes(wf.getnframes())
        pcm_buffer.extend(pcm_part)
        if on_audio_chunk and pcm_part:
            for offset in range(0, len(pcm_part), 16384):
                chunk_b64 = base64.b64encode(pcm_part[offset : offset + 16384]).decode("ascii")
                await on_audio_chunk(chunk_b64, sample_rate, chosen_model)

    return pcm16_to_wav_bytes(bytes(pcm_buffer), sample_rate=sample_rate), sample_rate, chosen_model


def _pop_complete_phrases(buffer: str) -> tuple[list[str], str]:
    """Split completed sentences or comma-separated clauses once long enough for low-latency TTS."""
    phrases: list[str] = []
    remaining = buffer
    while True:
        match = SENTENCE_END_RE.search(remaining)
        if match:
            end_idx = match.end()
            segment = remaining[:end_idx].strip()
            if segment:
                phrases.append(segment)
            remaining = remaining[end_idx:]
            continue
        if len(remaining) >= 120:
            clause_idx = remaining.rfind(", ")
            if clause_idx >= 40:
                phrases.append(remaining[: clause_idx + 1].strip())
                remaining = remaining[clause_idx + 1 :].lstrip()
                continue
        break
    return phrases, remaining


async def generate_companion_turn(
    conversation_id: str,
    companion_id: str,
    user_text: str,
    detected_language: str,
    retain_audio: bool = True,
    retain_transcript: bool = True,
    response_length: str = "balanced",
    output_language: Optional[str] = None,
    requested_model: Optional[str] = None,
    use_semantic_embeddings: bool = True,
    stt_latency_ms: Optional[float] = None,
    on_state: Optional[Callable[[str], Coroutine[Any, Any, None]]] = None,
    on_memories: Optional[Callable[[list[dict[str, Any]]], Coroutine[Any, Any, None]]] = None,
    on_text_delta: Optional[Callable[[str], Coroutine[Any, Any, None]]] = None,
    on_audio_chunk: Optional[Callable[[str, int, str], Coroutine[Any, Any, None]]] = None,
) -> dict[str, Any]:
    """
    Execute one faithful, pipelined companion turn:
    1. Retrieve memories strictly for `companion_id` via FTS5 + lexical + provenance scoring.
    2. Stream reply from `sarvam-105b-conversations` concurrently with TTS synthesis:
       completed phrases enter the open Sarvam TTS WebSocket immediately without waiting for LLM completion.
    3. Enforce voice consent & never silently fall back from a cloned voice to Bulbul preset.
    4. Measure independent stage latencies (STT, Retrieval, LLM 1st token, First Audio, Total).
    """
    settings = get_settings()
    turn_t0 = time.perf_counter()
    clean_user = (user_text or "").strip()
    if not clean_user:
        raise ValueError("Empty user utterance.")

    if on_state:
        await on_state("retrieving_memories")

    def _retrieve_sync():
        with get_db() as conn:
            comp, ret, r_metrics = retrieve_companion_memories_scored(
                conn,
                companion_id,
                clean_user,
                limit=8,
                use_semantic_embeddings=use_semantic_embeddings,
            )
            vp_dict = None
            if comp.get("voice_profile_id"):
                vp = conn.execute(
                    "SELECT * FROM voice_profiles WHERE id = ?", (comp["voice_profile_id"],)
                ).fetchone()
                if vp:
                    candidate_vp = dict(vp)
                    linked_cid = (candidate_vp.get("companion_id") or "").strip()
                    if linked_cid and linked_cid != companion_id:
                        raise RuntimeError(
                            "Voice isolation check failed: linked voice profile belongs to a different family member."
                        )
                    vp_dict = candidate_vp

            r_rows = conn.execute(
                """
                SELECT speaker_role, text, turn_index
                FROM conversation_turns
                WHERE conversation_id = ?
                ORDER BY turn_index DESC
                LIMIT 8
                """,
                (conversation_id,),
            ).fetchall()
            n_idx = (r_rows[0]["turn_index"] + 1) if r_rows else 0

            u_turn_id = str(uuid.uuid4())
            u_created_at = now_iso()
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
                        u_turn_id,
                        conversation_id,
                        companion_id,
                        n_idx,
                        clean_user,
                        detected_language,
                        stt_latency_ms,
                        r_metrics["retrieval_ms"],
                        u_created_at,
                    ),
                )
            return comp, ret, r_metrics, vp_dict, [dict(x) for x in r_rows], n_idx, u_turn_id

    companion, retrieved, ret_metrics, voice_profile, recent_rows, next_idx, user_turn_id = (
        await asyncio.to_thread(_retrieve_sync)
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

    in_lang = canonical_language_code(detected_language or companion.get("preferred_language") or "en-IN")
    desired_out_lang = canonical_language_code(output_language or in_lang or companion.get("preferred_language") or "en-IN")
    voice_route = resolve_voice_route(companion, voice_profile, desired_out_lang)
    effective_voice_mode = (
        "cloned_voice" if voice_route["mode"] == "CLONED" else ("bulbul_preset" if voice_route["mode"] == "STANDARD" else "text_only")
    )
    routing = route_conversation_pipeline(
        input_language=in_lang,
        output_language=desired_out_lang,
        voice_mode=effective_voice_mode if effective_voice_mode != "text_only" else "bulbul_preset",
        complexity=response_length,
        requested_model=requested_model,
    )
    target_lang = routing["output_language"]
    std_voice_info = voice_route["standard_voice"]
    fallback_used = False
    voice_mode_used = voice_route["mode"]

    # Fail fast only if SARVAM_API_KEY is missing — never hard-fail a whole turn just because cloning isn't active
    async_client = get_async_sarvam_client()
    voice_mode = effective_voice_mode
    if (companion.get("voice_mode") or "") == "cloned_voice" and voice_route["mode"] == "STANDARD":
        fallback_used = True

    llm_user_text = clean_user
    if routing["needs_input_pivot"]:
        try:
            pivoted_in = await asyncio.to_thread(
                translate_text_with_sarvam,
                clean_user,
                in_lang,
                "en-IN",
                model=MODEL_SARVAM_TRANSLATE_V1,
                mode="formal",
            )
            if pivoted_in.get("translated_text"):
                llm_user_text = pivoted_in["translated_text"]
        except Exception as exc:
            raise format_sarvam_api_error(exc, f"Sarvam Translate input pivot ({in_lang} -> en-IN)") from exc

    system_prompt = build_companion_system_prompt(
        companion,
        retrieved,
        routing["llm_language"],
        response_length=response_length,
        evidence_sufficient=bool(ret_metrics["evidence_sufficient"]),
    )
    chat_messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for r in reversed(recent_rows):
        role = "user" if r["speaker_role"] == "user" else "assistant"
        chat_messages.append({"role": role, "content": r["text"]})
    chat_messages.append({"role": "user", "content": llm_user_text})

    if on_state:
        await on_state("generating_response")

    reply_chunks: list[str] = []
    usage_tokens = 0
    llm_t0 = time.perf_counter()
    llm_first_token_ms: Optional[float] = None
    first_audio_ms: Optional[float] = None
    audio_provider = "none" if routing["tts_supported"] else "text_only"
    wav_bytes = b""
    max_tok = RESPONSE_LENGTH_TOKENS.get(response_length, 360)
    conv_model = routing["llm_model"]

    phrase_queue: asyncio.Queue[Optional[str]] = asyncio.Queue()
    tts_task: Optional[asyncio.Task] = None
    tts_started_at: Optional[float] = None

    async def _wrapped_audio_chunk(b64: str, sr: int, prov: str) -> None:
        nonlocal first_audio_ms
        if first_audio_ms is None:
            ref_t = tts_started_at or llm_t0
            first_audio_ms = round((time.perf_counter() - ref_t) * 1000, 1)
        if on_audio_chunk:
            await on_audio_chunk(b64, sr, prov)

    def _start_tts_pipeline_if_needed() -> None:
        nonlocal tts_task, tts_started_at
        if (
            tts_task is not None
            or not routing["tts_supported"]
            or routing["needs_output_pivot"]
            or voice_mode not in ("cloned_voice", "bulbul_preset")
        ):
            return
        tts_started_at = time.perf_counter()
        if voice_mode == "cloned_voice" and voice_profile is not None:
            tts_task = asyncio.create_task(
                _stream_cloned_tts_from_queue(
                    phrase_queue=phrase_queue,
                    sarvam_voice_id=voice_profile["sarvam_voice_id"],
                    target_language=target_lang,
                    on_audio_chunk=_wrapped_audio_chunk,
                )
            )
        elif voice_mode == "bulbul_preset":
            tts_task = asyncio.create_task(
                _stream_bulbul_tts_from_queue(
                    phrase_queue=phrase_queue,
                    target_language=target_lang,
                    speaker=std_voice_info.get("voice_id") or companion.get("bulbul_speaker") or "",
                    on_audio_chunk=_wrapped_audio_chunk,
                )
            )

    phrase_buffer = ""
    try:
        stream = await async_client.chat.completions_v2(
            model=conv_model,
            messages=chat_messages,
            temperature=0.55,
            max_tokens=max_tok,
            stream=True,
        )
        # Begin opening TTS WebSocket as soon as key+consent are valid so WS handshake overlaps LLM TTFT
        _start_tts_pipeline_if_needed()

        async for chunk in stream:
            choices = getattr(chunk, "choices", None) or []
            if choices:
                delta = getattr(choices[0], "delta", None)
                piece = getattr(delta, "content", None) or ""
                if piece:
                    if llm_first_token_ms is None:
                        llm_first_token_ms = round((time.perf_counter() - llm_t0) * 1000, 1)
                    reply_chunks.append(piece)
                    phrase_buffer += piece
                    if on_text_delta and not routing["needs_output_pivot"]:
                        await on_text_delta(piece)

                    if not routing["needs_output_pivot"]:
                        ready_phrases, phrase_buffer = _pop_complete_phrases(phrase_buffer)
                        for phrase in ready_phrases:
                            await phrase_queue.put(phrase)
            usage = getattr(chunk, "usage", None)
            if usage and getattr(usage, "total_tokens", None):
                usage_tokens = int(usage.total_tokens)
    except asyncio.CancelledError:
        if tts_task and not tts_task.done():
            tts_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await tts_task
        raise
    except Exception as exc:
        if tts_task and not tts_task.done():
            tts_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await tts_task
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
        if tts_task and not tts_task.done():
            tts_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await tts_task
        raise RuntimeError("Sarvam 105B Conversations returned an empty response.")

    if phrase_buffer.strip() and not routing["needs_output_pivot"]:
        await phrase_queue.put(phrase_buffer.strip())
    await phrase_queue.put(None)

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

    tts_warning = "" if routing["tts_supported"] else routing["tts_limitation"]

    if routing["needs_output_pivot"]:
        try:
            pivoted_out = await asyncio.to_thread(
                translate_text_with_sarvam,
                reply_text,
                "en-IN",
                target_lang,
                model=MODEL_SARVAM_TRANSLATE_V1,
                mode="formal",
            )
            reply_text = pivoted_out.get("translated_text") or reply_text
            if on_text_delta:
                await on_text_delta(reply_text)
        except Exception as exc:
            raise format_sarvam_api_error(exc, f"Sarvam Translate output pivot (en-IN -> {target_lang})") from exc

        # If target language supports cloning (e.g. `as-IN`) after English pivot, synthesize cleanly now
        if routing["tts_supported"] and voice_mode == "cloned_voice" and voice_profile is not None:
            tts_started_at = time.perf_counter()
            try:
                wav_bytes, _sr = await _synthesize_cloned_tts_rest_fallback(
                    text=reply_text,
                    sarvam_voice_id=voice_profile["sarvam_voice_id"],
                    target_language=target_lang,
                    on_audio_chunk=_wrapped_audio_chunk,
                )
                if wav_bytes:
                    audio_provider = "content-studio-ivc-rest"
            except Exception as tts_exc:
                tts_warning = str(tts_exc)
                audio_provider = "text_only"
    if tts_task is not None:
        if on_state and first_audio_ms is None:
            await on_state("generating_cloned_speech")
        try:
            if voice_mode == "cloned_voice":
                wav_bytes, _sr = await tts_task
                audio_provider = "content-studio-ivc"
                _log_api_usage(
                    "content_studio_ivc",
                    "voice-cloning-ws",
                    "voices/clone/ws",
                    companion_id,
                    conversation_id,
                    chars_used=len(reply_text),
                    latency_ms=round((time.perf_counter() - (tts_started_at or llm_t0)) * 1000, 1),
                    success=True,
                )
            else:
                wav_bytes, _sr, audio_provider = await tts_task
                _log_api_usage(
                    "bulbul_tts",
                    audio_provider,
                    "text-to-speech/ws",
                    companion_id,
                    conversation_id,
                    chars_used=len(reply_text),
                    latency_ms=round((time.perf_counter() - (tts_started_at or llm_t0)) * 1000, 1),
                    success=True,
                )
        except asyncio.CancelledError:
            raise
        except Exception as tts_exc:
            svc_key = "content_studio_ivc" if voice_mode == "cloned_voice" else "bulbul_tts"
            op_name = "voices/clone/ws" if voice_mode == "cloned_voice" else "text-to-speech/ws"
            _log_api_usage(
                svc_key,
                voice_mode,
                op_name,
                companion_id,
                conversation_id,
                chars_used=len(reply_text),
                latency_ms=round((time.perf_counter() - (tts_started_at or llm_t0)) * 1000, 1),
                success=False,
                error_message=str(tts_exc),
            )
            if voice_mode == "cloned_voice" and voice_profile is not None and first_audio_ms is None:
                try:
                    wav_bytes, _sr = await _synthesize_cloned_tts_rest_fallback(
                        text=reply_text,
                        sarvam_voice_id=voice_profile["sarvam_voice_id"],
                        target_language=target_lang,
                        on_audio_chunk=_wrapped_audio_chunk,
                    )
                    if wav_bytes:
                        audio_provider = "content-studio-ivc-rest"
                        _log_api_usage(
                            "content_studio_ivc",
                            "voice-cloning-rest",
                            "voices/clone",
                            companion_id,
                            conversation_id,
                            chars_used=len(reply_text),
                            latency_ms=round((time.perf_counter() - (tts_started_at or llm_t0)) * 1000, 1),
                            success=True,
                        )
                except asyncio.CancelledError:
                    raise
                except Exception as rest_exc:
                    clone_err_msg = str(format_sarvam_api_error(rest_exc, "Sarvam Cloned Voice (POST /voices/clone)"))
                    with get_db() as conn:
                        conn.execute(
                            "UPDATE companions SET last_voice_error = ? WHERE id = ?",
                            (clone_err_msg[:400], companion_id),
                        )
            # If cloned or Bulbul WS failed before emitting audio, attempt verified Bulbul REST fallback
            if not wav_bytes and std_voice_info.get("supported") and std_voice_info.get("voice_id"):
                try:
                    wav_bytes, _sr, audio_provider = await _synthesize_bulbul_tts_rest_fallback(
                        text=reply_text,
                        target_language=target_lang,
                        speaker=std_voice_info["voice_id"],
                        model=std_voice_info.get("model", ""),
                        on_audio_chunk=_wrapped_audio_chunk,
                    )
                    if wav_bytes:
                        voice_mode_used = "STANDARD"
                        if voice_mode == "cloned_voice":
                            fallback_used = True
                            tts_warning = "Using a standard voice for this reply because your saved voice clone is temporarily unavailable."
                except asyncio.CancelledError:
                    raise
                except Exception as std_exc:
                    tts_warning = str(format_sarvam_api_error(std_exc, "Sarvam Standard Voice"))
            if not wav_bytes and not tts_warning:
                tts_warning = str(tts_exc)
            if not wav_bytes:
                audio_provider = "text_only"
                voice_mode_used = "UNAVAILABLE"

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

    if not wav_bytes and routing["tts_supported"] and std_voice_info.get("supported") and std_voice_info.get("voice_id") and voice_mode == "bulbul_preset" and tts_task is None:
        try:
            wav_bytes, _sr, audio_provider = await _synthesize_bulbul_tts_rest_fallback(
                text=reply_text,
                target_language=target_lang,
                speaker=std_voice_info["voice_id"],
                model=std_voice_info.get("model", ""),
                on_audio_chunk=_wrapped_audio_chunk,
            )
            voice_mode_used = "STANDARD"
        except Exception as std_exc:
            tts_warning = str(format_sarvam_api_error(std_exc, "Sarvam Standard Voice"))

    if fallback_used and not tts_warning and voice_route.get("note"):
        tts_warning = voice_route["note"]

    inline_audio_b64 = ""
    if wav_bytes and len(wav_bytes) <= 4 * 1024 * 1024:
        inline_audio_b64 = base64.b64encode(wav_bytes).decode("ascii")

    measured_metrics = {
        "stt_latency_ms": stt_latency_ms,
        "retrieval_ms": ret_metrics["retrieval_ms"],
        "llm_first_token_ms": llm_first_token_ms,
        "first_audio_ms": first_audio_ms,
        "total_turn_ms": total_turn_ms,
        "evidence_score": ret_metrics["evidence_score"],
        "evidence_sufficient": ret_metrics["evidence_sufficient"],
        "llm_model": routing["llm_model"],
        "pipeline_mode": routing["pipeline_mode"],
        "translation_model": routing["translation_model"],
        "output_language": target_lang,
        "output_dir": routing["output_dir"],
        "tts_supported": routing["tts_supported"],
        "voice_mode_used": voice_mode_used,
        "fallback_used": fallback_used,
        "semantic_embeddings_active": ret_metrics.get("semantic_embeddings_active", False),
    }

    return {
        "user_turn_id": user_turn_id,
        "warning": tts_warning,
        "voice_mode_used": voice_mode_used,
        "fallback_used": fallback_used,
        "audio_b64": inline_audio_b64 or None,
        "audio_mime": "audio/wav" if inline_audio_b64 else None,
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
            "audio_b64": inline_audio_b64 or None,
            "audio_mime": "audio/wav" if inline_audio_b64 else None,
            "audio_provider": audio_provider,
            "voice_mode_used": voice_mode_used,
            "fallback_used": fallback_used,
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
