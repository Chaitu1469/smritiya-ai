import json
import re
import sqlite3
import time
from typing import Any

from ..config import get_settings
from ..database import has_fts5
from .model_registry import MODEL_EMBEDDING_GEMMA_2
from .sarvam_advanced_services import (
    cosine_similarity,
    embed_texts_with_embeddinggemma,
    hash_text_content,
)

PROVENANCE_WEIGHTS = {
    "verified_fact": 1.35,
    "original_recording": 1.30,
    "transcribed_story": 1.20,
    "family_provided": 1.15,
    "timeline_event": 1.15,
    "conversation_note": 0.90,
    "ai_summary": 0.75,
}

PROVENANCE_LABELS = {
    "verified_fact": "Verified Fact",
    "original_recording": "Original Recording Transcript",
    "transcribed_story": "Transcribed Audio Story",
    "family_provided": "Family-Provided Written Memory",
    "timeline_event": "Verified Family Timeline Event",
    "conversation_note": "User-Approved Conversation Note",
    "ai_summary": "AI Summary (Secondary Context)",
}


def _tokenize(text: str) -> set[str]:
    words = re.findall(r"[^\W_]+", (text or "").lower(), flags=re.UNICODE)
    return {w for w in words if len(w) >= 2}


def _fts_query_string(tokens: set[str]) -> str:
    safe_terms = [re.sub(r"[^\w]", "", t) for t in sorted(tokens)]
    safe_terms = [t for t in safe_terms if len(t) >= 2]
    if not safe_terms:
        return ""
    return " OR ".join(f'"{t}"' for t in safe_terms[:10])


def _semantic_boost_for_companion(
    conn: sqlite3.Connection,
    companion_id: str,
    query_text: str,
    candidates: list[dict[str, Any]],
) -> tuple[dict[str, float], bool]:
    """
    Compute companion-isolated cosine similarity using cached `embeddinggemma-2` vectors.
    Falls back cleanly to `{}` if unconfigured, offline, or any error occurs.
    """
    settings = get_settings()
    if not settings.has_api_key or not candidates or not (query_text or "").strip():
        return {}, False
    try:
        # Read cached embeddings strictly for this companion_id
        rows = conn.execute(
            "SELECT item_kind, item_id, content_hash, embedding_json FROM memory_embeddings WHERE companion_id = ? AND model = ?",
            (companion_id, MODEL_EMBEDDING_GEMMA_2),
        ).fetchall()
        cache: dict[tuple[str, str], tuple[str, list[float]]] = {}
        for r in rows:
            try:
                cache[(r["item_kind"], r["item_id"])] = (r["content_hash"], json.loads(r["embedding_json"]))
            except Exception:
                continue

        # Limit live uncached embedding generation per turn so latency stays bounded
        missing: list[tuple[dict[str, Any], str]] = []
        for item in candidates[:24]:
            txt = f"{item['title']}\n{item['content']}"[:1800]
            h = hash_text_content(txt)
            cached = cache.get((item["kind"], item["id"]))
            if not cached or cached[0] != h:
                missing.append((item, txt))
        missing = missing[:8]

        if missing:
            new_vecs = embed_texts_with_embeddinggemma([t for _, t in missing], is_query=False)
            now_str = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            for (item, txt), vec in zip(missing, new_vecs):
                if not vec:
                    continue
                h = hash_text_content(txt)
                conn.execute(
                    """
                    INSERT INTO memory_embeddings (id, companion_id, item_kind, item_id, model, content_hash, embedding_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(companion_id, item_kind, item_id, model)
                    DO UPDATE SET content_hash = excluded.content_hash, embedding_json = excluded.embedding_json, created_at = excluded.created_at
                    """,
                    (
                        f"{companion_id[:8]}-{item['id']}",
                        companion_id,
                        item["kind"],
                        item["id"],
                        MODEL_EMBEDDING_GEMMA_2,
                        h,
                        json.dumps(vec),
                        now_str,
                    ),
                )
                cache[(item["kind"], item["id"])] = (h, vec)

        q_vecs = embed_texts_with_embeddinggemma([query_text], is_query=True)
        q_vec = q_vecs[0] if q_vecs else []
        if not q_vec:
            return {}, False

        boosts: dict[str, float] = {}
        for item in candidates:
            entry = cache.get((item["kind"], item["id"]))
            if not entry:
                continue
            sim = cosine_similarity(q_vec, entry[1])
            if sim > 0.25:
                boosts[item["fts_key"]] = round((sim - 0.25) * 6.0, 3)
        return boosts, True
    except Exception:
        return {}, False


