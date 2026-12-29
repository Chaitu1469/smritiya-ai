import io
import os
import struct
import sys
import wave
from pathlib import Path

from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _make_wav_bytes(seconds: float = 1.5, tone: int = 750) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        frame = struct.pack("<h", tone)
        wf.writeframes(frame * int(seconds * 16000))
    return buf.getvalue()


def _make_png_bytes() -> bytes:
    return (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc`\xf8\xcf\xc0"
        b"\x00\x00\x03\x01\x01\x00\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82"
    )


def _fresh_client(tmp_path: Path) -> TestClient:
    os.environ["DATABASE_URL"] = f"sqlite:///{tmp_path / 'advanced_test.db'}"
    os.environ["STORAGE_DIR"] = str(tmp_path / "storage")
    os.environ["SARVAM_API_KEY"] = ""

    from app.config import get_settings
    from app.database import init_db
    from app.main import create_app

    get_settings.cache_clear()
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.db_path)
    return TestClient(create_app())


def test_fts5_hybrid_retrieval_evidence_and_duplicate_upload_guard(tmp_path: Path):
    from app.database import get_db
    from app.services.memory_retrieval_service import retrieve_companion_memories_scored

    with _fresh_client(tmp_path) as client:
        comp = client.post(
            "/api/companions",
            data={
                "name": "Thatha Rao",
                "relationship": "Grandfather",
                "preferred_language": "te-IN",
                "biography": "Railway stationmaster from Kazipet.",
            },
        ).json()
        cid = comp["id"]

        client.post(
            f"/api/companions/{cid}/facts",
            json={
                "category": "career",
                "provenance": "verified_fact",
                "title": "Kazipet Brass Bell",
                "content": "Every evening at 6 PM Thatha rang the platform brass bell before the Godavari Express departed.",
            },
        )

        # Verify FTS5 hybrid scoring + sufficient evidence on specific match vs insufficient evidence on unrelated topic
        with get_db() as conn:
            _, items_hit, metrics_hit = retrieve_companion_memories_scored(
                conn, cid, "Tell me about the Kazipet brass bell and Godavari Express"
            )
            assert metrics_hit["fts5_active"] is True
            assert metrics_hit["evidence_sufficient"] is True
            assert items_hit[0]["title"] == "Kazipet Brass Bell"

            _, _, metrics_miss = retrieve_companion_memories_scored(
                conn, cid, "What space rocket launch did you build in 2024?"
            )
            assert metrics_miss["evidence_sufficient"] is False

        # Verify SHA-256 duplicate audio upload guard within same companion scope returns 409
        wav = _make_wav_bytes(1.5, tone=900)
        first = client.post(
            "/api/memories",
            files={"file": ("bell.wav", wav, "audio/wav")},
            data={
                "title": "Station Bell Story",
                "companion_id": cid,
                "recording_consent_confirmed": "true",
            },
        )
        assert first.status_code == 201

        dup = client.post(
            "/api/memories",
            files={"file": ("bell_copy.wav", wav, "audio/wav")},
            data={
                "title": "Duplicate Bell",
                "companion_id": cid,
                "recording_consent_confirmed": "true",
            },
        )
        assert dup.status_code == 409
        assert "Duplicate" in dup.json()["detail"]


def test_timeline_contributions_graph_assets_and_journals(tmp_path: Path):
    with _fresh_client(tmp_path) as client:
        comp = client.post(
            "/api/companions",
            data={"name": "Ammamma", "relationship": "Grandmother", "preferred_language": "te-IN"},
        ).json()
        cid = comp["id"]

        # 1. Family Timeline CRUD
        ev = client.post(
            "/api/events",
            json={
                "companion_id": cid,
                "title": "Wedding in Tenali",
                "event_type": "marriage",
                "event_date": "1964-05-12",
                "location": "Tenali",
                "participants": ["Ammamma", "Thatha Rao"],
                "description": "Celebrated under a jasmine mandapam.",
                "source_reference": "Family photo album page 2",
            },
        )
        assert ev.status_code == 201
        ev_id = ev.json()["id"]
        patched = client.patch(f"/api/events/{ev_id}", json={"location": "Tenali, Guntur"})
        assert patched.status_code == 200 and patched.json()["location"] == "Tenali, Guntur"

        # 2. Contributions consent gate & review approval promotion into companion archive
        no_perm = client.post(
            "/api/contributions",
            data={
                "companion_id": cid,
                "contributor_name": "Sita",
                "title": "No Consent",
                "content": "Should fail",
                "consent_confirmed": "false",
            },
        )
        assert no_perm.status_code == 400

        contrib = client.post(
            "/api/contributions",
            data={
                "companion_id": cid,
                "contributor_name": "Ravi Uncle",
                "contributor_relation": "Son",
                "contribution_type": "tradition",
                "title": "Pootharekulu Recipe",
                "content": "Made rice starch sheets on warm clay pots every Ugadi.",
                "consent_confirmed": "true",
            },
        )
        assert contrib.status_code == 201
        c_id = contrib.json()["id"]

        approved = client.post(f"/api/contributions/{c_id}/review", json={"action": "approve"})
        assert approved.status_code == 200
        assert approved.json()["status"] == "approved"
        assert approved.json()["promoted_fact_id"] != ""

        facts = client.get(f"/api/companions/{cid}/facts").json()
        assert any(f["title"] == "Pootharekulu Recipe" and "Ravi Uncle" in f["content"] for f in facts)

        # 3. Photo Asset with dimension extraction & graph links
        asset = client.post(
            "/api/assets",
            files={"file": ("verandah.png", _make_png_bytes(), "image/png")},
            data={
                "title": "Verandah Portrait",
                "companion_id": cid,
                "person_tags": "Ammamma, Sita",
                "event_label": "Ugadi",
            },
        )
        assert asset.status_code == 201
        assert asset.json()["width"] == 1 and asset.json()["height"] == 1

        rel = client.post(
            "/api/graph/relationships",
            json={
                "companion_id": cid,
                "source_kind": "person",
                "source_label": "Ammamma",
                "relation_label": "resided_in",
                "target_kind": "place",
                "target_label": "Tenali",
            },
        )
        assert rel.status_code == 201
        graph = client.get("/api/graph", params={"companion_id": cid}).json()
        assert any(n["label"] == "Tenali" for n in graph["nodes"])
        assert any(e["label"] == "resided_in" for e in graph["edges"])

        # 4. Emotional Voice Journal + honest missing-key transcription failure
        journal = client.post(
            "/api/journals",
            data={
                "title": "Evening Reflection",
                "companion_id": cid,
                "reflection_notes": "Missed her Ugadi songs today.",
            },
            files={"audio_file": ("reflection.wav", _make_wav_bytes(1.0, tone=500), "audio/wav")},
        )
        assert journal.status_code == 201
        jid = journal.json()["id"]
        tr_fail = client.post(f"/api/journals/{jid}/transcribe")
        assert tr_fail.status_code == 502
        assert "SARVAM_API_KEY" in tr_fail.json()["detail"]


def test_settings_health_probe_and_privacy_audit_export(tmp_path: Path):
    with _fresh_client(tmp_path) as client:
        # Settings never exposes key; probe honestly marks services not_configured when key unset
        s0 = client.get("/api/settings").json()
        assert s0["sarvam_api_configured"] is False
        assert s0["masked_api_key"] == "Not configured"

        probe = client.post("/api/settings/verify-sarvam")
        assert probe.status_code == 200
        body = probe.json()
        assert body["probed"] is False
        assert all(chk["status"] == "not_configured" for chk in body["checks"])

        updated_prefs = client.patch(
            "/api/settings",
            json={"default_response_length": "concise", "auto_vad_enabled": False},
        ).json()
        assert updated_prefs["preferences"]["default_response_length"] == "concise"
        assert updated_prefs["preferences"]["auto_vad_enabled"] is False

        # Workspace summary returns true storage breakdown + counts
        ws = client.get("/api/system/workspace-summary").json()
        assert "storage" in ws and "counts" in ws

        # Privacy full JSON archive export & audit log recording
        exp = client.get("/api/privacy/export")
        assert exp.status_code == 200
        assert exp.json()["product"] == "Smritiya AI — Living Family Archive"

        audit = client.get("/api/privacy/audit").json()
        assert any(a["event_type"] == "archive_exported" for a in audit)


def test_companion_archive_and_duplicate_profile_guard(tmp_path: Path):
    with _fresh_client(tmp_path) as client:
        first = client.post(
            "/api/companions",
            data={
                "name": "Nani Padma",
                "relationship": "Grandmother",
                "preferred_language": "te-IN",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
        )
        assert first.status_code == 201
        cid = first.json()["id"]

        dup = client.post(
            "/api/companions",
            data={
                "name": "  nani padma ",
                "relationship": "grandmother",
                "preferred_language": "te-IN",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
        )
        assert dup.status_code == 409

        archived = client.patch(f"/api/companions/{cid}", json={"is_archived": True})
        assert archived.status_code == 200
        assert archived.json()["is_archived"] is True

        assert len(client.get("/api/companions").json()) == 0
        assert len(client.get("/api/companions?include_archived=true").json()) == 1


def test_wal_incremental_fts_sync_privacy_export_and_language_norm(tmp_path: Path):
    from app.database import get_db
    from app.services.memory_retrieval_service import retrieve_companion_memories_scored
    from app.services.saaras_service import normalize_saaras_language

    assert normalize_saaras_language("od-IN") == "od-IN"
    assert normalize_saaras_language("od-IN", allow_auto=True) == "or-IN"
    assert normalize_saaras_language("unknown", allow_auto=True) == "auto"

    with _fresh_client(tmp_path) as client:
        with get_db() as conn:
            mode_row = conn.execute("PRAGMA journal_mode").fetchone()
            assert mode_row is not None
            assert str(mode_row[0]).lower() == "wal"

        comp = client.post(
            "/api/companions",
            data={
                "name": "Bapuji Sharma",
                "relationship": "Grandfather",
                "preferred_language": "hi-IN",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
        )
        assert comp.status_code == 201
        cid = comp.json()["id"]

        fact = client.post(
            f"/api/companions/{cid}/facts",
            json={
                "title": "Naini Lake Boat",
                "category": "story",
                "provenance": "family_provided",
                "content": "Paddled a wooden boat across Naini Lake in 1978.",
                "language_code": "en-IN",
            },
        )
        assert fact.status_code == 201
        fid = fact.json()["id"]

        with get_db() as conn:
            _, items_before, _ = retrieve_companion_memories_scored(
                conn, cid, "Naini Lake wooden boat", limit=4
            )
            assert any(item["id"] == fid for item in items_before)

        fav_patch = client.patch(
            f"/api/companions/{cid}/facts/{fid}",
            json={"is_favorite": True, "content": "Paddled a wooden boat across Naini Lake in 1978 with warm tea."},
        )
        assert fav_patch.status_code == 200
        assert fav_patch.json()["is_favorite"] is True

        assert client.delete(f"/api/companions/{cid}/facts/{fid}").status_code == 200
        with get_db() as conn:
            _, items_after, _ = retrieve_companion_memories_scored(
                conn, cid, "Naini Lake wooden boat", limit=4
            )
            assert not any(item["id"] == fid for item in items_after)

        asset = client.post(
            "/api/assets",
            data={
                "title": "Haridwar Lanterns",
                "caption": "Evening diyas by the river",
                "companion_id": cid,
                "person_tags": "Bapuji",
                "event_label": "Family trip",
            },
            files={"file": ("lanterns.png", _make_png_bytes(), "image/png")},
        )
        assert asset.status_code == 201

        summary_fast = client.get("/api/system/workspace-summary?include_storage=false")
        assert summary_fast.status_code == 200
        assert summary_fast.json()["counts"]["companions"] >= 1

        exp = client.get("/api/privacy/export")
        assert exp.status_code == 200
        exp_json = exp.json()
        assert "memory_assets" in exp_json
        assert any(a["title"] == "Haridwar Lanterns" for a in exp_json["memory_assets"])
        assert all("file_path" not in a for a in exp_json["memory_assets"])


def test_sarvam_client_builders_instantiate_with_environment(monkeypatch):
    from app.config import get_settings
    from app.services.sarvam_client import (
        clear_client_caches,
        get_async_sarvam_client,
        get_sarvam_client,
    )

    monkeypatch.setenv("SARVAM_API_KEY", "sk_dummy_test_key_for_ctor")
    get_settings.cache_clear()
    clear_client_caches()
    try:
        sync_client = get_sarvam_client()
        async_client = get_async_sarvam_client()
        assert sync_client is not None
        assert async_client is not None
    finally:
        clear_client_caches()
        get_settings.cache_clear()


def test_audio_test_endpoints_tts_lang_norm_and_voice_isolation(tmp_path: Path):
    import asyncio
    from app.database import get_db
    from app.services.realtime_conversation_service import (
        generate_companion_turn,
        normalize_tts_language,
    )

    assert normalize_tts_language("or-IN") == "od-IN"
    assert normalize_tts_language("te-IN") == "te-IN"

    with _fresh_client(tmp_path) as client:
        # Missing API key returns 503 honestly on system and companion speaker tests
        assert client.post("/api/system/test-audio").status_code == 503

        comp_a = client.post(
            "/api/companions",
            data={
                "name": "Dadaji",
                "relationship": "Grandfather",
                "preferred_language": "hi-IN",
                "voice_mode": "cloned_voice",
                "consent_confirmed": "true",
            },
        ).json()
        comp_b = client.post(
            "/api/companions",
            data={
                "name": "Nani",
                "relationship": "Grandmother",
                "preferred_language": "te-IN",
                "voice_mode": "cloned_voice",
                "consent_confirmed": "true",
            },
        ).json()

        # Without key
        assert client.post(f"/api/companions/{comp_a['id']}/test-audio").status_code == 503

        # With key present and no active clone, companion test-audio falls back cleanly to STANDARD Bulbul
        # (and with a dummy key fails honestly at the Sarvam API boundary with HTTP 502)
        os.environ["SARVAM_API_KEY"] = "sk_dummy_key_for_gate_test"
        from app.config import get_settings

        get_settings.cache_clear()
        try:
            r_no_clone = client.post(f"/api/companions/{comp_a['id']}/test-audio")
            assert r_no_clone.status_code == 502
            assert "sarvam" in r_no_clone.json()["detail"].lower()

            # Cross-companion voice profile isolation guard
            with get_db() as conn:
                conn.execute(
                    """
                    INSERT INTO voice_profiles (
                        id, companion_id, family_member_name, relationship, language_code,
                        sarvam_voice_id, reference_audio_path, reference_filename,
                        consent_granted, consent_rights_confirmed, status, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, '', 'ref.wav', 1, 1, 'active', '2026-01-01T00:00:00Z')
                    """,
                    ("vp-b-only", comp_b["id"], "Nani", "Grandmother", "te-IN", "svc-nani-real"),
                )
                conn.execute(
                    "UPDATE companions SET voice_profile_id = 'vp-b-only' WHERE id = ?",
                    (comp_a["id"],),
                )
                conn.execute(
                    "INSERT INTO conversations (id, companion_id, language_code, started_at) VALUES ('c-iso', ?, 'hi-IN', '2026-01-01T00:00:00Z')",
                    (comp_a["id"],),
                )

            try:
                asyncio.run(
                    generate_companion_turn(
                        conversation_id="c-iso",
                        companion_id=comp_a["id"],
                        user_text="Hello?",
                        detected_language="hi-IN",
                        retain_audio=False,
                        retain_transcript=False,
                    )
                )
                raise AssertionError("Expected cross-companion voice isolation check to raise")
            except RuntimeError as exc:
                assert "isolation" in str(exc).lower()
        finally:
            os.environ["SARVAM_API_KEY"] = ""
            get_settings.cache_clear()
