import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Query

from ..database import get_db
from ..models import (
    CallLogCreateIn,
    CallLogOut,
    CallPromptGenerateIn,
    CallPromptOut,
    CallPromptUpdateIn,
)
from ..services.sarvam_client import SarvamServiceError
from ..services.story_service import generate_call_prompts_with_105b

router = APIRouter(prefix="/api/call-companion", tags=["call-companion"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_prompt(row) -> CallPromptOut:
    return CallPromptOut(
        id=row["id"],
        memory_id=row["memory_id"],
        memory_title=row["memory_title"] if "memory_title" in row.keys() else "",
        family_member_name=row["family_member_name"],
        question_text=row["question_text"],
        source_context=row["source_context"],
        is_favorite=bool(row["is_favorite"]),
        is_discussed=bool(row["is_discussed"]),
        discussed_at=row["discussed_at"],
        personal_notes=row["personal_notes"],
        reminder_at=row["reminder_at"],
        created_at=row["created_at"],
    )


def _row_to_log(row) -> CallLogOut:
    return CallLogOut(
        id=row["id"],
        family_member_name=row["family_member_name"],
        memory_id=row["memory_id"],
        notes=row["notes"],
        next_call_reminder_at=row["next_call_reminder_at"],
        called_at=row["called_at"],
        created_at=row["created_at"],
    )


@router.get("/prompts", response_model=list[CallPromptOut])
def list_call_prompts(
    family_member: Optional[str] = Query(default=None),
    memory_id: Optional[str] = Query(default=None),
) -> list[CallPromptOut]:
    query = """
        SELECT cp.*, COALESCE(m.title, '') AS memory_title
        FROM call_prompts cp
        LEFT JOIN memories m ON m.id = cp.memory_id
    """
    conditions = []
    params: list[str] = []
    if family_member and family_member != "all":
        conditions.append("LOWER(cp.family_member_name) = LOWER(?)")
        params.append(family_member.strip())
    if memory_id and memory_id != "all":
        conditions.append("cp.memory_id = ?")
        params.append(memory_id)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY cp.is_favorite DESC, cp.is_discussed ASC, cp.created_at DESC"

    with get_db() as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_prompt(r) for r in rows]


@router.post("/prompts/generate", response_model=list[CallPromptOut], status_code=201)
def generate_prompts(payload: CallPromptGenerateIn) -> list[CallPromptOut]:
    with get_db() as conn:
        if payload.memory_id:
            rows = conn.execute("SELECT * FROM memories WHERE id = ?", (payload.memory_id,)).fetchall()
        elif payload.family_member_name:
            rows = conn.execute(
                "SELECT * FROM memories WHERE LOWER(family_member_name) = LOWER(?) ORDER BY created_at DESC LIMIT 5",
                (payload.family_member_name.strip(),),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM memories ORDER BY created_at DESC LIMIT 5"
            ).fetchall()

        usable = [
            {
                "id": r["id"],
                "title": r["title"],
                "family_member_name": r["family_member_name"],
                "relationship": r["relationship"],
                "short_summary": r["short_summary"],
                "transcript": (r["edited_transcript"] or r["transcript"] or "").strip(),
            }
            for r in rows
            if (r["edited_transcript"] or r["transcript"] or r["short_summary"]).strip()
        ]

    if not usable:
        raise HTTPException(
            status_code=400,
            detail="No saved memories with transcripts or summaries found to generate call questions from.",
        )

    try:
        generated = generate_call_prompts_with_105b(usable)
    except (SarvamServiceError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc))

    now = _now_iso()
    created_ids: list[str] = []
    mem_lookup = {m["id"]: m["family_member_name"] for m in usable}

    with get_db() as conn:
        for item in generated:
            pid = str(uuid.uuid4())
            created_ids.append(pid)
            conn.execute(
                """
                INSERT INTO call_prompts (
                    id, memory_id, family_member_name, question_text, source_context, created_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    pid,
                    item["memory_id"],
                    payload.family_member_name or mem_lookup.get(item["memory_id"], ""),
                    item["question_text"],
                    item.get("source_context", ""),
                    now,
                ),
            )
        placeholders = ",".join("?" for _ in created_ids)
        rows = conn.execute(
            f"""
            SELECT cp.*, COALESCE(m.title, '') AS memory_title
            FROM call_prompts cp
            LEFT JOIN memories m ON m.id = cp.memory_id
            WHERE cp.id IN ({placeholders})
            """,
            created_ids,
        ).fetchall()

    return [_row_to_prompt(r) for r in rows]


@router.patch("/prompts/{prompt_id}", response_model=CallPromptOut)
def update_call_prompt(prompt_id: str, payload: CallPromptUpdateIn) -> CallPromptOut:
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No updates provided.")

    fields: list[str] = []
    values: list[object] = []

    if "is_favorite" in updates and updates["is_favorite"] is not None:
        fields.append("is_favorite = ?")
        values.append(1 if updates["is_favorite"] else 0)
    if "is_discussed" in updates and updates["is_discussed"] is not None:
        fields.append("is_discussed = ?")
        values.append(1 if updates["is_discussed"] else 0)
        fields.append("discussed_at = ?")
        values.append(_now_iso() if updates["is_discussed"] else "")
    if "personal_notes" in updates and updates["personal_notes"] is not None:
        fields.append("personal_notes = ?")
        values.append(updates["personal_notes"])
    if "reminder_at" in updates and updates["reminder_at"] is not None:
        fields.append("reminder_at = ?")
        values.append(updates["reminder_at"])

    values.append(prompt_id)

    with get_db() as conn:
        existing = conn.execute("SELECT id FROM call_prompts WHERE id = ?", (prompt_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Call prompt not found.")
        conn.execute(f"UPDATE call_prompts SET {', '.join(fields)} WHERE id = ?", values)
        row = conn.execute(
            """
            SELECT cp.*, COALESCE(m.title, '') AS memory_title
            FROM call_prompts cp
            LEFT JOIN memories m ON m.id = cp.memory_id
            WHERE cp.id = ?
            """,
            (prompt_id,),
        ).fetchone()

    return _row_to_prompt(row)


@router.delete("/prompts/{prompt_id}")
def delete_call_prompt(prompt_id: str) -> dict[str, object]:
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM call_prompts WHERE id = ?", (prompt_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Call prompt not found.")
        conn.execute("DELETE FROM call_prompts WHERE id = ?", (prompt_id,))
    return {"deleted": True, "prompt_id": prompt_id}


@router.get("/logs", response_model=list[CallLogOut])
def list_call_logs() -> list[CallLogOut]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM call_logs ORDER BY called_at DESC").fetchall()
    return [_row_to_log(r) for r in rows]


@router.post("/logs", response_model=CallLogOut, status_code=201)
def create_call_log(payload: CallLogCreateIn) -> CallLogOut:
    if not payload.family_member_name.strip():
        raise HTTPException(status_code=400, detail="Family member name is required.")
    now = _now_iso()
    log_id = str(uuid.uuid4())
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO call_logs (
                id, family_member_name, memory_id, notes, next_call_reminder_at, called_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                log_id,
                payload.family_member_name.strip(),
                payload.memory_id,
                payload.notes.strip(),
                payload.next_call_reminder_at.strip(),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM call_logs WHERE id = ?", (log_id,)).fetchone()
    return _row_to_log(row)


@router.delete("/logs/{log_id}")
def delete_call_log(log_id: str) -> dict[str, object]:
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM call_logs WHERE id = ?", (log_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Call log not found.")
        conn.execute("DELETE FROM call_logs WHERE id = ?", (log_id,))
    return {"deleted": True, "log_id": log_id}