def retrieve_companion_memories_scored(
    conn: sqlite3.Connection,
    companion_id: str,
    query_text: str,
    limit: int = 8,
    use_semantic_embeddings: bool = False,
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    """
    Hybrid SQLite FTS5 + lexical + provenance retrieval strictly isolated to `companion_id`.
    Returns `(companion, selected_memories, metrics)` including `retrieval_ms`,
    `evidence_score`, and `evidence_sufficient`.
    """
    t0 = time.perf_counter()
    comp_row = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
    if not comp_row:
        raise ValueError("Companion profile not found.")
    companion = dict(comp_row)

    candidates: list[dict[str, Any]] = []
    fts_scores: dict[str, float] = {}
    query_tokens = _tokenize(query_text)
    fts_q = _fts_query_string(query_tokens)

    if fts_q and has_fts5(conn):
        try:
            for r in conn.execute(
                """
                SELECT fact_id, bm25(companion_facts_fts) AS rank_score
                FROM companion_facts_fts
                WHERE companion_id = ? AND companion_facts_fts MATCH ?
                LIMIT 24
                """,
                (companion_id, fts_q),
            ).fetchall():
                # bm25() returns negative numbers where more negative == better match
                fts_scores[f"fact:{r[0]}"] = max(0.5, min(6.0, abs(float(r[1])) + 1.0))
        except sqlite3.OperationalError:
            pass
        try:
            for r in conn.execute(
                """
                SELECT memory_id, bm25(memories_fts) AS rank_score
                FROM memories_fts
                WHERE companion_id = ? AND memories_fts MATCH ?
                LIMIT 24
                """,
                (companion_id, fts_q),
            ).fetchall():
                fts_scores[f"mem:{r[0]}"] = max(0.5, min(6.0, abs(float(r[1])) + 1.0))
        except sqlite3.OperationalError:
            pass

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
                "fts_key": f"fact:{r['id']}",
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
                "fts_key": f"mem:{r['id']}",
                "kind": "audio_memory",
                "category": "recording",
                "provenance": prov,
                "provenance_label": PROVENANCE_LABELS.get(prov, prov),
                "title": r["title"],
                "content": content_text,
                "important_date": "",
            }
        )

    event_rows = conn.execute(
        """
        SELECT id, title, event_type, event_date, approximate_date, location, description, created_at
        FROM family_events
        WHERE companion_id = ?
        ORDER BY created_at DESC
        """,
        (companion_id,),
    ).fetchall()
    for r in event_rows:
        when_label = r["event_date"] or r["approximate_date"]
        parts = [p for p in [r["description"], f"Location: {r['location']}" if r["location"] else ""] if p]
        candidates.append(
            {
                "id": r["id"],
                "fts_key": f"event:{r['id']}",
                "kind": "family_event",
                "category": r["event_type"],
                "provenance": "timeline_event",
                "provenance_label": PROVENANCE_LABELS["timeline_event"],
                "title": r["title"],
                "content": "\n".join(parts) or r["title"],
                "important_date": when_label,
            }
        )

    semantic_boosts: dict[str, float] = {}
    semantic_active = False
    if use_semantic_embeddings:
        semantic_boosts, semantic_active = _semantic_boost_for_companion(
            conn, companion_id, query_text, candidates
        )

    scored: list[tuple[float, int, dict[str, Any]]] = []
    max_match_score = 0.0
    for idx, item in enumerate(candidates):
        haystack = f"{item['title']} {item['category']} {item['content']} {item['important_date']}"
        doc_tokens = _tokenize(haystack)
        overlap = len(query_tokens & doc_tokens)
        fts_boost = fts_scores.get(item["fts_key"], 0.0)
        sem_boost = semantic_boosts.get(item["fts_key"], 0.0)
        cat_bonus = 1.5 if item["category"].lower() in (query_text or "").lower() else 0.0
        prov_weight = PROVENANCE_WEIGHTS.get(item["provenance"], 1.0)
        match_component = (overlap * 2.0 + cat_bonus + fts_boost + sem_boost) * prov_weight
        max_match_score = max(max_match_score, match_component)
        total_score = match_component + max(0.0, 0.25 - idx * 0.01)
        clean_item = {k: v for k, v in item.items() if k != "fts_key"}
        clean_item["relevance_score"] = round(total_score, 3)
        scored.append((total_score, -idx, clean_item))

    scored.sort(key=lambda t: (t[0], t[1]), reverse=True)
    selected = [entry[2] for entry in scored[:limit]]

    # Evidence sufficiency: general greetings pass with general bio; specific questions check lexical/FTS evidence
    greeting_cues = {"hello", "hi", "namaste", "how", "doing", "today", "miss", "love"}
    is_conversational_greeting = bool(query_tokens) and len(query_tokens - greeting_cues) <= 1
    has_profile_context = bool((companion.get("biography") or "").strip() or (companion.get("life_notes") or "").strip())
    evidence_sufficient = (
        max_match_score >= 1.5
        or (is_conversational_greeting and (len(selected) > 0 or has_profile_context))
    )

    retrieval_ms = round((time.perf_counter() - t0) * 1000, 2)
    return (
        companion,
        selected,
        {
            "retrieval_ms": retrieval_ms,
            "evidence_score": round(max_match_score, 3),
            "evidence_sufficient": evidence_sufficient,
            "candidate_count": len(candidates),
            "fts5_active": has_fts5(conn),
            "semantic_embeddings_active": semantic_active,
        },
    )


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
    companion, selected, _metrics = retrieve_companion_memories_scored(
        conn, companion_id, query_text, limit=limit
    )
    return companion, selected


