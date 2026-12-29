import json
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _fresh_client(tmp_path: Path) -> TestClient:
    os.environ["DATABASE_URL"] = f"sqlite:///{tmp_path / 'registry_test.db'}"
    os.environ["STORAGE_DIR"] = str(tmp_path / "storage")
    os.environ["SARVAM_API_KEY"] = ""
    os.environ.pop("VERCEL", None)
    os.environ.pop("VERCEL_ENV", None)

    from app.config import get_settings
    from app.database import init_db
    from app.main import create_app

    get_settings.cache_clear()
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.db_path)
    return TestClient(create_app())


def test_23_language_registry_and_normalization():
    from app.services.language_registry import (
        VOICE_CLONING_12_CODES,
        list_languages,
        normalize_for_service,
    )
    from app.services.voice_cloning_service import _require_cloning_language

    langs = list_languages()
    assert len(langs) == 23
    assert sum(1 for l in langs if l["availability_tier"] == "full") == 11
    assert sum(1 for l in langs if l["supports_voice_cloning"]) == 12
    assert "as-IN" in VOICE_CLONING_12_CODES
    assert {l["code"] for l in langs if l["dir"] == "rtl"} == {"ur-IN", "ks-IN", "sd-IN"}

    # Odia code normalization across APIs (REST STT uses od-IN; Realtime WS & Dictate use or-IN)
    assert normalize_for_service("od-IN", "saaras") == "od-IN"
    assert normalize_for_service("od-IN", "saaras_realtime") == "or-IN"
    assert normalize_for_service("od-IN", "dictate") == "or-IN"
    assert normalize_for_service("od-IN", "translate") == "od-IN"
    assert normalize_for_service("od-IN", "tts") == "od-IN"
    assert normalize_for_service("or-IN", "voice_cloning") == "od-IN"

    # Never silently coerce unsupported cloning language to English
    with pytest.raises(ValueError, match="does not currently support Urdu"):
        _require_cloning_language("ur-IN")


def test_model_routing_matrix():
    from app.services.model_registry import (
        MODEL_IVC,
        MODEL_SARVAM_105B,
        MODEL_SARVAM_105B_CONVERSATIONS,
        MODEL_SARVAM_TRANSLATE_V1,
        route_conversation_pipeline,
    )

    native = route_conversation_pipeline(
        input_language="te-IN", output_language="te-IN", voice_mode="cloned_voice"
    )
    assert native["pipeline_mode"] == "native"
    assert native["llm_model"] == MODEL_SARVAM_105B_CONVERSATIONS
    assert native["tts_supported"] is True
    assert native["tts_model"] == MODEL_IVC

    cross = route_conversation_pipeline(
        input_language="hi-IN",
        output_language="te-IN",
        voice_mode="cloned_voice",
        requested_model=MODEL_SARVAM_105B,
    )
    assert cross["pipeline_mode"] == "native"
    assert cross["llm_model"] == MODEL_SARVAM_105B
    assert cross["output_language"] == "te-IN"

    urdu = route_conversation_pipeline(
        input_language="ur-IN", output_language="ur-IN", voice_mode="cloned_voice"
    )
    assert urdu["pipeline_mode"] == "translation_assisted"
    assert urdu["needs_input_pivot"] is True
    assert urdu["needs_output_pivot"] is True
    assert urdu["translation_model"] == MODEL_SARVAM_TRANSLATE_V1
    assert urdu["tts_supported"] is False
    assert urdu["output_dir"] == "rtl"

    assamese = route_conversation_pipeline(
        input_language="as-IN", output_language="as-IN", voice_mode="cloned_voice"
    )
    assert assamese["pipeline_mode"] == "translation_assisted"
    assert assamese["tts_supported"] is True
    assert assamese["tts_model"] == MODEL_IVC


