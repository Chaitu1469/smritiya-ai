import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))

from app.config import get_settings
from app.database import DualRow, init_db, translate_sqlite_to_postgres
from app.main import create_app
from app.services.blob_storage_service import (
    delete_stored_ref,
    persist_upload_bytes,
    read_stored_bytes,
)


def test_translate_sqlite_to_postgres_preserves_quotes_and_rewrites_ignore():
    # Single-quoted '?' must NOT be translated; bare '?' becomes '%s'; literal '%' becomes '%%'
    sql = "SELECT * FROM memories WHERE title LIKE '%?%' AND companion_id = ? AND status = 'ok'"
    pg = translate_sqlite_to_postgres(sql)
    assert "'%?%'" in pg
    assert "companion_id = %s" in pg
    assert "status = 'ok'" in pg

    pragma = translate_sqlite_to_postgres("PRAGMA journal_mode = WAL;")
    assert pragma == ""

    ignore = translate_sqlite_to_postgres(
        "INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)"
    )
    assert ignore.startswith("INSERT INTO app_settings")
    assert "ON CONFLICT DO NOTHING" in ignore
    assert ignore.count("%s") == 3


def test_dual_row_supports_index_key_keys_and_dict():
    row = DualRow(["id", "name"], ["abc", "Chai"])
    assert row[0] == "abc"
    assert row["name"] == "Chai"
    assert row.keys() == ["id", "name"]
    assert "name" in row
    assert dict(zip(row.keys(), list(row))) == {"id": "abc", "name": "Chai"}
    assert len(row) == 2


def test_separate_backend_instances_persist_companion_and_conversation(tmp_path: Path, monkeypatch):
    shared_db = tmp_path / "shared_persistent.db"
    shared_storage = tmp_path / "shared_storage"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{shared_db}")
    monkeypatch.setenv("STORAGE_DIR", str(shared_storage))
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    get_settings.cache_clear()
    init_db(shared_db)

    # Instance A creates companion & room
    app_a = create_app()
    with TestClient(app_a) as client_a:
        created = client_a.post(
            "/api/companions",
            data={
                "name": "Separate Instance Test",
                "relationship": "Friend",
                "preferred_language": "en-IN",
                "voice_preference": "masculine",
            },
        )
        assert created.status_code == 201
        cid = created.json()["id"]
        room = client_a.post("/api/conversations", json={"companion_id": cid, "language_code": "en-IN"})
        assert room.status_code == 201
        rid = room.json()["id"]

    # Simulate cold Instance B connecting cleanly to the same persistent database
    get_settings.cache_clear()
    app_b = create_app()
    with TestClient(app_b) as client_b:
        fetched = client_b.get(f"/api/companions/{cid}")
        assert fetched.status_code == 200
        assert fetched.json()["name"] == "Separate Instance Test"
        assert fetched.json()["voice_preference"] == "masculine"
        assert fetched.json()["voice_routing_mode"] == "STANDARD"

        conv_detail = client_b.get(f"/api/conversations/{rid}")
        assert conv_detail.status_code == 200
        assert conv_detail.json()["conversation"]["id"] == rid

        assert client_b.delete(f"/api/companions/{cid}").status_code == 200
        assert client_b.get(f"/api/companions/{cid}").status_code == 404

    get_settings.cache_clear()


def test_vercel_without_database_url_fails_honestly_with_503(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL_POOLED", raising=False)
    monkeypatch.delenv("POSTGRES_URL", raising=False)
    monkeypatch.delenv("ALLOW_EPHEMERAL_SQLITE", raising=False)
    get_settings.cache_clear()
    app = create_app()
    with TestClient(app) as client:
        h = client.get("/api/health").json()
        assert h["status"] == "degraded"
        assert h["database_available"] is False
        assert h["database_mode"] == "unconfigured_ephemeral"
        assert h["database_persistent"] is False
        assert h["storage_ephemeral"] is True

        # Must NEVER falsely return 201 on ephemeral /tmp SQLite
        w = client.post(
            "/api/companions",
            data={"name": "Should Fail 503", "relationship": "Friend", "preferred_language": "en-IN"},
        )
        assert w.status_code == 503
        assert "DATABASE_URL" in w.json()["detail"]

    get_settings.cache_clear()


def test_vercel_blob_adapter_upload_read_and_delete(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_mock")
    monkeypatch.setenv("STORAGE_PROVIDER", "vercel_blob")
    get_settings.cache_clear()

    put_resp = MagicMock(status_code=200)
    put_resp.json.return_value = {"url": "https://example.private.blob.vercel-storage.com/photos/c1.jpg"}
    get_resp = MagicMock(status_code=200, content=b"fake-jpg-bytes", headers={"Content-Type": "image/jpeg"})
    del_resp = MagicMock(status_code=200)

    mock_client = MagicMock()
    mock_client.__enter__.return_value = mock_client
    mock_client.put.return_value = put_resp
    mock_client.get.return_value = get_resp
    mock_client.post.return_value = del_resp

    with patch("app.services.blob_storage_service.httpx.Client", return_value=mock_client):
        ref = persist_upload_bytes("photos", "c1", ".jpg", b"fake-jpg-bytes", "image/jpeg")
        assert ref == "blob://https://example.private.blob.vercel-storage.com/photos/c1.jpg"
        data, ctype = read_stored_bytes(ref)
        assert data == b"fake-jpg-bytes"
        assert ctype == "image/jpeg"
        delete_stored_ref(ref)
        assert mock_client.post.called

    get_settings.cache_clear()
