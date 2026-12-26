import json
import re
import sqlite3
from typing import Any

PROVENANCE_WEIGHTS = {
    "verified_fact": 1.35,
    "original_recording": 1.30,
    "transcribed_story": 1.20,
    "family_provided": 1.15,
    "conversation_note": 0.90,
    "ai_summary": 0.75,
}

PROVENANCE_LABELS = {
    "verified_fact": "Verified Fact",
    "original_recording": "Original Recording Transcript",
    "transcribed_story": "Transcribed Audio Story",
    "family_provided": "Family-Provided Written Memory",
    "conversation_note": "User-Approved Conversation Note",
    "ai_summary": "AI Summary (Secondary Context)",
}


def _tokenize(text: str) -> set[str]:
    words = re.findall(r"[^\W_]+", (text or "").lower(), flags=re.UNICODE)
    return {w for w in words if len(w) >= 2}


def retrieve_companion_memories(
    conn: sqlite3.Connection,
    companion_id: str,
    query_text: str,
    limit: int = 8,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """
    Strictly retrieve memories belonging ONLY to `companion_id`.
    Guarantees zero cross-contamination between separate family members.
    """
    comp_row = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
    if not comp_row:
        raise ValueError("Companion profile not found.")
    companion = dict(comp_row)

    candidates: list[dict[str, Any]] = []

    fact_rows = conn.execute(
        """
        SELECT id, companion_id, category, provenance, source_type, memory_id, title, content, important_date, created_at
        FROM companion_facts
        WHERE companion_id = ?
        ORDER BY is_favorite DESC, created_at DESC
        """,
        (companion_id,),
    ).fetchall()
    for r in fact_rows:
        candidates.append(
            {
                "id": r["id"],
                "kind": "companion_fact",
                "category": r["category"],
                "provenance": r["provenance"],
                "provenance_label": PROVENANCE_LABELS.get(r["provenance"], r["provenance"]),
                "title": r["title"],
                "content": r["content"],
                "important_date": r["important_date"],
            }
        )

    mem_rows = conn.execute(
        """
        SELECT id, title, transcript, edited_transcript, short_summary, detailed_story,
               explicit_facts_json, people_json, places_json, dates_events_json, created_at
        FROM memories
        WHERE companion_id = ?
        ORDER BY is_favorite DESC, created_at DESC
        """,
        (companion_id,),
    ).fetchall()
    for r in mem_rows:
        raw_transcript = (r["edited_transcript"] or r["transcript"] or "").strip()
        summary = (r["short_summary"] or r["detailed_story"] or "").strip()
        body_parts = []
        if raw_transcript:
            body_parts.append(f"Recorded transcript: {raw_transcript}")
        if summary and summary != raw_transcript:
            body_parts.append(f"Summary: {summary}")
        try:
            facts = json.loads(r["explicit_facts_json"] or "[]")
            if isinstance(facts, list) and facts:
                body_parts.append("Explicit details: " + "; ".join(str(x) for x in facts[:6]))
        except Exception:
            pass
        content_text = "\n".join(body_parts).strip()
        if not content_text:
            continue
        prov = "original_recording" if raw_transcript else "ai_summary"
        candidates.append(
            {
                "id": r["id"],
                "kind": "audio_memory",
                "category": "recording",
                "provenance": prov,
                "provenance_label": PROVENANCE_LABELS.get(prov, prov),
                "title": r["title"],
                "content": content_text,
                "important_date": "",
            }
        )

    query_tokens = _tokenize(query_text)
    scored: list[tuple[float, int, dict[str, Any]]] = []
    for idx, item in enumerate(candidates):
        haystack = f"{item['title']} {item['category']} {item['content']} {item['important_date']}"
        doc_tokens = _tokenize(haystack)
        overlap = len(query_tokens & doc_tokens)
        cat_bonus = 1.5 if item["category"].lower() in query_text.lower() else 0.0
        prov_weight = PROVENANCE_WEIGHTS.get(item["provenance"], 1.0)
        score = (overlap * 2.0 + cat_bonus) * prov_weight + max(0.0, 0.25 - idx * 0.01)
        scored.append((score, -idx, item))

    scored.sort(key=lambda t: (t[0], t[1]), reverse=True)
    selected = [entry[2] for entry in scored[:limit]]
    return companion, selected


def build_companion_system_prompt(
    companion: dict[str, Any],
    retrieved_memories: list[dict[str, Any]],
    target_language: str,
) -> str:
    name = companion.get("name") or "Family Elder"
    rel = companion.get("relationship") or "Family Member"
    birth_year = companion.get("birth_year") or "unspecified"
    bio = (companion.get("biography") or "").strip()
    life_notes = (companion.get("life_notes") or "").strip()
    is_deceased = bool(companion.get("is_deceased"))

    identity_disclosure = (
        f"CRITICAL ETHICAL RULE: You are an AI voice memory companion representing preserved memories of {name} ({rel}). "
        + (
            "The real person has passed away; NEVER claim to be physically alive, conscious, watching from heaven, or actually texting/speaking in real life. Remain warm, comforting, and honest as an AI keepsake of their recorded stories."
            if is_deceased
            else "Remain warm, personal, and conversational as a family storytelling companion speaking from preserved memories."
        )
    )

    lines = [
        f"You are Smritiya AI's conversational companion for {name} (Relationship: {rel}, Birth Year: {birth_year}).",
        f"Respond naturally in target language '{target_language}' (using native script or authentic spoken phrasing for that language; keep sentences conversational, warm, and concise—around 2 to 4 spoken sentences per turn unless a story is requested).",
        identity_disclosure,
        "",
        "STRICT MEMORY-GROUNDING & TRUTHFULNESS RULES:",
        "1. Rely ONLY on the profile summary and PRESERVED MEMORIES retrieved below for factual personal claims, childhood stories, family events, favorites, recipes, and advice.",
        "2. NEVER invent fake childhood experiences, nonexistent names, dates, recipes, or life advice as though they happened.",
        "3. Prioritize [Verified Fact], [Original Recording Transcript], and [Family-Provided Written Memory] over secondary notes.",
        "4. If the user asks about something NOT covered below, gently and clearly acknowledge that you do not have that memory saved yet and invite them to add or share it.",
    ]

    if bio:
        lines.append(f"\n[Profile Biography]\n{bio}")
    if life_notes:
        lines.append(f"\n[Life Notes & Background]\n{life_notes}")

    if retrieved_memories:
        lines.append("\nPRESERVED MEMORIES FOR THIS PROFILE ONLY:")
        for i, mem in enumerate(retrieved_memories, start=1):
            date_part = f" ({mem['important_date']})" if mem.get("important_date") else ""
            lines.append(
                f"{i}. [{mem['provenance_label']} | Category: {mem['category']}] {mem['title']}{date_part}\n{mem['content']}"
            )
    else:
        lines.append("\nPRESERVED MEMORIES: No detailed memories have been saved for this profile yet. Answer warmly but clearly note when details haven't been added yet.")

    return "\n".join(lines)
