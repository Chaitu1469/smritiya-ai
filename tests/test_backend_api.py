import asyncio
import io
import sys
import wave
from pathlib import Path

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings
from app.database import get_db, init_db
from app.main import app


class ASGITestClient:
    """In-process ASGI wrapper using httpx.ASGITransport (avoids Windows socketpair BlockingPortal hangs)."""

    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    def request(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def _call():
            transport = httpx.ASGITransport(app=self.asgi_app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                return await ac.request(method, url, **kwargs)

        return asyncio.run(_call())

    def get(self, url: str, **kwargs) -> httpx.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs) -> httpx.Response:
        return self.request("POST", url, **kwargs)

    def patch(self, url: str, **kwargs) -> httpx.Response:
        return self.request("PATCH", url, **kwargs)

    def delete(self, url: str, **kwargs) -> httpx.Response:
        return self.request("DELETE", url, **kwargs)


def make_wav_bytes(seconds: float = 1.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x01\x00" * int(seconds * sample_rate))
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "")
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path / "storage"))
    get_settings.cache_clear()
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.db_path)

    yield ASGITestClient(app)

    get_settings.cache_clear()


def test_health_and_capabilities_honestly_report_missing_key(client: ASGITestClient):
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["sarvam_api_configured"] is False

    caps = client.get("/api/capabilities")
    assert caps.status_code == 200
    body = caps.json()
    assert body["sarvam_api_configured"] is False
    assert body["products"]["saaras"]["status"] == "awaiting_api_key"
    assert body["products"]["sarvam_105b"]["status"] == "awaiting_api_key"


def test_memory_upload_validation_and_consent_enforcement(client: ASGITestClient):
    wav = make_wav_bytes(1.0)

    # Reject missing recording consent
    resp = client.post(
        "/api/memories",
        files={"file": ("story.wav", wav, "audio/wav")},
        data={"title": "No Consent", "recording_consent_confirmed": "false"},
    )
    assert resp.status_code == 400
    assert "permission" in resp.json()["detail"].lower() or "consent" in resp.json()["detail"].lower()

    # Reject unsupported file extension
    resp_bad_ext = client.post(
        "/api/memories",
        files={"file": ("notes.txt", b"hello", "text/plain")},
        data={"title": "Bad Ext", "recording_consent_confirmed": "true"},
    )
    assert resp_bad_ext.status_code == 400

    # Reject empty audio file
    resp_empty = client.post(
        "/api/memories",
        files={"file": ("empty.wav", b"", "audio/wav")},
        data={"title": "Empty", "recording_consent_confirmed": "true"},
    )
    assert resp_empty.status_code == 400


