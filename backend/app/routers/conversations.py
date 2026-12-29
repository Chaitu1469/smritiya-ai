import asyncio
import base64
import contextlib
import json
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import FileResponse, PlainTextResponse
from sarvamai.types import (
    RealtimeAudioInput,
    RealtimeConfigUpdate,
    RealtimeEnd,
    RealtimeFlush,
    RealtimeSpeechEnd,
)

from ..config import get_settings
from ..database import get_db, record_audit_event, sync_fact_fts
from ..models import (
    CompanionFactOut,
    ConversationCreateIn,
    ConversationDetailOut,
    ConversationOut,
    ConversationTurnIn,
    ConversationTurnOut,
    PromoteTurnIn,
)
from ..services.saaras_service import normalize_saaras_language, transcribe_audio_with_saaras
from ..services.realtime_conversation_service import (
    generate_companion_turn,
    now_iso,
)
from ..services.sarvam_client import (
    SarvamConfigurationError,
    SarvamServiceError,
    get_async_sarvam_client,
)
from ..services.storage_service import safe_unlink, save_validated_audio_upload

router = APIRouter(tags=["conversations"])


def _parse_ids(raw: str) -> list[str]:
    try:
        v = json.loads(raw or "[]")
        return [str(x) for x in v] if isinstance(v, list) else []
    except json.JSONDecodeError:
        return []


def _row_to_turn(row) -> ConversationTurnOut:
    keys = set(row.keys())
    return ConversationTurnOut(
        id=row["id"],
        conversation_id=row["conversation_id"],
        companion_id=row["companion_id"],
        turn_index=row["turn_index"],
        speaker_role=row["speaker_role"],
        text=row["text"],
        detected_language=row["detected_language"],
        audio_url=(
            f"/api/conversations/{row['conversation_id']}/turns/{row['id']}/audio"
            if row["audio_path"]
            else None
        ),
        audio_provider=row["audio_provider"],
        is_ai_generated=bool(row["is_ai_generated"]),
        retrieved_memory_ids=_parse_ids(row["retrieved_memory_ids_json"]),
        unknown_acknowledged=bool(row["unknown_acknowledged"]),
        promoted_fact_id=row["promoted_fact_id"],
        stt_latency_ms=row["stt_latency_ms"] if "stt_latency_ms" in keys else None,
        retrieval_ms=row["retrieval_ms"] if "retrieval_ms" in keys else None,
        llm_first_token_ms=row["llm_first_token_ms"] if "llm_first_token_ms" in keys else None,
        first_audio_ms=row["first_audio_ms"] if "first_audio_ms" in keys else None,
        total_turn_ms=row["total_turn_ms"] if "total_turn_ms" in keys else None,
        evidence_score=row["evidence_score"] if "evidence_score" in keys else None,
        evidence_sufficient=bool(row["evidence_sufficient"]) if "evidence_sufficient" in keys else True,
        created_at=row["created_at"],
    )


def _row_to_conversation(conn, row) -> ConversationOut:
    keys = row.keys()
    if "joined_companion_name" in keys:
        comp_name = row["joined_companion_name"] or "Unknown Companion"
        comp_rel = row["joined_companion_rel"] or ""
        turn_cnt = int(row["joined_turn_count"] or 0)
    else:
        comp = conn.execute(
            "SELECT name, relationship FROM companions WHERE id = ?", (row["companion_id"],)
        ).fetchone()
        turn_cnt = conn.execute(
            "SELECT COUNT(*) FROM conversation_turns WHERE conversation_id = ?", (row["id"],)
        ).fetchone()[0]
        comp_name = comp["name"] if comp else "Unknown Companion"
        comp_rel = comp["relationship"] if comp else ""
    return ConversationOut(
        id=row["id"],
        companion_id=row["companion_id"],
        companion_name=comp_name,
        companion_relationship=comp_rel,
        language_code=row["language_code"],
        turn_mode=row["turn_mode"],
        started_at=row["started_at"],
        ended_at=row["ended_at"],
        duration_seconds=float(row["duration_seconds"] or 0),
        status=row["status"],
        retain_audio=bool(row["retain_audio"]),
        retain_transcript=bool(row["retain_transcript"]),
        usage_chars_tts=int(row["usage_chars_tts"] or 0),
        usage_tokens_llm=int(row["usage_tokens_llm"] or 0),
        turn_count=int(turn_cnt),
        error_message=row["error_message"],
    )


