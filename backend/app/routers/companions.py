import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse

from ..config import get_settings
from ..database import (
    delete_companion_fts,
    delete_fact_fts,
    get_db,
    record_audit_event,
    sync_fact_fts,
)
from ..models import (
    CompanionFactCreateIn,
    CompanionFactOut,
    CompanionFactUpdateIn,
    CompanionOut,
    CompanionUpdateIn,
)
from ..services.sarvam_client import SarvamServiceError, get_sarvam_client
from ..services.storage_service import safe_unlink, save_validated_image_upload
from ..services.voice_bridge_service import DEFAULT_BULBUL_SPEAKER_BY_LANG
from ..services.voice_cloning_service import SUPPORTED_CLONING_LANGUAGES

router = APIRouter(prefix="/api/companions", tags=["companions"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


_COMPANION_SELECT_SQL = """
    SELECT
        c.*,
        COALESCE(vp.status, 'none') AS joined_voice_status,
        COALESCE(vp.sarvam_voice_id, '') AS joined_sarvam_voice_id,
        (SELECT COUNT(*) FROM companion_facts cf WHERE cf.companion_id = c.id) AS joined_fact_count,
        (SELECT COUNT(*) FROM memories m WHERE m.companion_id = c.id) AS joined_audio_count,
        (SELECT COUNT(*) FROM conversations cv WHERE cv.companion_id = c.id) AS joined_conv_count
    FROM companions c
    LEFT JOIN voice_profiles vp ON vp.id = c.voice_profile_id
"""


def _joined_row_to_companion(row) -> CompanionOut:
    cid = row["id"]
    return CompanionOut(
        id=cid,
        name=row["name"],
        relationship=row["relationship"],
        photo_url=f"/api/companions/{cid}/photo" if row["photo_path"] else None,
        photo_filename=row["photo_filename"],
        preferred_language=row["preferred_language"],
        biography=row["biography"],
        birth_year=row["birth_year"],
        life_notes=row["life_notes"],
        is_deceased=bool(row["is_deceased"]),
        is_legacy_self=bool(row["is_legacy_self"]),
        voice_profile_id=row["voice_profile_id"],
        voice_mode=row["voice_mode"],
        bulbul_speaker=row["bulbul_speaker"],
        voice_status=row["joined_voice_status"],
        sarvam_voice_id=row["joined_sarvam_voice_id"],
        consent_authorizer_name=row["consent_authorizer_name"],
        consent_authorizer_relation=row["consent_authorizer_relation"],
        consent_scope=row["consent_scope"],
        consent_authorized_at=row["consent_authorized_at"],
        consent_evidence_note=row["consent_evidence_note"],
        access_rule=row["access_rule"],
        is_archived=bool(row["is_archived"]) if "is_archived" in row.keys() else False,
        memory_count=int(row["joined_fact_count"] or 0) + int(row["joined_audio_count"] or 0),
        conversation_count=int(row["joined_conv_count"] or 0),
        last_conversation_at=row["last_conversation_at"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def _fetch_companion_out(conn, companion_id: str) -> CompanionOut:
    row = conn.execute(f"{_COMPANION_SELECT_SQL} WHERE c.id = ?", (companion_id,)).fetchone()
    return _joined_row_to_companion(row)


def _row_to_fact(row) -> CompanionFactOut:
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
        media_url=(
            f"/api/companions/{row['companion_id']}/facts/{row['id']}/media"
            if row["media_path"]
            else None
        ),
        media_filename=row["media_filename"],
        important_date=row["important_date"],
        is_favorite=bool(row["is_favorite"]),
        is_verified_approved=bool(row["is_verified_approved"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("", response_model=list[CompanionOut])
def list_companions(include_archived: bool = False) -> list[CompanionOut]:
    with get_db() as conn:
        if include_archived:
            rows = conn.execute(
                f"{_COMPANION_SELECT_SQL} ORDER BY c.is_archived ASC, COALESCE(NULLIF(c.last_conversation_at, ''), c.updated_at) DESC"
            ).fetchall()
        else:
            rows = conn.execute(
                f"{_COMPANION_SELECT_SQL} WHERE COALESCE(c.is_archived, 0) = 0 ORDER BY COALESCE(NULLIF(c.last_conversation_at, ''), c.updated_at) DESC"
            ).fetchall()
        return [_joined_row_to_companion(r) for r in rows]


@router.post("", response_model=CompanionOut, status_code=201)
async def create_companion(
    name: str = Form(...),
    relationship: str = Form(default=""),
    preferred_language: str = Form(default="te-IN"),
    biography: str = Form(default=""),
    birth_year: str = Form(default=""),
    life_notes: str = Form(default=""),
    is_deceased: bool = Form(default=False),
    is_legacy_self: bool = Form(default=False),
    voice_profile_id: str = Form(default=""),
    voice_mode: str = Form(default="cloned_voice"),
    bulbul_speaker: str = Form(default=""),
    consent_authorizer_name: str = Form(default=""),
    consent_authorizer_relation: str = Form(default=""),
    consent_scope: str = Form(default="private_family_companion"),
    consent_evidence_note: str = Form(default=""),
    access_rule: str = Form(default="private_owner"),
    consent_confirmed: bool = Form(default=False),
    photo: Optional[UploadFile] = File(default=None),
) -> CompanionOut:
    clean_name = name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Companion name is required.")
    if voice_mode == "cloned_voice" and voice_profile_id.strip() and not consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Documented authorization and consent confirmation are required before linking a cloned voice profile.",
        )
    if is_deceased and voice_profile_id.strip() and not consent_evidence_note.strip():
        raise HTTPException(
            status_code=400,
            detail="For a deceased loved one with voice cloning, document lawful family authorization or prior consent details.",
        )

    settings = get_settings()
    cid = str(uuid.uuid4())
    photo_path = ""
    photo_filename = ""
    if photo is not None and photo.filename:
        saved, safe_name, _mime, _size = await save_validated_image_upload(
            photo, settings.photos_dir, cid
        )
        photo_path = str(saved)
        photo_filename = safe_name

    now = _now_iso()
    vp_id = voice_profile_id.strip() or None
    authorizer = consent_authorizer_name.strip() or clean_name

    with get_db() as conn:
        dup = conn.execute(
            """
            SELECT id FROM companions
            WHERE lower(trim(name)) = lower(?)
              AND lower(trim(relationship)) = lower(?)
              AND COALESCE(is_archived, 0) = 0
            """,
            (clean_name, relationship.strip()),
        ).fetchone()
        if dup:
            safe_unlink(photo_path)
            raise HTTPException(
                status_code=409,
                detail=f"An active companion profile for '{clean_name}' ({relationship.strip() or 'family'}) already exists.",
            )
        if vp_id:
            vp = conn.execute("SELECT id FROM voice_profiles WHERE id = ?", (vp_id,)).fetchone()
            if not vp:
                safe_unlink(photo_path)
                raise HTTPException(status_code=404, detail="Linked voice profile not found.")
        conn.execute(
            """
            INSERT INTO companions (
                id, name, relationship, photo_path, photo_filename, preferred_language,
                biography, birth_year, life_notes, is_deceased, is_legacy_self,
                voice_profile_id, voice_mode, bulbul_speaker,
                consent_authorizer_name, consent_authorizer_relation, consent_scope,
                consent_authorized_at, consent_evidence_note, access_rule,
                last_conversation_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
            """,
            (
                cid,
                clean_name,
                relationship.strip(),
                photo_path,
                photo_filename,
                preferred_language.strip() or "te-IN",
                biography.strip(),
                birth_year.strip(),
                life_notes.strip(),
                1 if is_deceased else 0,
                1 if is_legacy_self else 0,
                vp_id,
                voice_mode if voice_mode in ("cloned_voice", "bulbul_preset") else "cloned_voice",
                bulbul_speaker.strip(),
                authorizer,
                consent_authorizer_relation.strip(),
                consent_scope.strip() or "private_family_companion",
                now if consent_confirmed else "",
                consent_evidence_note.strip(),
                access_rule.strip() or "private_owner",
                now,
                now,
            ),
        )
        if vp_id:
            conn.execute("UPDATE voice_profiles SET companion_id = ? WHERE id = ?", (cid, vp_id))
        record_audit_event(
            conn,
            "companion_created",
            "companion",
            cid,
            actor=authorizer,
            detail=f"Created companion '{clean_name}' (voice_mode={voice_mode}, deceased={is_deceased})",
        )
        return _fetch_companion_out(conn, cid)


@router.get("/{companion_id}", response_model=CompanionOut)
def get_companion(companion_id: str) -> CompanionOut:
    with get_db() as conn:
        row = conn.execute(f"{_COMPANION_SELECT_SQL} WHERE c.id = ?", (companion_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Companion not found.")
        return _joined_row_to_companion(row)


@router.patch("/{companion_id}", response_model=CompanionOut)
def update_companion(companion_id: str, payload: CompanionUpdateIn) -> CompanionOut:
    updates = payload.model_dump(exclude_unset=True)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Companion not found.")
        if not updates:
            return _fetch_companion_out(conn, companion_id)

        if "name" in updates or "relationship" in updates:
            next_name = str(updates.get("name", row["name"])).strip()
            next_rel = str(updates.get("relationship", row["relationship"])).strip()
            if not next_name:
                raise HTTPException(status_code=400, detail="Companion name cannot be empty.")
            dup = conn.execute(
                """
                SELECT id FROM companions
                WHERE id != ?
                  AND lower(trim(name)) = lower(?)
                  AND lower(trim(relationship)) = lower(?)
                  AND COALESCE(is_archived, 0) = 0
                """,
                (companion_id, next_name, next_rel),
            ).fetchone()
            if dup:
                raise HTTPException(
                    status_code=409,
                    detail=f"Another active companion for '{next_name}' ({next_rel or 'family'}) already exists.",
                )

        sets = []
        params = []
        for k, v in updates.items():
            if k in ("is_deceased", "is_legacy_self", "is_archived"):
                sets.append(f"{k} = ?")
                params.append(1 if v else 0)
            elif k in ("name", "relationship") and v is not None:
                sets.append(f"{k} = ?")
                params.append(str(v).strip())
            else:
                sets.append(f"{k} = ?")
                params.append(v)
        sets.append("updated_at = ?")
        params.append(_now_iso())
        params.append(companion_id)
        conn.execute(f"UPDATE companions SET {', '.join(sets)} WHERE id = ?", params)
        if "is_archived" in updates:
            record_audit_event(
                conn,
                "companion_archived" if updates["is_archived"] else "companion_unarchived",
                "companion",
                companion_id,
                detail=f"{'Archived' if updates['is_archived'] else 'Restored'} companion '{row['name']}'",
            )
        if updates.get("voice_profile_id"):
            conn.execute(
                "UPDATE voice_profiles SET companion_id = ? WHERE id = ?",
                (companion_id, updates["voice_profile_id"]),
            )
        return _fetch_companion_out(conn, companion_id)


@router.put("/{companion_id}/photo", response_model=CompanionOut)
async def upload_companion_photo(
    companion_id: str, photo: UploadFile = File(...)
) -> CompanionOut:
    settings = get_settings()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Companion not found.")
        old_path = row["photo_path"]

    saved, safe_name, _mime, _size = await save_validated_image_upload(
        photo, settings.photos_dir, companion_id
    )
    if old_path and old_path != str(saved):
        safe_unlink(old_path)

    with get_db() as conn:
        conn.execute(
            "UPDATE companions SET photo_path = ?, photo_filename = ?, updated_at = ? WHERE id = ?",
            (str(saved), safe_name, _now_iso(), companion_id),
        )
        return _fetch_companion_out(conn, companion_id)


@router.get("/{companion_id}/photo")
def get_companion_photo(companion_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute("SELECT photo_path, photo_filename FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not row or not row["photo_path"]:
            raise HTTPException(status_code=404, detail="Companion photograph not found.")
    path = Path(row["photo_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Companion photograph missing on disk.")
    return FileResponse(path=str(path), filename=row["photo_filename"] or "photo.jpg")


@router.delete("/{companion_id}")
def delete_companion(companion_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Companion not found.")
        photo_path = row["photo_path"]
        fact_media = conn.execute(
            "SELECT media_path FROM companion_facts WHERE companion_id = ? AND media_path != ''",
            (companion_id,),
        ).fetchall()
        turn_audio = conn.execute(
            "SELECT audio_path FROM conversation_turns WHERE companion_id = ? AND audio_path != ''",
            (companion_id,),
        ).fetchall()
        legacy_audio = conn.execute(
            "SELECT audio_path FROM legacy_messages WHERE companion_id = ? AND audio_path != ''",
            (companion_id,),
        ).fetchall()
        conn.execute("DELETE FROM companions WHERE id = ?", (companion_id,))
        delete_companion_fts(conn, companion_id)
        record_audit_event(
            conn,
            "companion_deleted",
            "companion",
            companion_id,
            detail=f"Permanently deleted companion '{row['name']}' and associated isolated records",
        )

    safe_unlink(photo_path)
    for r in fact_media:
        safe_unlink(r["media_path"])
    for r in turn_audio:
        safe_unlink(r["audio_path"])
    for r in legacy_audio:
        safe_unlink(r["audio_path"])
    return {"deleted": True, "companion_id": companion_id}


# ---------- Individual Isolated Memory Facts / Stories ----------

@router.get("/{companion_id}/facts", response_model=list[CompanionFactOut])
def list_companion_facts(companion_id: str, category: Optional[str] = None) -> list[CompanionFactOut]:
    with get_db() as conn:
        if category and category != "all":
            rows = conn.execute(
                "SELECT * FROM companion_facts WHERE companion_id = ? AND category = ? ORDER BY is_favorite DESC, created_at DESC",
                (companion_id, category),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM companion_facts WHERE companion_id = ? ORDER BY is_favorite DESC, created_at DESC",
                (companion_id,),
            ).fetchall()
    return [_row_to_fact(r) for r in rows]


@router.post("/{companion_id}/facts", response_model=CompanionFactOut, status_code=201)
def create_companion_fact(companion_id: str, payload: CompanionFactCreateIn) -> CompanionFactOut:
    if not payload.title.strip() or not payload.content.strip():
        raise HTTPException(status_code=400, detail="Both memory title and story content are required.")
    fact_id = str(uuid.uuid4())
    now = _now_iso()
    with get_db() as conn:
        comp = conn.execute("SELECT id FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            raise HTTPException(status_code=404, detail="Companion not found.")
        conn.execute(
            """
            INSERT INTO companion_facts (
                id, companion_id, category, provenance, source_type, title, content,
                language_code, important_date, is_favorite, is_verified_approved, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'written', ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                fact_id,
                companion_id,
                payload.category.strip() or "story",
                payload.provenance.strip() or "family_provided",
                payload.title.strip(),
                payload.content.strip(),
                payload.language_code.strip() or "en-IN",
                payload.important_date.strip(),
                1 if payload.is_favorite else 0,
                now,
                now,
            ),
        )
        sync_fact_fts(conn, fact_id)
        row = conn.execute("SELECT * FROM companion_facts WHERE id = ?", (fact_id,)).fetchone()
    return _row_to_fact(row)


@router.post("/{companion_id}/facts/with-photo", response_model=CompanionFactOut, status_code=201)
async def create_companion_fact_with_photo(
    companion_id: str,
    title: str = Form(...),
    content: str = Form(...),
    category: str = Form(default="photograph"),
    provenance: str = Form(default="family_provided"),
    language_code: str = Form(default="en-IN"),
    important_date: str = Form(default=""),
    photo: UploadFile = File(...),
) -> CompanionFactOut:
    if not title.strip() or not content.strip():
        raise HTTPException(status_code=400, detail="Memory title and caption/story are required.")
    settings = get_settings()
    fact_id = str(uuid.uuid4())
    saved, safe_name, _mime, _size = await save_validated_image_upload(
        photo, settings.photos_dir, f"fact-{fact_id}"
    )
    now = _now_iso()
    with get_db() as conn:
        comp = conn.execute("SELECT id FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            safe_unlink(str(saved))
            raise HTTPException(status_code=404, detail="Companion not found.")
        conn.execute(
            """
            INSERT INTO companion_facts (
                id, companion_id, category, provenance, source_type, title, content,
                language_code, media_path, media_filename, important_date, is_favorite, is_verified_approved, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'written', ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
            """,
            (
                fact_id,
                companion_id,
                category.strip() or "photograph",
                provenance.strip() or "family_provided",
                title.strip(),
                content.strip(),
                language_code.strip() or "en-IN",
                str(saved),
                safe_name,
                important_date.strip(),
                now,
                now,
            ),
        )
        sync_fact_fts(conn, fact_id)
        row = conn.execute("SELECT * FROM companion_facts WHERE id = ?", (fact_id,)).fetchone()
    return _row_to_fact(row)


@router.get("/{companion_id}/facts/{fact_id}/media")
def get_fact_media(companion_id: str, fact_id: str) -> FileResponse:
    with get_db() as conn:
        row = conn.execute(
            "SELECT media_path, media_filename FROM companion_facts WHERE id = ? AND companion_id = ?",
            (fact_id, companion_id),
        ).fetchone()
        if not row or not row["media_path"]:
            raise HTTPException(status_code=404, detail="Memory photo not found.")
    path = Path(row["media_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Memory photo missing on disk.")
    return FileResponse(path=str(path), filename=row["media_filename"] or "memory.jpg")


@router.patch("/{companion_id}/facts/{fact_id}", response_model=CompanionFactOut)
def update_companion_fact(
    companion_id: str, fact_id: str, payload: CompanionFactUpdateIn
) -> CompanionFactOut:
    updates = payload.model_dump(exclude_unset=True)
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM companion_facts WHERE id = ? AND companion_id = ?",
            (fact_id, companion_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Memory fact not found.")
        if not updates:
            return _row_to_fact(row)
        sets = []
        params = []
        for k, v in updates.items():
            if k == "is_favorite":
                sets.append("is_favorite = ?")
                params.append(1 if v else 0)
            else:
                sets.append(f"{k} = ?")
                params.append(v)
        sets.append("updated_at = ?")
        params.append(_now_iso())
        params.extend([fact_id, companion_id])
        conn.execute(
            f"UPDATE companion_facts SET {', '.join(sets)} WHERE id = ? AND companion_id = ?",
            params,
        )
        sync_fact_fts(conn, fact_id)
        updated = conn.execute("SELECT * FROM companion_facts WHERE id = ?", (fact_id,)).fetchone()
    return _row_to_fact(updated)


@router.delete("/{companion_id}/facts/{fact_id}")
def delete_companion_fact(companion_id: str, fact_id: str) -> dict[str, object]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT media_path FROM companion_facts WHERE id = ? AND companion_id = ?",
            (fact_id, companion_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Memory fact not found.")
        safe_unlink(row["media_path"])
        conn.execute(
            "DELETE FROM companion_facts WHERE id = ? AND companion_id = ?",
            (fact_id, companion_id),
        )
        delete_fact_fts(conn, fact_id)
    return {"deleted": True, "fact_id": fact_id}


@router.post("/{companion_id}/test-audio")
def test_companion_audio_output(companion_id: str) -> Response:
    """
    Generate a genuine, short Sarvam WAV check specifically for verifying browser speaker playback.
    Uses ONLY that companion's saved cloned voice ID when voice_mode == 'cloned_voice' (never silent Bulbul fallback).
    """
    import base64
    from ..services.sarvam_client import format_sarvam_api_error

    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY is not configured in backend/.env.")

    with get_db() as conn:
        comp = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            raise HTTPException(status_code=404, detail="Companion profile not found.")
        voice_mode = comp["voice_mode"] or "cloned_voice"
        vp = None
        if comp["voice_profile_id"]:
            vp = conn.execute("SELECT * FROM voice_profiles WHERE id = ?", (comp["voice_profile_id"],)).fetchone()

    lang = (comp["preferred_language"] or "en-IN").strip()
    if lang == "or-IN":
        lang = "od-IN"
    if lang not in SUPPORTED_CLONING_LANGUAGES:
        lang = "en-IN"

    phrase = (
        f"నమస్కారం, ఇది {comp['name']} గొంతు పరీక్ష."
        if lang == "te-IN"
        else f"Hello, this is a live speaker check for {comp['name']}."
    )

    if voice_mode == "cloned_voice":
        if not vp or not (vp["consent_granted"] and vp["consent_rights_confirmed"]):
            raise HTTPException(status_code=400, detail="Consented cloned voice profile is required before testing cloned speech.")
        if vp["status"] != "active" or not vp["sarvam_voice_id"]:
            raise HTTPException(status_code=400, detail="Sarvam cloned voice ID is not active yet. Register the voice sample first.")
        try:
            client = get_sarvam_client()
            resp = client.voice_cloning.convert(
                voice_id=vp["sarvam_voice_id"],
                text=phrase,
                language_code=lang,
                output_audio_codec="wav",
                speech_sample_rate=22050,
                enable_text_normalization=True,
            )
            audio_b64 = getattr(resp, "audio_b64", None) or getattr(resp, "audio", None)
            if not audio_b64:
                raise HTTPException(status_code=502, detail="Sarvam voice cloning returned no audio.")
            wav_bytes = base64.b64decode(audio_b64)
            return Response(
                content=wav_bytes,
                media_type="audio/wav",
                headers={
                    "Cache-Control": "no-store",
                    "X-Audio-Provider": "content-studio-ivc",
                    "X-Voice-Id": vp["sarvam_voice_id"],
                },
            )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=str(format_sarvam_api_error(exc, "Sarvam Cloned Voice Test")))

    speaker = (comp["bulbul_speaker"] or DEFAULT_BULBUL_SPEAKER_BY_LANG.get(lang, "shubh_en_narration_gentle")).lower()
    model = "bulbul:v4-flash" if "_" in speaker else "bulbul:v3"
    try:
        client = get_sarvam_client()
        resp = client.text_to_speech.convert(
            text=phrase,
            language_code="od-IN" if lang == "or-IN" else lang,
            model=model,
            speaker=speaker,
            output_audio_codec="wav",
            enable_preprocessing=True,
        )
        wav_bytes = base64.b64decode(resp.audios[0])
        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={
                "Cache-Control": "no-store",
                "X-Audio-Provider": model,
                "X-Voice-Id": speaker,
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(format_sarvam_api_error(exc, "Sarvam Bulbul Test")))
