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
from ..services.standard_voice_catalog import (
    NEUTRAL_VOICE_CONSENT_TEXT,
    get_voice_model_for_speaker,
    list_standard_voices,
    normalize_voice_preference,
    select_standard_voice,
)
from ..services.blob_storage_service import (
    delete_stored_ref,
    persist_upload_bytes,
    stored_file_response,
)
from ..services.storage_service import (
    compute_file_sha256,
    safe_unlink,
    save_validated_audio_upload,
    save_validated_image_upload,
)
from ..services.voice_cloning_service import (
    SUPPORTED_CLONING_LANGUAGES,
    analyze_voice_sample,
    classify_voice_error,
    create_sarvam_voice_profile,
    resolve_voice_route,
)
from pydantic import BaseModel

router = APIRouter(prefix="/api/companions", tags=["companions"])


class StandardVoicePreviewIn(BaseModel):
    language_code: str = "en-IN"
    voice_preference: str = "choose"
    voice_id: str = ""
    text: str = ""


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _col(row, key: str, default=""):
    try:
        return row[key] if key in row.keys() and row[key] is not None else default
    except Exception:
        return default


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
    pref_lang = row["preferred_language"] or "te-IN"
    voice_pref = normalize_voice_preference(_col(row, "voice_preference", "choose"))
    voice_mode = row["voice_mode"] or "bulbul_preset"
    vp_status = row["joined_voice_status"] or "none"
    sarvam_vid = row["joined_sarvam_voice_id"] or ""
    std_vid = _col(row, "standard_voice_id", "") or row["bulbul_speaker"] or ""
    std_resolved = select_standard_voice(pref_lang, voice_pref, std_vid)
    if voice_mode == "cloned_voice" and vp_status == "active" and sarvam_vid:
        routing_mode = "CLONED"
    elif std_resolved["supported"] and std_resolved["voice_id"]:
        routing_mode = "STANDARD"
    else:
        routing_mode = "UNAVAILABLE"

    return CompanionOut(
        id=cid,
        name=row["name"],
        relationship=row["relationship"],
        photo_url=f"/api/companions/{cid}/photo" if row["photo_path"] else None,
        photo_filename=row["photo_filename"],
        preferred_language=pref_lang,
        biography=row["biography"],
        birth_year=row["birth_year"],
        life_notes=row["life_notes"],
        is_deceased=bool(row["is_deceased"]),
        is_legacy_self=bool(row["is_legacy_self"]),
        voice_profile_id=row["voice_profile_id"],
        voice_mode=voice_mode,
        voice_routing_mode=routing_mode,
        voice_preference=voice_pref,
        bulbul_speaker=row["bulbul_speaker"] or std_resolved["voice_id"],
        standard_voice_id=std_vid or std_resolved["voice_id"],
        voice_language=_col(row, "voice_language", "") or pref_lang,
        voice_creation_status=_col(row, "voice_creation_status", "standard_default"),
        last_voice_error=_col(row, "last_voice_error", ""),
        voice_status=vp_status,
        sarvam_voice_id=sarvam_vid,
        consent_status=_col(row, "consent_status", "not_requested"),
        consent_timestamp=_col(row, "consent_timestamp", "") or row["consent_authorized_at"],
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


@router.get("/voices/standard")
def get_standard_voice_options(
    language_code: str = "en-IN",
    voice_preference: Optional[str] = None,
) -> dict[str, object]:
    """Return SDK-verified Sarvam Bulbul standard voice options compatible with the chosen language."""
    return list_standard_voices(language_code=language_code, voice_preference=voice_preference)


@router.post("/voices/standard/preview")
def preview_standard_voice(payload: StandardVoicePreviewIn) -> Response:
    """Synthesize a genuine short Sarvam Bulbul WAV clip directly (no /tmp file dependency)."""
    import base64
    from ..services.sarvam_client import format_sarvam_api_error

    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(
            status_code=503,
            detail="Voice preview isn't available yet because the voice service is not connected.",
        )

    chosen = select_standard_voice(
        payload.language_code,
        payload.voice_preference,
        payload.voice_id,
    )
    if not chosen["supported"] or not chosen["voice_id"]:
        raise HTTPException(
            status_code=400,
            detail=chosen["note"] or "Standard spoken voice is not available for this language yet.",
        )

    sample_phrases = {
        "te-IN": "నమస్కారం, ఇది మీ కుటుంబ సహాయకుని కోసం ఎంపిక చేసిన ప్రామాణిక స్వరం.",
        "hi-IN": "नमस्ते, यह आपके परिवार के साथी के लिए चुना गया मानक स्वर है।",
        "ta-IN": "வணக்கம், இது உங்கள் குடும்பத் துணைக்காக தேர்ந்தெடுக்கப்பட்ட குரல்.",
        "kn-IN": "ನಮಸ್ಕಾರ, ಇದು ನಿಮ್ಮ ಕುಟುಂಬ ಸಂಗಾತಿಗಾಗಿ ಆಯ್ಕೆ ಮಾಡಿದ ಧ್ವನಿ.",
        "mr-IN": "नमस्कार, हा तुमच्या कुटुंब सोबतीसाठी निवडलेला आवाज आहे.",
        "bn-IN": "নমস্কার, এটি আপনার পারিবারিক সঙ্গীর জন্য নির্বাচিত কণ্ঠস্বর।",
        "gu-IN": "નમસ્તે, આ તમારા પરિવાર સાથી માટે પસંદ કરેલો અવાજ છે.",
        "pa-IN": "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ, ਇਹ ਤੁਹਾਡੇ ਪਰਿਵਾਰਕ ਸਾਥੀ ਲਈ ਚੁਣੀ ਆਵਾਜ਼ ਹੈ।",
        "ml-IN": "നമസ്കാരം, ഇത് നിങ്ങളുടെ കുടുംബ സഹായിക്കായി തിരഞ്ഞെടുത്ത ശബ്ദമാണ്.",
        "od-IN": "ନମସ୍କାର, ଏହା ଆପଣଙ୍କ ପରିବାର ସାଥୀ ପାଇଁ ବଛାଯାଇଥିବା ସ୍ୱର।",
    }
    phrase = (payload.text or "").strip()[:240] or sample_phrases.get(
        chosen["language_code"],
        "Hello, this is a preview of the selected standard voice for your family companion.",
    )
    try:
        client = get_sarvam_client()
        resp = client.text_to_speech.convert(
            text=phrase,
            language_code=chosen["language_code"],
            model=chosen["model"],
            speaker=chosen["voice_id"],
            output_audio_codec="wav",
            enable_preprocessing=True,
        )
        wav_bytes = base64.b64decode(resp.audios[0])
        return Response(
            content=wav_bytes,
            media_type="audio/wav",
            headers={
                "Cache-Control": "no-store",
                "X-Audio-Provider": chosen["model"],
                "X-Voice-Id": chosen["voice_id"],
                "X-Voice-Mode": "STANDARD",
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(format_sarvam_api_error(exc, "Standard Voice Preview")))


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
    voice_mode: str = Form(default="bulbul_preset"),
    voice_preference: str = Form(default="choose"),
    bulbul_speaker: str = Form(default=""),
    standard_voice_id: str = Form(default=""),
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
        raise HTTPException(status_code=400, detail="Please enter a name for this family member.")

    vp_id = voice_profile_id.strip() or None
    pref_lang = preferred_language.strip() or "te-IN"
    voice_pref = normalize_voice_preference(voice_preference)
    requested_std = standard_voice_id.strip() or bulbul_speaker.strip()
    std_voice = select_standard_voice(pref_lang, voice_pref, requested_std)
    chosen_std_id = std_voice["voice_id"] if std_voice["supported"] else ""

    # Never block companion creation because voice cloning wasn't completed or consented yet;
    # simply fall back cleanly to standard voice unless a consented active clone is linked.
    resolved_mode = "bulbul_preset"
    voice_creation_status = "standard_no_audio" if std_voice["supported"] else "unavailable_language"
    consent_status = "granted" if consent_confirmed else "not_requested"
    if vp_id and not consent_confirmed:
        vp_id = None

    settings = get_settings()
    cid = str(uuid.uuid4())
    photo_path = ""
    photo_filename = ""
    if photo is not None and photo.filename:
        saved, safe_name, mime_t, _size = await save_validated_image_upload(
            photo, settings.photos_dir, cid
        )
        photo_filename = safe_name
        if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
            photo_path = persist_upload_bytes(
                "photos", cid, saved.suffix, saved.read_bytes(), mime_t, settings.photos_dir
            )
            safe_unlink(str(saved))
        else:
            photo_path = str(saved)

    now = _now_iso()
    authorizer = consent_authorizer_name.strip() or ""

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
            delete_stored_ref(photo_path)
            raise HTTPException(
                status_code=409,
                detail=f"An active profile for '{clean_name}' ({relationship.strip() or 'family'}) already exists.",
            )
        if vp_id:
            vp = conn.execute(
                "SELECT id, status, sarvam_voice_id FROM voice_profiles WHERE id = ?", (vp_id,)
            ).fetchone()
            if not vp:
                vp_id = None
            elif voice_mode == "cloned_voice" and vp["status"] == "active" and vp["sarvam_voice_id"]:
                resolved_mode = "cloned_voice"
                voice_creation_status = "cloned_ready"
            else:
                voice_creation_status = "fallback_pending_clone"

        conn.execute(
            """
            INSERT INTO companions (
                id, name, relationship, photo_path, photo_filename, preferred_language,
                biography, birth_year, life_notes, is_deceased, is_legacy_self,
                voice_profile_id, voice_mode, voice_preference, bulbul_speaker,
                standard_voice_id, voice_language, voice_creation_status, last_voice_error,
                consent_status, consent_timestamp,
                consent_authorizer_name, consent_authorizer_relation, consent_scope,
                consent_authorized_at, consent_evidence_note, access_rule,
                last_conversation_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
            """,
            (
                cid,
                clean_name,
                relationship.strip(),
                photo_path,
                photo_filename,
                pref_lang,
                biography.strip(),
                birth_year.strip(),
                life_notes.strip(),
                1 if is_deceased else 0,
                1 if is_legacy_self else 0,
                vp_id,
                resolved_mode,
                voice_pref,
                chosen_std_id,
                chosen_std_id,
                pref_lang,
                voice_creation_status,
                consent_status,
                now if consent_confirmed else "",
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
            actor=authorizer or "owner",
            detail=f"Created companion '{clean_name}' (voice_mode={resolved_mode}, pref={voice_pref})",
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
        # Keep standard_voice_id and bulbul_speaker aligned when preference/language/speaker changes
        if "voice_preference" in updates or "preferred_language" in updates or "standard_voice_id" in updates or "bulbul_speaker" in updates:
            next_lang = str(updates.get("preferred_language") or row["preferred_language"] or "te-IN")
            next_pref = normalize_voice_preference(updates.get("voice_preference") or _col(row, "voice_preference", "choose"))
            explicit_vid = str(
                updates.get("standard_voice_id")
                or updates.get("bulbul_speaker")
                or ("" if ("voice_preference" in updates or "preferred_language" in updates) else (_col(row, "standard_voice_id", "") or row["bulbul_speaker"] or ""))
            )
            chosen_std = select_standard_voice(next_lang, next_pref, explicit_vid)
            updates["voice_preference"] = next_pref
            updates["voice_language"] = next_lang
            if chosen_std["supported"]:
                updates["standard_voice_id"] = chosen_std["voice_id"]
                updates["bulbul_speaker"] = chosen_std["voice_id"]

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

    saved, safe_name, mime_t, _size = await save_validated_image_upload(
        photo, settings.photos_dir, companion_id
    )
    if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
        stored_ref = persist_upload_bytes(
            "photos", companion_id, saved.suffix, saved.read_bytes(), mime_t, settings.photos_dir
        )
        safe_unlink(str(saved))
    else:
        stored_ref = str(saved)
    if old_path and old_path != stored_ref:
        delete_stored_ref(old_path)

    with get_db() as conn:
        conn.execute(
            "UPDATE companions SET photo_path = ?, photo_filename = ?, updated_at = ? WHERE id = ?",
            (stored_ref, safe_name, _now_iso(), companion_id),
        )
        return _fetch_companion_out(conn, companion_id)


@router.get("/{companion_id}/photo")
def get_companion_photo(companion_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT photo_path, photo_filename FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not row or not row["photo_path"]:
            raise HTTPException(status_code=404, detail="Companion photograph not found.")
    try:
        return stored_file_response(row["photo_path"], row["photo_filename"] or "photo.jpg")
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Companion photograph unavailable.")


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

    delete_stored_ref(photo_path)
    for r in fact_media:
        delete_stored_ref(r["media_path"])
    for r in turn_audio:
        delete_stored_ref(r["audio_path"])
    for r in legacy_audio:
        delete_stored_ref(r["audio_path"])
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
    saved, safe_name, mime_t, _size = await save_validated_image_upload(
        photo, settings.photos_dir, f"fact-{fact_id}"
    )
    now = _now_iso()
    with get_db() as conn:
        comp = conn.execute("SELECT id FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            safe_unlink(str(saved))
            raise HTTPException(status_code=404, detail="Companion not found.")
        if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
            stored_media_ref = persist_upload_bytes(
                "photos", f"fact-{fact_id}", saved.suffix, saved.read_bytes(), mime_t, settings.photos_dir
            )
            safe_unlink(str(saved))
        else:
            stored_media_ref = str(saved)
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
                stored_media_ref,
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
def get_fact_media(companion_id: str, fact_id: str):
    with get_db() as conn:
        row = conn.execute(
            "SELECT media_path, media_filename FROM companion_facts WHERE id = ? AND companion_id = ?",
            (fact_id, companion_id),
        ).fetchone()
        if not row or not row["media_path"]:
            raise HTTPException(status_code=404, detail="Memory photo not found.")
    try:
        return stored_file_response(row["media_path"], row["media_filename"] or "memory.jpg")
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Memory photo unavailable.")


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
        delete_stored_ref(row["media_path"])
        conn.execute(
            "DELETE FROM companion_facts WHERE id = ? AND companion_id = ?",
            (fact_id, companion_id),
        )
        delete_fact_fts(conn, fact_id)
    return {"deleted": True, "fact_id": fact_id}


@router.post("/{companion_id}/voice-sample")
async def attach_optional_voice_sample(
    companion_id: str,
    file: Optional[UploadFile] = File(default=None),
    consent_granted: bool = Form(default=False),
    consent_rights_confirmed: bool = Form(default=False),
    consent_authorizer_name: str = Form(default=""),
    language_code: str = Form(default=""),
    voice_preference: str = Form(default=""),
    standard_voice_id: str = Form(default=""),
) -> dict[str, object]:
    """
    Separated, non-blocking optional voice sample pipeline handling ALL 6 cases:
      - A: Sufficient real speech + consent + Sarvam ok -> CLONED
      - B: Short speech (1-3.9s) or Sarvam vocal_duration 422 -> sample preserved, STANDARD fallback
      - C: No file / empty file -> cloning skipped, STANDARD selected
      - D: Silent audio -> cloning skipped, STANDARD selected
      - E: Corrupted / unsupported format -> cloning skipped, STANDARD selected, profile preserved
      - F: Sarvam cloning failure -> sample preserved, error classified, STANDARD fallback
    Never deletes or fails the family profile itself.
    """
    settings = get_settings()
    with get_db() as conn:
        comp = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            raise HTTPException(status_code=404, detail="Family member profile not found.")
        comp_dict = dict(comp)

    lang = (language_code or comp_dict.get("preferred_language") or "te-IN").strip()
    pref = normalize_voice_preference(voice_preference or comp_dict.get("voice_preference") or "choose")
    explicit_std = standard_voice_id.strip() or comp_dict.get("standard_voice_id") or comp_dict.get("bulbul_speaker") or ""
    std_voice = select_standard_voice(lang, pref, explicit_std)
    chosen_std_id = std_voice["voice_id"] if std_voice["supported"] else ""
    now = _now_iso()

    def _apply_standard_fallback(
        creation_status: str,
        user_message: str,
        failure_category: str = "",
        saved_vp_id: Optional[str] = None,
        consent_state: str = "not_requested",
        authorizer: str = "",
    ) -> dict[str, object]:
        with get_db() as conn:
            vp_to_store = saved_vp_id if saved_vp_id is not None else comp_dict.get("voice_profile_id")
            conn.execute(
                """
                UPDATE companions
                SET voice_mode = 'bulbul_preset',
                    voice_preference = ?,
                    standard_voice_id = ?,
                    bulbul_speaker = ?,
                    voice_language = ?,
                    voice_creation_status = ?,
                    last_voice_error = ?,
                    voice_profile_id = ?,
                    consent_status = ?,
                    consent_timestamp = CASE WHEN ? != '' THEN ? ELSE consent_timestamp END,
                    consent_authorizer_name = CASE WHEN ? != '' THEN ? ELSE consent_authorizer_name END,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    pref,
                    chosen_std_id,
                    chosen_std_id,
                    lang,
                    creation_status,
                    failure_category and user_message or "",
                    vp_to_store,
                    consent_state,
                    now if consent_state == "granted" else "",
                    now,
                    authorizer,
                    authorizer,
                    now,
                    companion_id,
                ),
            )
            record_audit_event(
                conn,
                "voice_standard_fallback",
                "companion",
                companion_id,
                detail=f"{creation_status}: {failure_category or 'no_clone_requested'}",
            )
            updated_comp = _fetch_companion_out(conn, companion_id)
        return {
            "companion": updated_comp.model_dump(),
            "voice_routing_mode": "STANDARD" if chosen_std_id else "UNAVAILABLE",
            "voice_creation_status": creation_status,
            "condition": failure_category or creation_status,
            "sample_saved": bool(saved_vp_id),
            "cloned": False,
            "fallback_used": True,
            "standard_voice_id": chosen_std_id,
            "standard_voice_label": std_voice.get("label", ""),
            "message": user_message,
        }

    # CASE C — No audio uploaded
    if file is None or not file.filename:
        return _apply_standard_fallback(
            creation_status="standard_no_audio",
            user_message="No voice recording was provided. We've selected a standard voice for this companion. You can add a voice sample anytime.",
            failure_category="empty",
        )

    # Read safely so empty/unsupported files never fail the request with HTTP 400/500
    raw_bytes = await file.read()
    if len(raw_bytes) == 0:
        return _apply_standard_fallback(
            creation_status="standard_no_audio",
            user_message="No voice recording was provided. We've selected a standard voice for this companion. You can add a voice sample anytime.",
            failure_category="empty",
        )

    from ..services.storage_service import ALLOWED_AUDIO_EXTENSIONS, sanitize_filename

    safe_name = sanitize_filename(file.filename or "sample.wav")
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        return _apply_standard_fallback(
            creation_status="fallback_unsupported_format",
            user_message="This audio format isn't supported for voice cloning. We've selected a standard voice instead, and your profile is saved.",
            failure_category="format",
        )

    if len(raw_bytes) > settings.max_upload_bytes:
        return _apply_standard_fallback(
            creation_status="fallback_file_too_large",
            user_message="This audio file is larger than 25 MB. We've selected a standard voice instead.",
            failure_category="format",
        )

    # Save valid candidate sample first so short/failed recordings are preserved honestly
    vp_id = str(uuid.uuid4())
    settings.voice_samples_dir.mkdir(parents=True, exist_ok=True)
    saved_path = settings.voice_samples_dir / f"{vp_id}{ext}"
    saved_path.write_bytes(raw_bytes)
    analysis = analyze_voice_sample(saved_path)
    condition = analysis["condition"]

    # CASE E — Corrupted WAV / container header
    if condition == "corrupted":
        safe_unlink(str(saved_path))
        return _apply_standard_fallback(
            creation_status="fallback_corrupted_audio",
            user_message="This audio file couldn't be read. Your profile is saved with a standard voice, and you can retry with another recording anytime.",
            failure_category="format",
        )

    # CASE C/D — Empty or silent audio (do not save useless empty/silent audio for cloning)
    if condition in ("empty", "silent"):
        safe_unlink(str(saved_path))
        return _apply_standard_fallback(
            creation_status="fallback_silent_audio",
            user_message="We couldn't detect speech in this recording. You can continue with a standard voice.",
            failure_category="silent",
        )

    # Verify neutral consent before saving voice sample for cloning
    authorizer = consent_authorizer_name.strip()
    if not (consent_granted and consent_rights_confirmed):
        safe_unlink(str(saved_path))
        return _apply_standard_fallback(
            creation_status="standard_consent_pending",
            user_message="Permission confirmation is needed before saving a personal voice sample. We've selected a standard voice for now.",
            failure_category="consent",
            consent_state="not_requested",
        )

    file_hash = compute_file_sha256(saved_path)
    measured_dur = analysis.get("duration_seconds")
    vocal_dur = analysis.get("vocal_duration_seconds")
    quality_note = str(analysis.get("quality_note") or "")

    def _mirror_voice_ref() -> str:
        if settings.object_storage_mode in ("vercel_blob", "supabase_storage"):
            ctype = (file.content_type or "").split(";")[0].strip() or "audio/wav"
            return persist_upload_bytes(
                "voice_samples", vp_id, ext, raw_bytes, ctype, settings.voice_samples_dir
            )
        return str(saved_path)

    # CASE B — Short speech (< 4s actual vocal duration): preserve recording, NEVER pad silence, fall back to STANDARD
    # Exception: if total clip duration >= 5.0s AND audio is simply quiet laptop mic audio (rms < 0.01) with real speech,
    # let Sarvam's own ML auto-gain & quality validator decide rather than blocking it locally.
    rms_val = analysis.get("rms_level")
    is_quiet_full_length = bool(
        condition == "short_speech"
        and measured_dur is not None
        and measured_dur >= 5.0
        and analysis.get("speech_detected")
        and rms_val is not None
        and rms_val < 0.01
    )
    if condition == "short_speech" and not is_quiet_full_length:
        stored_voice_ref = _mirror_voice_ref()
        if stored_voice_ref != str(saved_path):
            safe_unlink(str(saved_path))
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO voice_profiles (
                    id, companion_id, family_member_name, relationship, language_code, sarvam_voice_id,
                    reference_audio_path, reference_filename, file_hash, reference_text, provider_metadata_json,
                    sample_duration_seconds, vocal_duration_seconds, speech_detected, failure_category, sample_quality_note,
                    consent_granted, consent_speaker_name, consent_rights_confirmed,
                    consent_statement, consent_granted_at, status, error_message, created_at
                ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, '', '{}', ?, ?, 1, 'vocal_duration', ?, 1, ?, 1, ?, ?, 'short_sample', ?, ?)
                """,
                (
                    vp_id,
                    companion_id,
                    comp_dict["name"],
                    comp_dict.get("relationship", ""),
                    lang,
                    stored_voice_ref,
                    safe_name,
                    file_hash,
                    measured_dur,
                    vocal_dur,
                    quality_note,
                    authorizer,
                    NEUTRAL_VOICE_CONSENT_TEXT,
                    now,
                    "Sample is too short for voice cloning (<4s detected speech). Standard voice selected.",
                    now,
                ),
            )
        return _apply_standard_fallback(
            creation_status="fallback_short_sample",
            user_message="Your voice sample is saved. This sample is too short for voice cloning, so we've selected a standard voice. You can add another sample later.",
            failure_category="vocal_duration",
            saved_vp_id=vp_id,
            consent_state="granted",
            authorizer=authorizer,
        )

    # Check API key & cloning support before calling Sarvam
    if not settings.has_api_key or not (settings.content_studio_enabled and settings.voice_cloning_enabled):
        stored_voice_ref = _mirror_voice_ref()
        if stored_voice_ref != str(saved_path):
            safe_unlink(str(saved_path))
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO voice_profiles (
                    id, companion_id, family_member_name, relationship, language_code, sarvam_voice_id,
                    reference_audio_path, reference_filename, file_hash, reference_text, provider_metadata_json,
                    sample_duration_seconds, vocal_duration_seconds, speech_detected, failure_category, sample_quality_note,
                    consent_granted, consent_speaker_name, consent_rights_confirmed,
                    consent_statement, consent_granted_at, status, error_message, created_at
                ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, '', '{}', ?, ?, 1, 'service_unavailable', ?, 1, ?, 1, ?, ?, 'pending_registration', ?, ?)
                """,
                (
                    vp_id,
                    companion_id,
                    comp_dict["name"],
                    comp_dict.get("relationship", ""),
                    lang,
                    stored_voice_ref,
                    safe_name,
                    file_hash,
                    measured_dur,
                    vocal_dur,
                    quality_note,
                    authorizer,
                    NEUTRAL_VOICE_CONSENT_TEXT,
                    now,
                    "Saved locally; voice cloning service not currently enabled.",
                    now,
                ),
            )
        return _apply_standard_fallback(
            creation_status="fallback_service_unavailable",
            user_message="Your voice sample is saved, and we've selected a standard voice for now. You can try voice cloning later.",
            failure_category="service_error",
            saved_vp_id=vp_id,
            consent_state="granted",
            authorizer=authorizer,
        )

    # CASE A / CASE F — Real Sarvam Instant Voice Cloning call
    sarvam_voice_id = ""
    reference_text = ""
    provider_meta_json = "{}"
    failure_cat = ""
    friendly_err = ""
    raw_err = ""

    try:
        res = create_sarvam_voice_profile(saved_path, comp_dict["name"], lang)
        sarvam_voice_id = res["sarvam_voice_id"]
        reference_text = res["reference_text"]
        provider_meta_json = res["provider_metadata_json"]
    except Exception as exc:
        failure_cat, friendly_err = classify_voice_error(exc)
        raw_err = str(exc)[:500]

    stored_voice_ref = _mirror_voice_ref()
    if stored_voice_ref != str(saved_path):
        safe_unlink(str(saved_path))

    if sarvam_voice_id:
        with get_db() as conn:
            conn.execute(
                """
                INSERT INTO voice_profiles (
                    id, companion_id, family_member_name, relationship, language_code, sarvam_voice_id,
                    reference_audio_path, reference_filename, file_hash, reference_text, provider_metadata_json,
                    sample_duration_seconds, vocal_duration_seconds, speech_detected, failure_category, sample_quality_note,
                    consent_granted, consent_speaker_name, consent_rights_confirmed,
                    consent_statement, consent_granted_at, status, error_message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '', ?, 1, ?, 1, ?, ?, 'active', '', ?)
                """,
                (
                    vp_id,
                    companion_id,
                    comp_dict["name"],
                    comp_dict.get("relationship", ""),
                    lang,
                    sarvam_voice_id,
                    stored_voice_ref,
                    safe_name,
                    file_hash,
                    reference_text,
                    provider_meta_json,
                    measured_dur,
                    vocal_dur,
                    quality_note,
                    authorizer,
                    NEUTRAL_VOICE_CONSENT_TEXT,
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                UPDATE companions
                SET voice_profile_id = ?,
                    voice_mode = 'cloned_voice',
                    voice_preference = ?,
                    standard_voice_id = ?,
                    bulbul_speaker = ?,
                    voice_language = ?,
                    voice_creation_status = 'cloned_ready',
                    last_voice_error = '',
                    consent_status = 'granted',
                    consent_timestamp = ?,
                    consent_authorized_at = ?,
                    consent_authorizer_name = CASE WHEN ? != '' THEN ? ELSE consent_authorizer_name END,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    vp_id,
                    pref,
                    chosen_std_id,
                    chosen_std_id,
                    lang,
                    now,
                    now,
                    authorizer,
                    authorizer,
                    now,
                    companion_id,
                ),
            )
            record_audit_event(
                conn,
                "voice_clone_created",
                "companion",
                companion_id,
                actor=authorizer or "owner",
                detail=f"Cloned voice profile created for '{comp_dict['name']}'",
            )
            updated_comp = _fetch_companion_out(conn, companion_id)
        return {
            "companion": updated_comp.model_dump(),
            "voice_routing_mode": "CLONED",
            "voice_creation_status": "cloned_ready",
            "condition": "sufficient",
            "sample_saved": True,
            "cloned": True,
            "fallback_used": False,
            "standard_voice_id": chosen_std_id,
            "standard_voice_label": std_voice.get("label", ""),
            "message": "Cloned voice ready. Conversations will now use this cloned voice (with a standard voice saved as a backup).",
        }

    # CASE F — Preserve recording & fall back to standard voice cleanly
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO voice_profiles (
                id, companion_id, family_member_name, relationship, language_code, sarvam_voice_id,
                reference_audio_path, reference_filename, file_hash, reference_text, provider_metadata_json,
                sample_duration_seconds, vocal_duration_seconds, speech_detected, failure_category, sample_quality_note,
                consent_granted, consent_speaker_name, consent_rights_confirmed,
                consent_statement, consent_granted_at, status, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, '', '{}', ?, ?, 1, ?, ?, 1, ?, 1, ?, ?, ?, ?, ?)
            """,
            (
                vp_id,
                companion_id,
                comp_dict["name"],
                comp_dict.get("relationship", ""),
                lang,
                stored_voice_ref,
                safe_name,
                file_hash,
                measured_dur,
                vocal_dur,
                failure_cat,
                quality_note,
                authorizer,
                NEUTRAL_VOICE_CONSENT_TEXT,
                now,
                "short_sample" if failure_cat == "vocal_duration" else "failed",
                raw_err or friendly_err,
                now,
            ),
        )
    return _apply_standard_fallback(
        creation_status="fallback_short_sample" if failure_cat == "vocal_duration" else f"fallback_{failure_cat}",
        user_message=friendly_err,
        failure_category=failure_cat,
        saved_vp_id=vp_id,
        consent_state="granted",
        authorizer=authorizer,
    )


@router.post("/{companion_id}/test-audio")
def test_companion_audio_output(companion_id: str) -> Response:
    """
    Generate a genuine, short Sarvam WAV check specifically for verifying browser speaker playback.
    Uses centralized `resolve_voice_route` and falls back honestly to the verified standard voice
    if the saved clone fails during TTS (never silently claiming standard audio is cloned).
    """
    import base64
    from ..services.sarvam_client import format_sarvam_api_error

    settings = get_settings()
    if not settings.has_api_key:
        raise HTTPException(
            status_code=503,
            detail="Voice service is not connected yet. Check your server configuration.",
        )

    with get_db() as conn:
        comp = conn.execute("SELECT * FROM companions WHERE id = ?", (companion_id,)).fetchone()
        if not comp:
            raise HTTPException(status_code=404, detail="Family member profile not found.")
        comp_dict = dict(comp)
        vp = None
        if comp_dict.get("voice_profile_id"):
            vp_row = conn.execute(
                "SELECT * FROM voice_profiles WHERE id = ?", (comp_dict["voice_profile_id"],)
            ).fetchone()
            vp = dict(vp_row) if vp_row else None

    lang = (comp_dict.get("preferred_language") or "en-IN").strip()
    route = resolve_voice_route(comp_dict, vp, lang)
    phrase_lang = route["language_code"] if route["mode"] != "UNAVAILABLE" else "en-IN"
    phrase = (
        f"నమస్కారం, ఇది {comp_dict['name']} గొంతు పరీక్ష."
        if phrase_lang == "te-IN"
        else f"Hello, this is a live speaker check for {comp_dict['name']}."
    )

    client = get_sarvam_client()
    clone_error = ""
    if route["mode"] == "CLONED" and route["cloned_voice_id"]:
        try:
            resp = client.voice_cloning.convert(
                voice_id=route["cloned_voice_id"],
                text=phrase,
                language_code=route["language_code"],
                output_audio_codec="wav",
                speech_sample_rate=22050,
                enable_text_normalization=True,
            )
            audio_b64 = getattr(resp, "audio_b64", None) or getattr(resp, "audio", None)
            if audio_b64:
                wav_bytes = base64.b64decode(audio_b64)
                return Response(
                    content=wav_bytes,
                    media_type="audio/wav",
                    headers={
                        "Cache-Control": "no-store",
                        "X-Audio-Provider": "content-studio-ivc",
                        "X-Voice-Mode": "CLONED",
                        "X-Fallback-Used": "false",
                    },
                )
        except Exception as exc:
            clone_error = str(format_sarvam_api_error(exc, "Sarvam Cloned Voice Test"))
            with get_db() as conn:
                conn.execute(
                    "UPDATE companions SET last_voice_error = ? WHERE id = ?",
                    (clone_error[:400], companion_id),
                )

    std = route["standard_voice"]
    if not std.get("supported") or not std.get("voice_id"):
        raise HTTPException(
            status_code=400,
            detail=std.get("note") or "No compatible standard voice is available for this language.",
        )

    speaker = std["voice_id"]
    model = std["model"] or get_voice_model_for_speaker(speaker)
    try:
        resp = client.text_to_speech.convert(
            text=phrase,
            language_code=std["language_code"],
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
                "X-Voice-Mode": "STANDARD",
                "X-Fallback-Used": "true" if clone_error else "false",
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(format_sarvam_api_error(exc, "Sarvam Standard Voice Test")))