@router.get("/api/conversations", response_model=list[ConversationOut])
def list_conversations(
    companion_id: Optional[str] = None,
    q: Optional[str] = None,
    include_empty: bool = False,
) -> list[ConversationOut]:
    clauses: list[str] = []
    params: list[object] = []
    if not include_empty:
        clauses.append(
            "(cv.status = 'active' OR EXISTS ("
            "SELECT 1 FROM conversation_turns ct_nonempty WHERE ct_nonempty.conversation_id = cv.id"
            "))"
        )
    if companion_id and companion_id != "all":
        clauses.append("cv.companion_id = ?")
        params.append(companion_id)
    if q and q.strip():
        needle = f"%{q.strip().lower()}%"
        clauses.append(
            "(lower(COALESCE(co.name, '')) LIKE ? OR EXISTS ("
            "SELECT 1 FROM conversation_turns ct "
            "WHERE ct.conversation_id = cv.id AND lower(ct.text) LIKE ?"
            "))"
        )
        params.extend([needle, needle])

    sql = (
        "SELECT cv.*, COALESCE(co.name, 'Unknown Companion') AS joined_companion_name, "
        "COALESCE(co.relationship, '') AS joined_companion_rel, "
        "(SELECT COUNT(*) FROM conversation_turns ct2 WHERE ct2.conversation_id = cv.id) AS joined_turn_count "
        "FROM conversations cv LEFT JOIN companions co ON co.id = cv.companion_id"
        + (" WHERE " + " AND ".join(clauses) if clauses else "")
        + " ORDER BY cv.started_at DESC"
    )
    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()
        return [_row_to_conversation(conn, r) for r in rows]


@router.post("/api/conversations", response_model=ConversationOut, status_code=201)
def create_conversation(payload: ConversationCreateIn) -> ConversationOut:
    conv_id = str(uuid.uuid4())
    now = now_iso()
    with get_db() as conn:
        comp = conn.execute(
            "SELECT * FROM companions WHERE id = ?", (payload.companion_id,)
        ).fetchone()
        if not comp:
            raise HTTPException(status_code=404, detail="Companion profile not found.")
        lang = payload.language_code or comp["preferred_language"] or "en-IN"
        conn.execute(
            """
            INSERT INTO conversations (
                id, companion_id, language_code, turn_mode, started_at, ended_at,
                duration_seconds, status, retain_audio, retain_transcript
            ) VALUES (?, ?, ?, 'turn_based_streaming', ?, '', 0, 'active', ?, ?)
            """,
            (
                conv_id,
                payload.companion_id,
                lang,
                now,
                1 if payload.retain_audio else 0,
                1 if payload.retain_transcript else 0,
            ),
        )
        row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()
        return _row_to_conversation(conn, row)


@router.get("/api/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(conversation_id: str) -> ConversationDetailOut:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        turns = conn.execute(
            "SELECT * FROM conversation_turns WHERE conversation_id = ? ORDER BY turn_index ASC",
            (conversation_id,),
        ).fetchall()
        return ConversationDetailOut(
            conversation=_row_to_conversation(conn, row),
            turns=[_row_to_turn(t) for t in turns],
        )