def test_languages_models_and_documents_endpoints(tmp_path: Path):
    with _fresh_client(tmp_path) as client:
        lang_resp = client.get("/api/languages")
        assert lang_resp.status_code == 200
        lang_data = lang_resp.json()
        assert lang_data["total"] == 23
        assert lang_data["voice_cloning_count"] == 12
        assert lang_data["full_support_count"] == 11

        mod_resp = client.get("/api/models")
        assert mod_resp.status_code == 200
        mod_data = mod_resp.json()
        ids = {m["id"] for m in mod_data["models"]}
        assert "saaras:v4" in ids
        assert "sarvam-105b-conversations" in ids
        assert "sarvam-vision-v1" in ids
        assert "embeddinggemma-2" in ids
        assert "dictate-v1-2026-11-05" in ids

        route_resp = client.post(
            "/api/models/route-preview",
            json={"input_language": "ur-IN", "output_language": "ur-IN", "voice_mode": "cloned_voice"},
        )
        assert route_resp.status_code == 200
        assert route_resp.json()["pipeline_mode"] == "translation_assisted"
        assert route_resp.json()["output_dir"] == "rtl"

        # Create companion for document OCR review-before-save flow
        comp = client.post(
            "/api/companions",
            data={
                "name": "Letter Elder",
                "relationship": "Grandfather",
                "preferred_language": "en-IN",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
        )
        assert comp.status_code == 201
        cid = comp.json()["id"]

        # Reject without consent
        no_consent = client.post(
            "/api/documents/extract",
            data={"title": "Test Letter", "language_code": "en-IN", "consent_confirmed": "false"},
            files={"file": ("letter.pdf", b"%PDF-1.4 test", "application/pdf")},
        )
        assert no_consent.status_code == 400

        # Upload with consent (skip live OCR offline)
        uploaded = client.post(
            "/api/documents/extract",
            data={
                "title": "1978 Postcard",
                "language_code": "en-IN",
                "companion_id": cid,
                "consent_confirmed": "true",
                "run_ocr": "false",
            },
            files={"file": ("postcard.pdf", b"%PDF-1.4 test", "application/pdf")},
        )
        assert uploaded.status_code == 201
        doc_id = uploaded.json()["id"]
        assert uploaded.json()["review_status"] == "pending_review"
        assert client.get(f"/api/documents/{doc_id}/file").status_code == 200

        approved = client.post(
            f"/api/documents/{doc_id}/approve",
            json={"companion_id": cid, "reviewed_text": "Visited Vizag beach in 1978."},
        )
        assert approved.status_code == 200
        assert approved.json()["review_status"] == "approved"
        assert approved.json()["promoted_fact_id"]

        facts = client.get(f"/api/companions/{cid}/facts").json()
        assert any("Vizag beach" in f["content"] for f in facts)

        assert client.delete(f"/api/documents/{doc_id}").status_code == 200


def test_vercel_config_and_ephemeral_tmp_default(monkeypatch):
    vercel_path = ROOT_DIR / "vercel.json"
    cfg = json.loads(vercel_path.read_text(encoding="utf-8"))
    assert cfg["services"]["frontend"]["root"] == "frontend/"
    assert cfg["services"]["backend"]["root"] == "backend/"
    assert cfg["rewrites"][0]["source"] == "/api/:path*"

    import main as backend_main
    assert hasattr(backend_main, "app")

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL_POOLED", raising=False)
    monkeypatch.delenv("POSTGRES_URL", raising=False)
    monkeypatch.delenv("ALLOW_EPHEMERAL_SQLITE", raising=False)
    monkeypatch.delenv("STORAGE_DIR", raising=False)
    from app.config import get_settings
    get_settings.cache_clear()
    s = get_settings()
    assert s.is_ephemeral_serverless is True
    assert s.database_mode == "unconfigured_ephemeral"
    assert s.has_persistent_db is False
    assert s.db_path.parent.name == "smritiya"
    assert s.storage_dir.parent.name == "smritiya"
    get_settings.cache_clear()


def test_health_diagnostics_and_admin_guard(tmp_path: Path, monkeypatch):
    with _fresh_client(tmp_path) as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        hd = h.json()
        assert hd["database_available"] is True
        assert hd["storage_available"] is True
        assert hd["sarvam_api_configured"] is False
        assert hd["sarvam_auth_state"] == "key_not_configured"
        assert "version" in hd and "environment" in hd

        # Misnamed env var warning without leaking value
        monkeypatch.setenv("SARVAM_KEY", "secret-never-shown")
        from app.config import get_settings

        get_settings.cache_clear()
        h2 = client.get("/api/health").json()
        assert h2["sarvam_auth_state"] == "key_not_configured"
        assert "SARVAM_KEY" in h2["sarvam_note"]
        assert "secret-never-shown" not in h2["sarvam_note"]

        # Admin diagnostics blocked in production without token
        monkeypatch.setenv("VERCEL_ENV", "production")
        monkeypatch.delenv("ADMIN_DIAGNOSTICS_TOKEN", raising=False)
        get_settings.cache_clear()
        blocked = client.get("/api/admin/diagnostics")
        assert blocked.status_code == 403
        get_settings.cache_clear()
