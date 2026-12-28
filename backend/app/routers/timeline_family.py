import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import get_db, record_audit_event, sync_fact_fts
from ..models import (
    FamilyEventCreateIn,
    FamilyEventOut,
    FamilyEventUpdateIn,
    FamilyRelationshipCreateIn,
    FamilyRelationshipOut,
    MemoryAssetOut,
    MemoryContributionOut,
    MemoryContributionReviewIn,
)
from ..services.storage_service import (
    compute_file_sha256,
    extract_image_metadata,
    safe_unlink,
    save_validated_image_upload,
)

router = APIRouter(tags=["timeline-family"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_str_list(raw: str) -> list[str]:
    try:
        v = json.loads(raw or "[]")
        return [str(x) for x in v] if isinstance(v, list) else []
    except json.JSONDecodeError:
        return []


def _row_to_event(conn, row) -> FamilyEventOut:
    keys = row.keys()
    if "joined_companion_name" in keys:
        cname = row["joined_companion_name"] or ""
    else:
        cname = ""
        if row["companion_id"]:
            comp = conn.execute(
                "SELECT name FROM companions WHERE id = ?", (row["companion_id"],)
            ).fetchone()
            if comp:
                cname = comp["name"]
    return FamilyEventOut(
        id=row["id"],
        companion_id=row["companion_id"],
        companion_name=cname,
        memory_id=row["memory_id"],
        title=row["title"],
        event_type=row["event_type"],
        event_date=row["event_date"],
        approximate_date=row["approximate_date"],
        location=row["location"],
        description=row["description"],
        participants=_parse_str_list(row["participants_json"]),
        source_reference=row["source_reference"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_contribution(conn, row) -> MemoryContributionOut:
    keys = row.keys()
    if "joined_companion_name" in keys:
        comp_name = row["joined_companion_name"] or "Unknown Companion"
    else:
        comp = conn.execute(
            "SELECT name FROM companions WHERE id = ?", (row["companion_id"],)
        ).fetchone()
        comp_name = comp["name"] if comp else "Unknown Companion"
    return MemoryContributionOut(
        id=row["id"],
        companion_id=row["companion_id"],
        companion_name=comp_name,
        contributor_name=row["contributor_name"],
        contributor_relation=row["contributor_relation"],
        contribution_type=row["contribution_type"],
        title=row["title"],
        content=row["content"],
        important_date=row["important_date"],
        media_url=(
            f"/api/contributions/{row['id']}/media"
            if row["media_path"]
            else None
        ),
        media_filename=row["media_filename"],
        consent_confirmed=bool(row["consent_confirmed"]),
        status=row["status"],
        review_note=row["review_note"],
        promoted_fact_id=row["promoted_fact_id"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _row_to_asset(row) -> MemoryAssetOut:
    return MemoryAssetOut(
        id=row["id"],
        companion_id=row["companion_id"],
        memory_id=row["memory_id"],
        fact_id=row["fact_id"],
        asset_kind=row["asset_kind"],
        title=row["title"],
        caption=row["caption"],
        person_tags=_parse_str_list(row["person_tags_json"]),
        event_label=row["event_label"],
        file_url=f"/api/assets/{row['id']}/file",
        file_name=row["file_name"],
        mime_type=row["mime_type"],
        file_size_bytes=int(row["file_size_bytes"] or 0),
        width=row["width"],
        height=row["height"],
        captured_at=row["captured_at"],
        camera_model=row["camera_model"],
        created_at=row["created_at"],
    )


# ---------- Family Memory Timeline ----------

@router.get("/api/events", response_model=list[FamilyEventOut])
def list_family_events(
    companion_id: Optional[str] = Query(default=None),
    event_type: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
) -> list[FamilyEventOut]:
    clauses: list[str] = []
    params: list[object] = []
    if companion_id and companion_id != "all":
        clauses.append("e.companion_id = ?")
        params.append(companion_id)
    if event_type and event_type != "all":
        clauses.append("e.event_type = ?")
        params.append(event_type)
    if q and q.strip():
        needle = f"%{q.strip().lower()}%"
        clauses.append(
            "(lower(e.title) LIKE ? OR lower(e.description) LIKE ? OR lower(e.location) LIKE ? "
            "OR lower(COALESCE(co.name, '')) LIKE ? OR lower(e.participants_json) LIKE ?)"
        )
        params.extend([needle] * 5)

    sql = (
        "SELECT e.*, COALESCE(co.name, '') AS joined_companion_name "
        "FROM family_events e LEFT JOIN companions co ON co.id = e.companion_id"
        + (" WHERE " + " AND ".join(clauses) if clauses else "")
        + " ORDER BY COALESCE(NULLIF(e.event_date, ''), e.approximate_date, e.created_at) ASC"
    )
    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()
        return [_row_to_event(conn, r) for r in rows]


@router.post("/api/events", response_model=FamilyEventOut, status_code=201)
def create_family_event(payload: FamilyEventCreateIn) -> FamilyEventOut:
    if not payload.title.strip():
        raise HTTPException(status_code=400, detail="Event title is required.")
    eid = str(uuid.uuid4())
    now = _now_iso()
    cid = payload.companion_id.strip() if payload.companion_id else None
    mid = payload.memory_id.strip() if payload.memory_id else None

    with get_db() as conn:
        if cid and not conn.execute("SELECT id FROM companions WHERE id = ?", (cid,)).fetchone():
            raise HTTPException(status_code=404, detail="Selected companion was not found.")
        conn.execute(
            """
            INSERT INTO family_events (
                id, companion_id, memory_id, title, event_type, event_date, approximate_date,
                location, description, participants_json, source_reference, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                eid,
                cid,
                mid,
                payload.title.strip(),
                payload.event_type.strip() or "celebration",
                payload.event_date.strip(),
                payload.approximate_date.strip(),
                payload.location.strip(),
                payload.description.strip(),
                json.dumps([p.strip() for p in payload.participants if p.strip()]),
                payload.source_reference.strip(),
                now,
                now,
            ),
        )
        record_audit_event(conn, "timeline_event_created", "family_event", eid, detail=payload.title.strip())
        row = conn.execute("SELECT * FROM family_events WHERE id = ?", (eid,)).fetchone()
        return _row_to_event(conn, row)


@router.patch("/api/events/{event_id}", response_model=FamilyEventOut)
def update_family_event(event_id: str, payload: FamilyEventUpdateIn) -> FamilyEventOut:
    updates = payload.model_dump(exclude_unset=True)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM family_events WHERE id = ?", (event_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Timeline event not found.")
        if not updates:
            return _row_to_event(conn, row)
        sets = []
        params = []
        for k, v in updates.items():
            if k == "participants":
                sets.append("participants_json = ?")
                params.append(json.dumps([str(p).strip() for p in (v or []) if str(p).strip()]))
            else:
                sets.append(f"{k} = ?")
                params.append(v)
        sets.append("updated_at = ?")
        params.append(_now_iso())
        params.append(event_id)
        conn.execute(f"UPDATE family_events SET {', '.join(sets)} WHERE id = ?", params)
        updated = conn.execute("SELECT * FROM family_events WHERE id = ?", (event_id,)).fetchone()
        return _row_to_event(conn, updated)


@router.delete("/api/events/{event_id}")
def delete_family_event(event_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT id, title FROM family_events WHERE id = ?", (event_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Timeline event not found.")
        conn.execute("DELETE FROM family_events WHERE id = ?", (event_id,))
        record_audit_event(conn, "timeline_event_deleted", "family_event", event_id, detail=row["title"])
    return {"deleted": True, "event_id": event_id}


# ---------- Family Memory Contributions & Review ----------

@router.get("/api/contributions", response_model=list[MemoryContributionOut])
def list_contributions(
    companion_id: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
) -> list[MemoryContributionOut]:
    clauses: list[str] = []
    params: list[object] = []
    if companion_id and companion_id != "all":
        clauses.append("c.companion_id = ?")
        params.append(companion_id)
    if status and status != "all":
        clauses.append("c.status = ?")
        params.append(status)

    sql = (
        "SELECT c.*, COALESCE(co.name, 'Unknown Companion') AS joined_companion_name "
        "FROM memory_contributions c LEFT JOIN companions co ON co.id = c.companion_id"
        + (" WHERE " + " AND ".join(clauses) if clauses else "")
        + " ORDER BY c.created_at DESC"
    )
    with get_db() as conn:
        rows = conn.execute(sql, params).fetchall()
        return [_row_to_contribution(conn, r) for r in rows]


@router.post("/api/contributions", response_model=MemoryContributionOut, status_code=201)
async def create_contribution(
    companion_id: str = Form(...),
    contributor_name: str = Form(...),
    contributor_relation: str = Form(default=""),
    contribution_type: str = Form(default="story"),
    title: str = Form(...),
    content: str = Form(...),
    important_date: str = Form(default=""),
    consent_confirmed: bool = Form(default=False),
    photo: Optional[UploadFile] = File(default=None),
) -> MemoryContributionOut:
    if not consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Contributor permission must be confirmed before submitting a family memory contribution.",
        )
    if not contributor_name.strip() or not title.strip() or not content.strip():
        raise HTTPException(status_code=400, detail="Contributor name, title, and content are required.")

    settings = get_settings()
    contrib_id = str(uuid.uuid4())
    media_path = ""
    media_filename = ""
    if photo is not None and photo.filename:
        saved, safe_name, _mime, _sz = await save_validated_image_upload(
            photo, settings.photos_dir, f"contrib-{contrib_id}"
        )
        media_path = str(saved)
        media_filename = safe_name

    now = _now_iso()
    with get_db() as conn:
        comp = conn.execute("SELECT id FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            safe_unlink(media_path)
            raise HTTPException(status_code=404, detail="Companion profile not found.")
        conn.execute(
            """
            INSERT INTO memory_contributions (
                id, companion_id, contributor_name, contributor_relation, contribution_type,
                title, content, important_date, media_path, media_filename,
                consent_confirmed, status, review_note, promoted_fact_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending', '', '', ?, ?)
            """,
            (
                contrib_id,
                companion_id,
                contributor_name.strip(),
                contributor_relation.strip(),
                contribution_type.strip() or "story",
                title.strip(),
                content.strip(),
                important_date.strip(),
                media_path,
                media_filename,
                now,
                now,
            ),
        )
        record_audit_event(
            conn,
            "contribution_submitted",
            "memory_contribution",
            contrib_id,
            actor=contributor_name.strip(),
            detail=f"Submitted '{title.strip()}' for companion {companion_id[:8]}",
        )
        row = conn.execute("SELECT * FROM memory_contributions WHERE id = ?", (contrib_id,)).fetchone()
        return _row_to_contribution(conn, row)


@router.get("/api/contributions/{contrib_id}/media")
def get_contribution_media(contrib_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT media_path, media_filename FROM memory_contributions WHERE id = ?",
            (contrib_id,),
        ).fetchone()
        if not row or not row["media_path"]:
            raise HTTPException(status_code=404, detail="Contribution attachment not found.")
    path = Path(row["media_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Contribution media missing on disk.")
    return FileResponse(path=str(path), filename=row["media_filename"] or "attachment.jpg")


@router.post("/api/contributions/{contrib_id}/review", response_model=MemoryContributionOut)
def review_contribution(
    contrib_id: str, payload: MemoryContributionReviewIn
) -> MemoryContributionOut:
    action = payload.action.strip().lower()
    if action not in ("approve", "reject"):
        raise HTTPException(status_code=400, detail="Review action must be 'approve' or 'reject'.")

    now = _now_iso()
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM memory_contributions WHERE id = ?", (contrib_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Contribution not found.")

        promoted_id = row["promoted_fact_id"]
        if action == "approve" and not promoted_id:
            promoted_id = str(uuid.uuid4())
            attribution = (
                f"{row['content']}\n\n[Contributed by {row['contributor_name']}"
                + (f" ({row['contributor_relation']})" if row["contributor_relation"] else "")
                + "]"
            )
            conn.execute(
                """
                INSERT INTO companion_facts (
                    id, companion_id, category, provenance, source_type, title, content,
                    language_code, media_path, media_filename, important_date,
                    is_favorite, is_verified_approved, created_at, updated_at
                ) VALUES (?, ?, ?, 'family_provided', 'contribution_approved', ?, ?, 'en-IN', ?, ?, ?, 0, 1, ?, ?)
                """,
                (
                    promoted_id,
                    row["companion_id"],
                    row["contribution_type"],
                    row["title"],
                    attribution,
                    row["media_path"],
                    row["media_filename"],
                    row["important_date"],
                    now,
                    now,
                ),
            )
            sync_fact_fts(conn, promoted_id)

        new_status = "approved" if action == "approve" else "rejected"
        conn.execute(
            """
            UPDATE memory_contributions
            SET status = ?, review_note = ?, promoted_fact_id = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, payload.review_note.strip(), promoted_id, now, contrib_id),
        )
        record_audit_event(
            conn,
            f"contribution_{new_status}",
            "memory_contribution",
            contrib_id,
            detail=f"{row['title']} ({new_status})",
        )
        updated = conn.execute(
            "SELECT * FROM memory_contributions WHERE id = ?", (contrib_id,)
        ).fetchone()
        return _row_to_contribution(conn, updated)


@router.delete("/api/contributions/{contrib_id}")
def delete_contribution(contrib_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT media_path, promoted_fact_id FROM memory_contributions WHERE id = ?",
            (contrib_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Contribution not found.")
        if not row["promoted_fact_id"] and row["media_path"]:
            safe_unlink(row["media_path"])
        conn.execute("DELETE FROM memory_contributions WHERE id = ?", (contrib_id,))
    return {"deleted": True, "contribution_id": contrib_id}


# ---------- Family Memory Graph & Photo Assets ----------

@router.get("/api/graph")
def get_family_memory_graph(
    companion_id: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
) -> dict[str, object]:
    nodes: dict[str, dict[str, str]] = {}
    edges: list[dict[str, str]] = []

    with get_db() as conn:
        rel_rows = conn.execute("SELECT * FROM family_relationships ORDER BY created_at DESC").fetchall()
        explicit_rels = [
            FamilyRelationshipOut(
                id=r["id"],
                companion_id=r["companion_id"],
                source_kind=r["source_kind"],
                source_id=r["source_id"],
                source_label=r["source_label"],
                relation_label=r["relation_label"],
                target_kind=r["target_kind"],
                target_id=r["target_id"],
                target_label=r["target_label"],
                notes=r["notes"],
                created_at=r["created_at"],
            )
            for r in rel_rows
            if not companion_id or companion_id == "all" or r["companion_id"] == companion_id
        ]

        comp_query = "SELECT id, name, relationship FROM companions"
        comp_params: tuple = ()
        if companion_id and companion_id != "all":
            comp_query += " WHERE id = ?"
            comp_params = (companion_id,)
        for c in conn.execute(comp_query, comp_params).fetchall():
            nid = f"companion:{c['id']}"
            nodes[nid] = {"id": nid, "kind": "companion", "label": c["name"], "subtitle": c["relationship"] or "Family"}

        for r in explicit_rels:
            s_id = r.source_id or f"{r.source_kind}:{r.source_label.lower()}"
            t_id = r.target_id or f"{r.target_kind}:{r.target_label.lower()}"
            nodes.setdefault(s_id, {"id": s_id, "kind": r.source_kind, "label": r.source_label, "subtitle": r.source_kind})
            nodes.setdefault(t_id, {"id": t_id, "kind": r.target_kind, "label": r.target_label, "subtitle": r.target_kind})
            edges.append({"id": r.id, "source": s_id, "target": t_id, "label": r.relation_label})

        # Derive dynamic graph connections strictly from saved memories, events, and photo tags
        mem_rows = conn.execute("SELECT id, companion_id, title, people_json, places_json FROM memories").fetchall()
        for m in mem_rows:
            if companion_id and companion_id != "all" and m["companion_id"] != companion_id:
                continue
            mid = f"recording:{m['id']}"
            nodes[mid] = {"id": mid, "kind": "recording", "label": m["title"], "subtitle": "Voice Recording"}
            if m["companion_id"] and f"companion:{m['companion_id']}" in nodes:
                edges.append({"id": f"e-{mid}-c", "source": f"companion:{m['companion_id']}", "target": mid, "label": "spoke_story"})
            for person in _parse_str_list(m["people_json"]):
                pid = f"person:{person.lower()}"
                nodes.setdefault(pid, {"id": pid, "kind": "person", "label": person, "subtitle": "Person Mentioned"})
                edges.append({"id": f"e-{mid}-{pid}", "source": mid, "target": pid, "label": "mentions_person"})
            for place in _parse_str_list(m["places_json"]):
                plid = f"place:{place.lower()}"
                nodes.setdefault(plid, {"id": plid, "kind": "place", "label": place, "subtitle": "Place"})
                edges.append({"id": f"e-{mid}-{plid}", "source": mid, "target": plid, "label": "set_in_place"})

        ev_rows = conn.execute("SELECT id, companion_id, title, location, participants_json FROM family_events").fetchall()
        for ev in ev_rows:
            if companion_id and companion_id != "all" and ev["companion_id"] != companion_id:
                continue
            evid = f"event:{ev['id']}"
            nodes[evid] = {"id": evid, "kind": "event", "label": ev["title"], "subtitle": "Timeline Event"}
            if ev["companion_id"] and f"companion:{ev['companion_id']}" in nodes:
                edges.append({"id": f"e-{evid}-c", "source": f"companion:{ev['companion_id']}", "target": evid, "label": "lived_event"})
            if ev["location"]:
                plid = f"place:{ev['location'].lower()}"
                nodes.setdefault(plid, {"id": plid, "kind": "place", "label": ev["location"], "subtitle": "Location"})
                edges.append({"id": f"e-{evid}-{plid}", "source": evid, "target": plid, "label": "took_place_in"})
            for person in _parse_str_list(ev["participants_json"]):
                pid = f"person:{person.lower()}"
                nodes.setdefault(pid, {"id": pid, "kind": "person", "label": person, "subtitle": "Participant"})
                edges.append({"id": f"e-{evid}-{pid}", "source": evid, "target": pid, "label": "participant"})

        asset_rows = conn.execute("SELECT id, companion_id, title, event_label, person_tags_json FROM memory_assets").fetchall()
        for a in asset_rows:
            if companion_id and companion_id != "all" and a["companion_id"] != companion_id:
                continue
            aid = f"photograph:{a['id']}"
            nodes[aid] = {"id": aid, "kind": "photograph", "label": a["title"], "subtitle": "Photograph"}
            if a["companion_id"] and f"companion:{a['companion_id']}" in nodes:
                edges.append({"id": f"e-{aid}-c", "source": f"companion:{a['companion_id']}", "target": aid, "label": "featured_in"})
            for person in _parse_str_list(a["person_tags_json"]):
                pid = f"person:{person.lower()}"
                nodes.setdefault(pid, {"id": pid, "kind": "person", "label": person, "subtitle": "Tagged Person"})
                edges.append({"id": f"e-{aid}-{pid}", "source": aid, "target": pid, "label": "tagged_in_photo"})

    node_list = list(nodes.values())
    if q and q.strip():
        needle = q.strip().lower()
        matched_ids = {n["id"] for n in node_list if needle in n["label"].lower() or needle in n["kind"].lower()}
        connected = set(matched_ids)
        for e in edges:
            if e["source"] in matched_ids or e["target"] in matched_ids:
                connected.add(e["source"])
                connected.add(e["target"])
        node_list = [n for n in node_list if n["id"] in connected]
        edges = [e for e in edges if e["source"] in connected and e["target"] in connected]

    return {
        "nodes": node_list,
        "edges": edges,
        "relationships": [r.model_dump() for r in explicit_rels],
    }


@router.post("/api/graph/relationships", response_model=FamilyRelationshipOut, status_code=201)
def create_family_relationship(payload: FamilyRelationshipCreateIn) -> FamilyRelationshipOut:
    if not payload.source_label.strip() or not payload.relation_label.strip() or not payload.target_label.strip():
        raise HTTPException(status_code=400, detail="Source, relation, and target labels are required.")
    rid = str(uuid.uuid4())
    now = _now_iso()
    cid = payload.companion_id.strip() if payload.companion_id else None
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO family_relationships (
                id, companion_id, source_kind, source_id, source_label, relation_label,
                target_kind, target_id, target_label, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rid,
                cid,
                payload.source_kind.strip() or "person",
                payload.source_id.strip(),
                payload.source_label.strip(),
                payload.relation_label.strip(),
                payload.target_kind.strip() or "person",
                payload.target_id.strip(),
                payload.target_label.strip(),
                payload.notes.strip(),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM family_relationships WHERE id = ?", (rid,)).fetchone()
    return FamilyRelationshipOut(
        id=row["id"],
        companion_id=row["companion_id"],
        source_kind=row["source_kind"],
        source_id=row["source_id"],
        source_label=row["source_label"],
        relation_label=row["relation_label"],
        target_kind=row["target_kind"],
        target_id=row["target_id"],
        target_label=row["target_label"],
        notes=row["notes"],
        created_at=row["created_at"],
    )


@router.delete("/api/graph/relationships/{rel_id}")
def delete_family_relationship(rel_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT id FROM family_relationships WHERE id = ?", (rel_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Relationship link not found.")
        conn.execute("DELETE FROM family_relationships WHERE id = ?", (rel_id,))
    return {"deleted": True, "relationship_id": rel_id}


@router.get("/api/assets", response_model=list[MemoryAssetOut])
def list_memory_assets(
    companion_id: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
) -> list[MemoryAssetOut]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM memory_assets ORDER BY created_at DESC").fetchall()
    assets = [_row_to_asset(r) for r in rows]
    if companion_id and companion_id != "all":
        assets = [a for a in assets if a.companion_id == companion_id]
    if q and q.strip():
        needle = q.strip().lower()
        assets = [
            a
            for a in assets
            if needle in a.title.lower()
            or needle in a.caption.lower()
            or needle in a.event_label.lower()
            or any(needle in p.lower() for p in a.person_tags)
        ]
    return assets


@router.post("/api/assets", response_model=MemoryAssetOut, status_code=201)
async def upload_photo_asset(
    file: UploadFile = File(...),
    title: str = Form(...),
    caption: str = Form(default=""),
    companion_id: str = Form(default=""),
    memory_id: str = Form(default=""),
    person_tags: str = Form(default=""),
    event_label: str = Form(default=""),
) -> MemoryAssetOut:
    if not title.strip():
        raise HTTPException(status_code=400, detail="Photograph title is required.")
    settings = get_settings()
    asset_id = str(uuid.uuid4())
    saved, safe_name, mime_type, size_bytes = await save_validated_image_upload(
        file, settings.photos_dir, f"asset-{asset_id}"
    )
    raw = saved.read_bytes()
    file_hash = compute_file_sha256(saved)
    meta = extract_image_metadata(raw, saved.suffix)
    cid = companion_id.strip() or None
    mid = memory_id.strip() or None
    tags = [t.strip() for t in person_tags.split(",") if t.strip()]
    now = _now_iso()

    with get_db() as conn:
        if file_hash:
            dup = conn.execute(
                "SELECT id, title FROM memory_assets WHERE file_hash = ? AND COALESCE(companion_id, '') = COALESCE(?, '') LIMIT 1",
                (file_hash, cid),
            ).fetchone()
            if dup:
                safe_unlink(str(saved))
                raise HTTPException(
                    status_code=409,
                    detail=f"Duplicate photograph already archived as '{dup['title']}'.",
                )
        conn.execute(
            """
            INSERT INTO memory_assets (
                id, companion_id, memory_id, asset_kind, title, caption, person_tags_json,
                event_label, file_path, file_name, mime_type, file_size_bytes, file_hash,
                width, height, captured_at, camera_model, created_at
            ) VALUES (?, ?, ?, 'photograph', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                asset_id,
                cid,
                mid,
                title.strip(),
                caption.strip(),
                json.dumps(tags),
                event_label.strip(),
                str(saved),
                safe_name,
                mime_type,
                size_bytes,
                file_hash,
                meta.get("width"),
                meta.get("height"),
                str(meta.get("captured_at") or ""),
                str(meta.get("camera_model") or ""),
                now,
            ),
        )
        record_audit_event(conn, "photo_asset_uploaded", "memory_asset", asset_id, detail=title.strip())
        row = conn.execute("SELECT * FROM memory_assets WHERE id = ?", (asset_id,)).fetchone()
    return _row_to_asset(row)


@router.get("/api/assets/{asset_id}/file")
def get_asset_file(asset_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT file_path, file_name, mime_type FROM memory_assets WHERE id = ?", (asset_id,)
        ).fetchone()
        if not row or not row["file_path"]:
            raise HTTPException(status_code=404, detail="Photograph asset not found.")
    path = Path(row["file_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Photograph file missing on disk.")
    return FileResponse(path=str(path), media_type=row["mime_type"], filename=row["file_name"])


@router.delete("/api/assets/{asset_id}")
def delete_asset(asset_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT file_path, title FROM memory_assets WHERE id = ?", (asset_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Photograph asset not found.")
        safe_unlink(row["file_path"])
        conn.execute("DELETE FROM memory_assets WHERE id = ?", (asset_id,))
        record_audit_event(conn, "photo_asset_deleted", "memory_asset", asset_id, detail=row["title"])
    return {"deleted": True, "asset_id": asset_id}
