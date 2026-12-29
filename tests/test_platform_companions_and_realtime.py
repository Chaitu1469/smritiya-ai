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


def _make_wav_bytes(seconds: float = 6.0, sample_rate: int = 16000, amplitude: int = 900) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frame = struct.pack("<h", amplitude)
        wf.writeframes(frame * int(seconds * sample_rate))
    return buf.getvalue()


def _make_png_bytes() -> bytes:
    # Minimal valid 1x1 PNG header
    return (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc`\xf8\xcf\xc0"
        b"\x00\x00\x03\x01\x01\x00\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82"
    )


def _fresh_client(tmp_path: Path) -> TestClient:
    os.environ["DATABASE_URL"] = f"sqlite:///{tmp_path / 'platform_test.db'}"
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


def test_multi_companion_creation_isolation_and_memory_retrieval(tmp_path: Path):
    from app.database import get_db
    from app.services.memory_retrieval_service import (
        build_companion_system_prompt,
        retrieve_companion_memories,
    )

    with _fresh_client(tmp_path) as client:
        # 1. Create two independent family companions (Grandfather vs Grandmother)
        grandpa = client.post(
            "/api/companions",
            data={
                "name": "Thatha Rao",
                "relationship": "Grandfather",
                "preferred_language": "te-IN",
                "biography": "Worked at Kazipet railway station for 34 years.",
                "birth_year": "1942",
                "is_deceased": "true",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
            files={"photo": ("thatha.png", _make_png_bytes(), "image/png")},
        )
        assert grandpa.status_code == 201, grandpa.text
        g_id = grandpa.json()["id"]
        assert grandpa.json()["photo_url"] == f"/api/companions/{g_id}/photo"
        assert grandpa.json()["is_deceased"] is True

        grandma = client.post(
            "/api/companions",
            data={
                "name": "Ammamma Lakshmi",
                "relationship": "Grandmother",
                "preferred_language": "te-IN",
                "biography": "Famous for mango avakai pickles and classical veena.",
                "birth_year": "1946",
                "is_deceased": "false",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
        )
        assert grandma.status_code == 201, grandma.text
        gm_id = grandma.json()["id"]

        # 2. Add strictly isolated memories to each profile
        f1 = client.post(
            f"/api/companions/{g_id}/facts",
            json={
                "category": "career",
                "provenance": "verified_fact",
                "title": "Monsoon Steam Engines",
                "content": "Thatha drove steam locomotives from Warangal to Vijayawada.",
                "language_code": "te-IN",
            },
        )
        assert f1.status_code == 201

        f2 = client.post(
            f"/api/companions/{gm_id}/facts",
            json={
                "category": "tradition",
                "provenance": "family_provided",
                "title": "Summer Avakai Recipe",
                "content": "Ammamma always crushed mustard seeds on the stone mortar every May.",
                "language_code": "te-IN",
            },
        )
        assert f2.status_code == 201

        # Verify strict memory isolation across API list and retrieval engine
        g_facts = client.get(f"/api/companions/{g_id}/facts").json()
        gm_facts = client.get(f"/api/companions/{gm_id}/facts").json()
        assert len(g_facts) == 1 and g_facts[0]["title"] == "Monsoon Steam Engines"
        assert len(gm_facts) == 1 and gm_facts[0]["title"] == "Summer Avakai Recipe"

        with get_db() as conn:
            comp_g, retrieved_g = retrieve_companion_memories(conn, g_id, "Tell me about avakai pickle")
            assert all(item["title"] != "Summer Avakai Recipe" for item in retrieved_g)
            prompt_g = build_companion_system_prompt(comp_g, retrieved_g, "te-IN")
            assert "Summer Avakai Recipe" not in prompt_g
            assert "NEVER claim to be physically alive" in prompt_g

        # Verify photo download works and deletion cleans up cleanly
        photo_res = client.get(f"/api/companions/{g_id}/photo")
        assert photo_res.status_code == 200
        assert client.delete(f"/api/companions/{gm_id}").status_code == 200
        assert len(client.get("/api/companions").json()) == 1


def test_deceased_companion_voice_cloning_gate_and_sample_duration(tmp_path: Path):
    with _fresh_client(tmp_path) as client:
        # Short 2.0s silent fixture is preserved honestly with short_sample status and silent category
        too_short = client.post(
            "/api/voice-profiles",
            data={
                "family_member_name": "Thatha",
                "language_code": "te-IN",
                "consent_granted": "true",
                "consent_rights_confirmed": "true",
            },
            files={"file": ("short.wav", _make_wav_bytes(seconds=2.0, amplitude=0), "audio/wav")},
        )
        assert too_short.status_code == 201
        assert too_short.json()["status"] == "short_sample"
        assert too_short.json()["failure_category"] == "silent"

        # Valid 6s sample succeeds locally and reports honest pending_registration without API key
        ok_vp = client.post(
            "/api/voice-profiles",
            data={
                "family_member_name": "Thatha",
                "language_code": "te-IN",
                "consent_granted": "true",
                "consent_rights_confirmed": "true",
            },
            files={"file": ("valid.wav", _make_wav_bytes(seconds=6.0), "audio/wav")},
        )
        assert ok_vp.status_code == 201
        vp_id = ok_vp.json()["id"]
        assert ok_vp.json()["sample_duration_seconds"] == 6.0

        # Deceased companion profile is ALWAYS saveable; unactivated voice falls back to STANDARD cleanly
        fallback_comp = client.post(
            "/api/companions",
            data={
                "name": "Thatha",
                "is_deceased": "true",
                "voice_mode": "cloned_voice",
                "voice_profile_id": vp_id,
                "consent_confirmed": "true",
                "consent_evidence_note": "",
            },
        )
        assert fallback_comp.status_code == 201
        assert fallback_comp.json()["voice_routing_mode"] == "STANDARD"

        # Generating cloned test phrase without active sarvam_voice_id fails cleanly (never fakes cloning!)
        test_phrase = client.post(f"/api/voice-profiles/{vp_id}/test-phrase", json={"text": "Hello"})
        assert test_phrase.status_code == 400


def test_conversations_ws_and_promotion_approval_and_legacy(tmp_path: Path):
    with _fresh_client(tmp_path) as client:
        comp = client.post(
            "/api/companions",
            data={"name": "Amma", "relationship": "Mother", "preferred_language": "hi-IN"},
        ).json()
        cid = comp["id"]

        # Start conversation via REST and confirm honest failure when key unset
        conv = client.post("/api/conversations", json={"companion_id": cid, "language_code": "hi-IN"})
        assert conv.status_code == 201
        conv_id = conv.json()["id"]

        turn_attempt = client.post(
            f"/api/conversations/{conv_id}/turns/text",
            json={"text": "How was my first day at school?", "language_code": "hi-IN"},
        )
        assert turn_attempt.status_code == 502
        assert "SARVAM_API_KEY" in turn_attempt.json()["detail"]

        # WebSocket connects cleanly and reports honest error state when SARVAM_API_KEY unset
        with client.websocket_connect(f"/api/ws/conversations/{cid}") as ws:
            ready = ws.receive_json()
            assert ready["type"] == "session.ready"
            assert ready["state"] == "error"
            assert ready["stt_connected"] is False
            err = ws.receive_json()
            assert err["type"] == "error"
            assert "SARVAM_API_KEY" in err["message"]
            ws.send_json({"type": "end"})
            ended = ws.receive_json()
            assert ended["type"] == "state" and ended["state"] == "ended"

        # Digital Legacy CRUD + Consent enforcement + Revocation
        no_consent = client.post(
            "/api/legacy",
            data={
                "companion_id": cid,
                "creator_name": "Amma",
                "title": "For your 25th birthday",
                "milestone_type": "birthday",
                "recipient_name": "Chaitanya",
                "message_text": "May you stay kind and fearless.",
                "consent_confirmed": "false",
            },
        )
        assert no_consent.status_code == 400

        created_leg = client.post(
            "/api/legacy",
            data={
                "companion_id": cid,
                "creator_name": "Amma",
                "title": "For your wedding day",
                "milestone_type": "wedding",
                "recipient_name": "Chaitanya",
                "recipient_relationship": "Son",
                "message_text": "Carry family warmth into your new home.",
                "delivery_condition": "Unlock on wedding morning",
                "consent_confirmed": "true",
            },
            files={"audio_file": ("blessing.wav", _make_wav_bytes(seconds=2.0), "audio/wav")},
        )
        assert created_leg.status_code == 201
        leg_id = created_leg.json()["id"]
        assert created_leg.json()["audio_url"] == f"/api/legacy/{leg_id}/audio"
        assert client.get(f"/api/legacy/{leg_id}/audio").status_code == 200
        assert client.delete(f"/api/legacy/{leg_id}").status_code == 200
        assert client.get("/api/legacy").json() == []


def test_ws_speech_end_pads_trailing_silence_before_flush(tmp_path: Path, monkeypatch):
    import asyncio
    import base64
    from app.routers import conversations as conv_router

    sent_ops: list[tuple[str, int]] = []

    class FakeSttWs:
        async def recv(self):
            await asyncio.sleep(60)

        async def send_realtime_audio_input(self, payload):
            raw = base64.b64decode(payload.audio)
            sent_ops.append(("audio", len(raw)))
            assert raw == b"\x00" * len(raw)

        async def send_realtime_flush(self, payload):
            sent_ops.append(("flush", 0))

        async def send_realtime_end(self, payload):
            sent_ops.append(("end", 0))

    class FakeSttCtx:
        async def __aenter__(self):
            return FakeSttWs()

        async def __aexit__(self, *args):
            return False

    class FakeRtStreaming:
        def connect(self, **kwargs):
            return FakeSttCtx()

    class FakeAsyncClient:
        speech_to_text_realtime_streaming = FakeRtStreaming()

    with _fresh_client(tmp_path) as client:
        comp = client.post(
            "/api/companions",
            data={
                "name": "Test Silence",
                "relationship": "Grandmother",
                "preferred_language": "en-IN",
                "voice_mode": "bulbul_preset",
                "consent_confirmed": "true",
            },
        )
        assert comp.status_code == 201
        cid = comp.json()["id"]

        monkeypatch.setenv("SARVAM_API_KEY", "sk_test_dummy")
        from app.config import get_settings

        get_settings.cache_clear()
        monkeypatch.setattr(conv_router, "get_async_sarvam_client", lambda: FakeAsyncClient())

        with client.websocket_connect(f"/api/ws/conversations/{cid}") as ws:
            ws.send_json({"type": "start", "language_code": "en-IN"})
            while True:
                msg = ws.receive_json()
                if msg.get("type") == "session.ready":
                    assert msg["stt_connected"] is True
                    break
            ws.send_json({"type": "speech_end"})
            while True:
                msg = ws.receive_json()
                if msg.get("type") == "state" and msg.get("state") == "transcribing":
                    break
            ws.send_json({"type": "end"})
            while True:
                msg = ws.receive_json()
                if msg.get("type") == "state" and msg.get("state") == "ended":
                    break

    audio_ops = [op for op in sent_ops if op[0] == "audio"]
    flush_idx = next(i for i, op in enumerate(sent_ops) if op[0] == "flush")
    assert len(audio_ops) == 15
    assert sum(sz for _, sz in audio_ops) == 15 * 2048
    assert all(op[0] == "audio" for op in sent_ops[:flush_idx])