def build_companion_system_prompt(
    companion: dict[str, Any],
    retrieved_memories: list[dict[str, Any]],
    target_language: str,
    response_length: str = "balanced",
    evidence_sufficient: bool = True,
) -> str:
    name = companion.get("name") or "Family Elder"
    rel = companion.get("relationship") or "Family Member"
    birth_year = companion.get("birth_year") or "unspecified"
    bio = (companion.get("biography") or "").strip()
    life_notes = (companion.get("life_notes") or "").strip()
    is_deceased = bool(companion.get("is_deceased"))

    length_guidance = {
        "concise": "Keep replies brief and conversational (1 to 2 short spoken sentences).",
        "balanced": "Keep sentences conversational, warm, and natural (2 to 4 spoken sentences per turn).",
        "detailed": "Share rich storytelling detail from preserved memories while remaining warm and clear (4 to 7 sentences).",
    }.get(response_length, "Keep sentences conversational, warm, and natural (2 to 4 spoken sentences).")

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
        f"Respond naturally in target language '{target_language}' (using native script or authentic spoken phrasing for that language). {length_guidance}",
        identity_disclosure,
        "",
        "STRICT MEMORY-GROUNDING & TRUTHFULNESS RULES:",
        "1. Rely ONLY on the profile summary and PRESERVED MEMORIES retrieved below for factual personal claims, childhood stories, family events, favorites, recipes, and advice.",
        "2. NEVER invent fake childhood experiences, nonexistent names, dates, recipes, or life advice as though they happened.",
        "3. Prioritize [Verified Fact], [Original Recording Transcript], [Verified Family Timeline Event], and [Family-Provided Written Memory] over secondary notes.",
        "4. If the user asks about something NOT covered below, gently and clearly acknowledge that you do not have that memory saved yet and invite them to add or share it.",
    ]

    if not evidence_sufficient:
        lines.append(
            "NOTICE — LOW MEMORY EVIDENCE FOR THIS QUESTION: Do NOT guess specific facts or invent stories. Warmly explain which detail is not yet recorded in this profile's memory archive."
        )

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