@router.post("/api/conversations/{conversation_id}/end", response_model=ConversationOut)
def end_conversation(conversation_id: str) -> ConversationOut:
    now = now_iso()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        try:
            started_dt = datetime.fromisoformat(row["started_at"])
            ended_dt = datetime.fromisoformat(now)
            elapsed = max(0.0, round((ended_dt - started_dt).total_seconds(), 1))
        except Exception:
            elapsed = float(row["duration_seconds"] or 0)
        conn.execute(
            "UPDATE conversations SET status = 'ended', ended_at = ?, duration_seconds = ? WHERE id = ?",
            (now, elapsed, conversation_id),
        )
        updated = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        return _row_to_conversation(conn, updated)


@router.get("/api/conversations/{conversation_id}/turns/{turn_id}/audio")
def get_turn_audio(conversation_id: str, turn_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT audio_path FROM conversation_turns WHERE id = ? AND conversation_id = ?",
            (turn_id, conversation_id),
        ).fetchone()
        if not row or not row["audio_path"]:
            raise HTTPException(status_code=404, detail="Turn audio is unavailable.")
    path = Path(row["audio_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Turn audio file is missing.")
    return FileResponse(path=str(path), media_type="audio/wav", filename=f"turn-{turn_id[:8]}.wav")


@router.post("/api/conversations/{conversation_id}/turns/text")
async def send_text_turn(conversation_id: str, payload: ConversationTurnIn) -> dict[str, object]:
    with get_db() as conn:
        conv = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        companion_id = conv["companion_id"]
        lang = payload.language_code or conv["language_code"]
        retain_audio = bool(conv["retain_audio"])
        retain_transcript = bool(conv["retain_transcript"])

    try:
        return await generate_companion_turn(
            conversation_id=conversation_id,
            companion_id=companion_id,
            user_text=payload.text,
            detected_language=lang,
            output_language=payload.output_language or lang,
            retain_audio=retain_audio,
            retain_transcript=retain_transcript,
            response_length=payload.response_length,
        )
    except (SarvamConfigurationError, SarvamServiceError, RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/api/conversations/{conversation_id}/turns/audio")
async def send_audio_turn(
    conversation_id: str,
    file: UploadFile = File(...),
    language_code: str = Form(default="unknown"),
    output_language: str = Form(default=""),
    response_length: str = Form(default="balanced"),
) -> dict[str, object]:
    settings = get_settings()
    with get_db() as conn:
        conv = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        companion_id = conv["companion_id"]
        conv_lang = conv["language_code"]
        retain_audio = bool(conv["retain_audio"])
        retain_transcript = bool(conv["retain_transcript"])

    temp_id = str(uuid.uuid4())
    temp_path, _safe, _mime, _size, dur = await save_validated_audio_upload(
        file, settings.conversation_audio_dir, f"turn-in-{temp_id}"
    )
    try:
        stt_t0 = time.perf_counter()
        stt = transcribe_audio_with_saaras(
            audio_path=temp_path,
            language_code=language_code or conv_lang or "unknown",
            mode="transcribe",
            duration_seconds=dur,
        )
        stt_ms = round((time.perf_counter() - stt_t0) * 1000, 1)
        transcript_text = stt["transcript"]
        detected_lang = stt["language_code"] or conv_lang
        if not transcript_text:
            raise HTTPException(
                status_code=400,
                detail="We couldn't hear clear speech in that clip. Try speaking closer to the microphone or write a message.",
            )
        result = await generate_companion_turn(
            conversation_id=conversation_id,
            companion_id=companion_id,
            user_text=transcript_text,
            detected_language=detected_lang,
            output_language=output_language or detected_lang or conv_lang,
            retain_audio=retain_audio,
            retain_transcript=retain_transcript,
            response_length=response_length or "balanced",
            stt_latency_ms=stt_ms,
        )
        result["user_transcript"] = transcript_text
        result["detected_language"] = detected_lang
        return result
    except HTTPException:
        raise
    except (SarvamConfigurationError, SarvamServiceError, RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    finally:
        safe_unlink(str(temp_path))


@router.post("/api/conversations/{conversation_id}/turns/{turn_id}/promote", response_model=CompanionFactOut)
def promote_turn_to_memory(
    conversation_id: str, turn_id: str, payload: PromoteTurnIn
) -> CompanionFactOut:
    """
    Requires explicit user approval before converting generated conversation content
    into the family companion's permanent memory archive (Module 7 requirement).
    """
    with get_db() as conn:
        turn = conn.execute(
            "SELECT * FROM conversation_turns WHERE id = ? AND conversation_id = ?",
            (turn_id, conversation_id),
        ).fetchone()
        if not turn:
            raise HTTPException(status_code=404, detail="Conversation turn not found.")

        fact_id = str(uuid.uuid4())
        now = now_iso()
        fact_title = (payload.title or "").strip() or f"Memory note from {now[:10]}"
        provenance = "conversation_note"
        conn.execute(
            """
            INSERT INTO companion_facts (
                id, companion_id, category, provenance, source_type, title, content,
                language_code, is_favorite, is_verified_approved, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'conversation_approved', ?, ?, ?, 0, 1, ?, ?)
            """,
            (
                fact_id,
                turn["companion_id"],
                payload.category.strip() or "story",
                provenance,
                fact_title,
                turn["text"],
                turn["detected_language"] or "en-IN",
                now,
                now,
            ),
        )
        conn.execute(
            "UPDATE conversation_turns SET promoted_fact_id = ? WHERE id = ?",
            (fact_id, turn_id),
        )
        sync_fact_fts(conn, fact_id)
        record_audit_event(conn, "turn_promoted", "companion_fact", fact_id, detail=fact_title)
        row = conn.execute("SELECT * FROM companion_facts WHERE id = ?", (fact_id,)).fetchone()
        return CompanionFactOut(
            id=row["id"],
            companion_id=row["companion_id"],
            category=row["category"],
            provenance=row["provenance"],
            source_type=row["source_type"],
            memory_id=row["memory_id"],
            title=row["title"],
            content=row["content"],
            language_code=row["language_code"],
            media_url=None,
            media_filename="",
            important_date=row["important_date"],
            is_favorite=bool(row["is_favorite"]),
            is_verified_approved=bool(row["is_verified_approved"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


@router.get("/api/conversations/{conversation_id}/export")
def export_conversation_markdown(conversation_id: str) -> PlainTextResponse:
    detail = get_conversation(conversation_id)
    conv = detail.conversation
    lines = [
        f"# Smritiya AI Conversation Transcript — {conv.companion_name}",
        f"- **Relationship:** {conv.companion_relationship or 'Family'}",
        f"- **Started:** {conv.started_at}",
        f"- **Duration:** {conv.duration_seconds}s",
        f"- **Disclosure:** AI-generated memory companion grounded in preserved family records",
        "",
    ]
    for t in detail.turns:
        speaker = "You" if t.speaker_role == "user" else f"{conv.companion_name} (AI Companion)"
        lines.append(f"**{speaker}** [{t.detected_language}]:")
        lines.append(t.text)
        if t.retrieved_memory_ids:
            lines.append(f"_Grounded memory IDs: {', '.join(t.retrieved_memory_ids)}_")
        lines.append("")
    return PlainTextResponse(
        content="\n".join(lines),
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="smritiya-conversation-{conv.id[:8]}.md"'
        },
    )


@router.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT id FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        turns = conn.execute(
            "SELECT audio_path FROM conversation_turns WHERE conversation_id = ? AND audio_path != ''",
            (conversation_id,),
        ).fetchall()
        conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
    for t in turns:
        safe_unlink(t["audio_path"])
    return {"deleted": True, "conversation_id": conversation_id}


# ---------- Real-Time Bidirectional Conversation WebSocket ----------

@router.websocket("/api/ws/conversations/{companion_id}")
async def realtime_conversation_ws(websocket: WebSocket, companion_id: str) -> None:
    await websocket.accept()
    settings = get_settings()

    with get_db() as conn:
        comp = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        fact_titles = [
            r["title"]
            for r in conn.execute(
                "SELECT title FROM companion_facts WHERE companion_id = ? LIMIT 12",
                (companion_id,),
            ).fetchall()
        ]
    if not comp:
        await websocket.send_json({"type": "error", "message": "Companion profile not found.", "recoverable": False})
        await websocket.close(code=1008)
        return

    conv_id = str(uuid.uuid4())
    started_at = now_iso()
    language_code = comp["preferred_language"] or "te-IN"
    output_language = language_code
    requested_model: Optional[str] = None
    response_length = "balanced"
    retain_audio = True
    retain_transcript = True
    auto_barge_in = True
    endpointing_mode = "vad"
    last_speech_end_t0: Optional[float] = None
    active_turn_started_at: float = 0.0
    last_partial_text: str = ""
    last_dispatched_text: str = ""
    last_dispatched_at: float = 0.0
    transcribing_watchdog: Optional[asyncio.Task] = None

    keyterms_list = [comp["name"]] + [t.strip()[:60] for t in fact_titles if t and t.strip()]
    keyterms_json = json.dumps([k for k in keyterms_list[:15] if k])

    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO conversations (
                id, companion_id, language_code, turn_mode, started_at, ended_at,
                duration_seconds, status, retain_audio, retain_transcript
            ) VALUES (?, ?, ?, 'turn_based_streaming', ?, '', 0, 'active', 1, 1)
            """,
            (conv_id, companion_id, language_code, started_at),
        )

    active_turn_task: Optional[asyncio.Task] = None
    stt_ws = None
    stt_ctx = None
    stt_reader_task: Optional[asyncio.Task] = None

    async def safe_send(payload: dict) -> None:
        with contextlib.suppress(Exception):
            await websocket.send_json(payload)

    async def cancel_active_turn() -> None:
        nonlocal active_turn_task
        if active_turn_task and not active_turn_task.done():
            active_turn_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await active_turn_task
        active_turn_task = None

    async def close_stt_stream() -> None:
        nonlocal stt_ws, stt_ctx, stt_reader_task
        if stt_reader_task and not stt_reader_task.done():
            stt_reader_task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await stt_reader_task
        stt_reader_task = None
        if stt_ws is not None:
            with contextlib.suppress(Exception):
                await stt_ws.send_realtime_end(RealtimeEnd())
        stt_ws = None
        if stt_ctx is not None:
            with contextlib.suppress(Exception):
                await stt_ctx.__aexit__(None, None, None)
        stt_ctx = None

    async def handle_final_utterance(
        text: str,
        lang: str,
        stt_latency_ms: Optional[float] = None,
    ) -> None:
        nonlocal active_turn_task, active_turn_started_at, last_dispatched_text, last_dispatched_at, last_partial_text, transcribing_watchdog
        now_m = time.monotonic()
        clean_u = (text or "").strip()
        if not clean_u:
            await safe_send({"type": "state", "state": "listening"})
            return
        if clean_u == last_dispatched_text and (now_m - last_dispatched_at) < 1.5:
            return
        last_dispatched_text = clean_u
        last_dispatched_at = now_m
        last_partial_text = ""
        if transcribing_watchdog and not transcribing_watchdog.done():
            transcribing_watchdog.cancel()
        await cancel_active_turn()
        active_turn_started_at = time.monotonic()

        async def _run() -> None:
            try:
                res = await generate_companion_turn(
                    conversation_id=conv_id,
                    companion_id=companion_id,
                    user_text=clean_u,
                    detected_language=lang or language_code,
                    retain_audio=retain_audio,
                    retain_transcript=retain_transcript,
                    response_length=response_length,
                    output_language=output_language,
                    requested_model=requested_model,
                    stt_latency_ms=stt_latency_ms,
                    on_state=lambda st: safe_send({"type": "state", "state": st}),
                    on_memories=lambda mems: safe_send({"type": "memories.retrieved", "items": mems}),
                    on_text_delta=lambda d: safe_send({"type": "assistant.delta", "text": d}),
                    on_audio_chunk=lambda b64, sr, prov: safe_send(
                        {
                            "type": "audio.chunk",
                            "pcm_b64": b64,
                            "sample_rate": sr,
                            "provider": prov,
                            "is_ai_generated": True,
                        }
                    ),
                )
                await safe_send({"type": "turn.metrics", **res["metrics"]})
                await safe_send({"type": "turn.complete", **res})
                if res.get("warning"):
                    await safe_send({"type": "error", "message": res["warning"], "recoverable": True})
                await safe_send({"type": "state", "state": "listening"})
            except asyncio.CancelledError:
                await safe_send({"type": "state", "state": "interrupted"})
                await safe_send({"type": "state", "state": "listening"})
                raise
            except Exception as exc:
                await safe_send({"type": "error", "message": str(exc), "recoverable": True})
                await safe_send({"type": "state", "state": "listening"})

        active_turn_task = asyncio.create_task(_run())

    async def read_saaras_loop(ws_client) -> None:
        nonlocal last_speech_end_t0, stt_ws, last_partial_text, transcribing_watchdog
        try:
            while True:
                msg = await ws_client.recv()
                ev = getattr(msg, "event", None) or (msg.get("event") if isinstance(msg, dict) else None)
                if ev == "transcript.partial":
                    text = getattr(msg, "text", "") or ""
                    last_partial_text = text
                    lang = getattr(msg, "language", None) or language_code
                    await safe_send({"type": "transcript.partial", "text": text, "language": lang})
                elif ev == "vad.speech_start":
                    last_speech_end_t0 = None
                    if (
                        auto_barge_in
                        and active_turn_task
                        and not active_turn_task.done()
                        and (
                            time.monotonic() - active_turn_started_at >= 0.75
                            or len(last_partial_text.strip()) >= 3
                        )
                    ):
                        await cancel_active_turn()
                        await safe_send({"type": "interrupted"})
                        await safe_send({"type": "state", "state": "listening"})
                elif ev == "transcript.final":
                    if transcribing_watchdog and not transcribing_watchdog.done():
                        transcribing_watchdog.cancel()
                    text = (getattr(msg, "text", "") or "").strip()
                    lang = getattr(msg, "language", None) or language_code
                    stt_ms = (
                        round((time.perf_counter() - last_speech_end_t0) * 1000, 1)
                        if last_speech_end_t0 is not None
                        else None
                    )
                    last_speech_end_t0 = None
                    last_partial_text = ""
                    if text:
                        await safe_send({"type": "transcript.final", "text": text, "language": lang, "stt_latency_ms": stt_ms})
                        await safe_send({"type": "state", "state": "understanding"})
                        await handle_final_utterance(text, lang, stt_latency_ms=stt_ms)
                    else:
                        await safe_send({"type": "transcript.partial", "text": "", "language": lang})
                        await safe_send({"type": "state", "state": "listening"})
                elif ev == "error":
                    err_msg = getattr(msg, "message", "Realtime STT error")
                    is_fatal = bool(getattr(msg, "is_fatal", False))
                    await safe_send({"type": "error", "message": err_msg, "recoverable": not is_fatal})
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            if stt_ws is ws_client:
                stt_ws = None
            await safe_send({"type": "error", "message": f"Saaras Realtime disconnected: {exc}", "recoverable": True})

    async def open_stt_stream() -> bool:
        nonlocal stt_ws, stt_ctx, stt_reader_task
        await close_stt_stream()
        async_client = get_async_sarvam_client()
        stt_lang = normalize_saaras_language(language_code, allow_auto=True)
        stt_ctx = async_client.speech_to_text_realtime_streaming.connect(
            model=settings.stt_model or "saaras:v4",
            language_code=stt_lang,
            mode="transcribe",
            stream_type="balanced",
            keyterms=keyterms_json if (settings.stt_model or "saaras:v4") == "saaras:v4" else None,
            endpointing=endpointing_mode,
            encoding="linear16",
            sample_rate="16000",
            silence_duration_ms="750",
        )
        stt_ws = await stt_ctx.__aenter__()
        stt_reader_task = asyncio.create_task(read_saaras_loop(stt_ws))
        return True

    queued_initial_messages: list[dict] = []
    try:
        if not settings.has_api_key:
            await safe_send(
                {
                    "type": "session.ready",
                    "conversation_id": conv_id,
                    "state": "error",
                    "stt_connected": False,
                }
            )
            await safe_send(
                {
                    "type": "error",
                    "message": "SARVAM_API_KEY is missing in .env on the server. Add your API key to enable live Saaras streaming, Sarvam 105B Conversations, and Cloned Voice streaming.",
                    "recoverable": False,
                }
            )
        else:
            await safe_send({"type": "state", "state": "connecting"})
            # Wait briefly (up to 250ms) for client's initial `start` payload so language_code matches before connecting Saaras
            with contextlib.suppress(asyncio.TimeoutError):
                first_raw = await asyncio.wait_for(websocket.receive_json(), timeout=0.25)
                if isinstance(first_raw, dict):
                    if first_raw.get("type") in ("start", "config"):
                        language_code = first_raw.get("input_language") or first_raw.get("language_code") or language_code
                        output_language = first_raw.get("output_language") or language_code
                        requested_model = first_raw.get("requested_model") or requested_model
                        response_length = first_raw.get("response_length") or response_length
                        retain_audio = bool(first_raw.get("retain_audio", retain_audio))
                        retain_transcript = bool(first_raw.get("retain_transcript", retain_transcript))
                        auto_barge_in = bool(first_raw.get("auto_barge_in", auto_barge_in))
                        with get_db() as conn:
                            conn.execute(
                                "UPDATE conversations SET language_code = ?, retain_audio = ?, retain_transcript = ? WHERE id = ?",
                                (language_code, 1 if retain_audio else 0, 1 if retain_transcript else 0, conv_id),
                            )
                    else:
                        queued_initial_messages.append(first_raw)
            try:
                await open_stt_stream()
                await safe_send(
                    {
                        "type": "session.ready",
                        "conversation_id": conv_id,
                        "state": "listening",
                        "stt_connected": True,
                    }
                )
            except Exception as exc:
                await safe_send(
                    {
                        "type": "session.ready",
                        "conversation_id": conv_id,
                        "state": "error",
                        "stt_connected": False,
                    }
                )
                await safe_send(
                    {
                        "type": "error",
                        "message": f"Could not connect to Saaras Realtime streaming: {exc}",
                        "recoverable": True,
                    }
                )

        while True:
            raw = queued_initial_messages.pop(0) if queued_initial_messages else await websocket.receive_json()
            msg_type = raw.get("type")

            if msg_type in ("start", "config"):
                prev_lang = language_code
                language_code = raw.get("input_language") or raw.get("language_code") or language_code
                output_language = raw.get("output_language") or output_language or language_code
                if "output_language" in raw and not raw["output_language"]:
                    output_language = language_code
                if "language_code" in raw and "output_language" not in raw:
                    output_language = language_code
                requested_model = raw.get("requested_model") if "requested_model" in raw else requested_model
                response_length = raw.get("response_length") or response_length
                retain_audio = bool(raw.get("retain_audio", retain_audio))
                retain_transcript = bool(raw.get("retain_transcript", retain_transcript))
                auto_barge_in = bool(raw.get("auto_barge_in", auto_barge_in))
                with get_db() as conn:
                    conn.execute(
                        "UPDATE conversations SET language_code = ?, retain_audio = ?, retain_transcript = ? WHERE id = ?",
                        (language_code, 1 if retain_audio else 0, 1 if retain_transcript else 0, conv_id),
                    )
                if msg_type == "config" and stt_ws is not None and language_code != prev_lang:
                    with contextlib.suppress(Exception):
                        await stt_ws.send_realtime_config_update(
                            RealtimeConfigUpdate(
                                language_code=normalize_saaras_language(language_code, allow_auto=True)
                            )
                        )
            elif msg_type == "reconnect_stt" and settings.has_api_key:
                try:
                    await open_stt_stream()
                    await safe_send({"type": "state", "state": "listening"})
                except Exception as exc:
                    await safe_send({"type": "error", "message": f"Failed to reconnect Saaras STT: {exc}", "recoverable": True})
            elif msg_type == "audio_input":
                audio_b64 = raw.get("audio") or ""
                if audio_b64 and stt_ws is not None:
                    try:
                        await stt_ws.send_realtime_audio_input(RealtimeAudioInput(audio=audio_b64))
                    except Exception:
                        stt_ws = None
            elif msg_type == "speech_end":
                if stt_ws is not None:
                    last_speech_end_t0 = time.perf_counter()
                    await safe_send({"type": "state", "state": "transcribing"})
                    if transcribing_watchdog and not transcribing_watchdog.done():
                        transcribing_watchdog.cancel()

                    async def _reset_on_silence() -> None:
                        await asyncio.sleep(6.0)
                        if not active_turn_task or active_turn_task.done():
                            await safe_send({"type": "state", "state": "listening"})

                    transcribing_watchdog = asyncio.create_task(_reset_on_silence())
                    try:
                        # Saaras VAD mode (`silence_duration_ms=750`) ignores `RealtimeFlush()`,
                        # so pad ~960ms of 16 kHz zero-PCM chunks to trigger clean finalization.
                        silence_b64 = base64.b64encode(b"\x00" * 2048).decode("ascii")
                        for _ in range(15):
                            await stt_ws.send_realtime_audio_input(
                                RealtimeAudioInput(audio=silence_b64)
                            )
                        await stt_ws.send_realtime_flush(RealtimeFlush())
                    except Exception:
                        stt_ws = None
                        if transcribing_watchdog and not transcribing_watchdog.done():
                            transcribing_watchdog.cancel()
                        await safe_send({"type": "state", "state": "listening"})
            elif msg_type == "text_turn":
                text = (raw.get("text") or "").strip()
                lang = raw.get("language_code") or language_code
                response_length = raw.get("response_length") or response_length
                if not settings.has_api_key:
                    await safe_send(
                        {
                            "type": "error",
                            "message": "SARVAM_API_KEY is not configured in .env on backend.",
                            "recoverable": False,
                        }
                    )
                elif text:
                    await safe_send({"type": "state", "state": "understanding"})
                    await handle_final_utterance(text, lang)
            elif msg_type == "interrupt":
                await cancel_active_turn()
                await safe_send({"type": "interrupted"})
                await safe_send({"type": "state", "state": "listening"})
            elif msg_type == "end":
                await safe_send({"type": "state", "state": "ended"})
                break
    except WebSocketDisconnect:
        pass
    finally:
        if transcribing_watchdog and not transcribing_watchdog.done():
            transcribing_watchdog.cancel()
        await cancel_active_turn()
        await close_stt_stream()

        ended = now_iso()
        try:
            elapsed = max(0.0, round((datetime.fromisoformat(ended) - datetime.fromisoformat(started_at)).total_seconds(), 1))
        except Exception:
            elapsed = 0.0
        with get_db() as conn:
            conn.execute(
                "UPDATE conversations SET status = 'ended', ended_at = ?, duration_seconds = ? WHERE id = ?",
                (ended, elapsed, conv_id),
            )