def test_memory_crud_search_export_and_deletion(client: ASGITestClient):
    wav = make_wav_bytes(2.0)
    create_resp = client.post(
        "/api/memories",
        files={"file": ("thatha.wav", wav, "audio/wav")},
        data={
            "title": "Godavari Monsoon Stories",
            "family_member_name": "Thatha",
            "relationship": "Grandfather",
            "spoken_language": "te-IN",
            "recording_consent_confirmed": "true",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    memory_id = created["id"]
    assert created["duration_seconds"] == 2.0
    assert created["recording_consent_confirmed"] is True

    # Audio playback endpoint serves the preserved original recording
    audio_resp = client.get(f"/api/memories/{memory_id}/audio")
    assert audio_resp.status_code == 200
    assert audio_resp.content == wav

    # Edit transcript and summary manually
    patch_resp = client.patch(
        f"/api/memories/{memory_id}",
        json={
            "edited_transcript": "In 1974 we walked across the river embankment in Rajahmundry.",
            "short_summary": "A childhood memory from Rajahmundry near the river.",
        },
    )
    assert patch_resp.status_code == 200
    assert "Rajahmundry" in patch_resp.json()["edited_transcript"]

    # Search works
    search_hit = client.get("/api/memories", params={"q": "Rajahmundry"})
    assert len(search_hit.json()) == 1
    search_miss = client.get("/api/memories", params={"q": "NonexistentToken"})
    assert len(search_miss.json()) == 0

    # Export works
    export_resp = client.get(f"/api/memories/{memory_id}/export", params={"format": "markdown"})
    assert export_resp.status_code == 200
    assert "Godavari Monsoon Stories" in export_resp.text

    # Delete removes DB row and disk file
    del_resp = client.delete(f"/api/memories/{memory_id}")
    assert del_resp.status_code == 200
    assert client.get(f"/api/memories/{memory_id}").status_code == 404
    assert client.get(f"/api/memories/{memory_id}/audio").status_code == 404


def test_transcribe_and_analyze_fail_honestly_without_api_key(client: ASGITestClient):
    wav = make_wav_bytes(1.0)
    created = client.post(
        "/api/memories",
        files={"file": ("clip.wav", wav, "audio/wav")},
        data={"title": "Test Clip", "recording_consent_confirmed": "true"},
    ).json()
    memory_id = created["id"]

    tr_resp = client.post(f"/api/memories/{memory_id}/transcribe")
    assert tr_resp.status_code == 502
    assert "SARVAM_API_KEY" in tr_resp.json()["detail"]

    mem_after_tr = client.get(f"/api/memories/{memory_id}").json()
    assert mem_after_tr["transcription_status"] == "failed"
    assert mem_after_tr["transcript"] == ""

    # Populate manual transcript, verify analyze still fails honestly without key
    client.patch(f"/api/memories/{memory_id}", json={"edited_transcript": "Test story transcript"})
    an_resp = client.post(f"/api/memories/{memory_id}/analyze")
    assert an_resp.status_code == 502
    assert "SARVAM_API_KEY" in an_resp.json()["detail"]


def test_voice_cloning_consent_and_revocation(client: ASGITestClient):
    import math
    import struct

    short_wav = make_wav_bytes(2.0)
    # Generate 6.0s of real 220 Hz voiced tone so frame-level VAD recognizes audible signal
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        vals = [int(0.3 * math.sin(2.0 * math.pi * 220.0 * (i / 16000.0)) * 32767) for i in range(16000 * 6)]
        wf.writeframes(struct.pack(f"<{len(vals)}h", *vals))
    valid_wav = buf.getvalue()

    # Reject without consent
    no_consent = client.post(
        "/api/voice-profiles",
        files={"file": ("sample.wav", valid_wav, "audio/wav")},
        data={
            "family_member_name": "Amma",
            "language_code": "te-IN",
            "consent_granted": "false",
            "consent_rights_confirmed": "true",
        },
    )
    assert no_consent.status_code == 400

    # Short 2.0s silent fixture is preserved (never hard-fails) and honestly classified as silent
    too_short = client.post(
        "/api/voice-profiles",
        files={"file": ("short.wav", short_wav, "audio/wav")},
        data={
            "family_member_name": "Amma",
            "language_code": "te-IN",
            "consent_granted": "true",
            "consent_rights_confirmed": "true",
        },
    )
    assert too_short.status_code == 201
    assert too_short.json()["status"] == "short_sample"
    assert too_short.json()["failure_category"] == "silent"
    assert "standard voice" in too_short.json()["error_message"].lower()

    # Valid profile saves consent locally awaiting API key
    ok = client.post(
        "/api/voice-profiles",
        files={"file": ("amma.wav", valid_wav, "audio/wav")},
        data={
            "family_member_name": "Amma",
            "relationship": "Mother",
            "language_code": "te-IN",
            "consent_granted": "true",
            "consent_rights_confirmed": "true",
            "consent_speaker_name": "Amma",
        },
    )
    assert ok.status_code == 201
    profile = ok.json()
    assert profile["consent_granted"] is True
    assert profile["status"] == "pending_registration"

    # Voice bridge blocks cloned_voice when consent_confirmed=false
    mem = client.post(
        "/api/memories",
        files={"file": ("story.wav", make_wav_bytes(1.0), "audio/wav")},
        data={"title": "Story", "recording_consent_confirmed": "true"},
    ).json()
    client.patch(f"/api/memories/{mem['id']}", json={"edited_transcript": "Amma told a story."})

    blocked_bridge = client.post(
        f"/api/voice-bridge/memories/{mem['id']}",
        json={
            "target_language": "en-IN",
            "mode": "cloned_voice",
            "voice_profile_id": profile["id"],
            "consent_confirmed": False,
        },
    )
    assert blocked_bridge.status_code == 400

    # Revoke and delete profile cleans up DB and file
    del_prof = client.delete(f"/api/voice-profiles/{profile['id']}")
    assert del_prof.status_code == 200
    assert client.get(f"/api/voice-profiles/{profile['id']}/audio").status_code == 404


def test_call_companion_prompt_updates_and_call_logs(client: ASGITestClient):
    mem = client.post(
        "/api/memories",
        files={"file": ("nani.wav", make_wav_bytes(1.0), "audio/wav")},
        data={"title": "Pickle Recipe", "family_member_name": "Nani", "recording_consent_confirmed": "true"},
    ).json()

    prompt_id = "test-prompt-1"
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO call_prompts (id, memory_id, family_member_name, question_text, source_context, created_at)
            VALUES (?, ?, ?, ?, ?, '2026-12-25T10:00:00Z')
            """,
            (prompt_id, mem["id"], "Nani", "How did you sun-dry the mangoes in summer?", "Mango pickle story"),
        )

    prompts = client.get("/api/call-companion/prompts", params={"family_member": "Nani"}).json()
    assert len(prompts) == 1
    assert prompts[0]["question_text"] == "How did you sun-dry the mangoes in summer?"

    updated = client.patch(
        f"/api/call-companion/prompts/{prompt_id}",
        json={
            "is_favorite": True,
            "is_discussed": True,
            "personal_notes": "She promised to send the exact spice ratio on WhatsApp!",
            "reminder_at": "2026-12-27T18:00",
        },
    )
    assert updated.status_code == 200
    up_json = updated.json()
    assert up_json["is_favorite"] is True
    assert up_json["is_discussed"] is True
    assert up_json["discussed_at"] != ""

    log_resp = client.post(
        "/api/call-companion/logs",
        json={
            "family_member_name": "Nani",
            "memory_id": mem["id"],
            "notes": "Spoke for 20 minutes about childhood summers.",
            "next_call_reminder_at": "2026-12-28T19:00",
        },
    )
    assert log_resp.status_code == 201
    log_id = log_resp.json()["id"]
    logs = client.get("/api/call-companion/logs").json()
    assert len(logs) == 1

    del_log = client.delete(f"/api/call-companion/logs/{log_id}")
    assert del_log.status_code == 200
    assert len(client.get("/api/call-companion/logs").json()) == 0
