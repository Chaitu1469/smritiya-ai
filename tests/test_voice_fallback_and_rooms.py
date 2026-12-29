import io
import math
import struct
import sys
import wave
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))

from app.config import get_settings
from app.database import init_db
from app.main import create_app
from app.services.standard_voice_catalog import (
    NEUTRAL_VOICE_CONSENT_TEXT,
    list_standard_voices,
    select_standard_voice,
)
from app.services.voice_cloning_service import (
    analyze_voice_sample,
    classify_voice_error,
    resolve_voice_route,
)


def _make_wav_bytes(segments: list[tuple[float, float]], sample_rate: int = 16000) -> bytes:
    """
    Build deterministic PCM16 mono WAV from (duration_seconds, amplitude) segments.
    amplitude=0.0 produces digital silence; amplitude=0.3 produces 220 Hz voiced tone.
    """
    samples: list[int] = []
    for dur, amp in segments:
        count = int(dur * sample_rate)
        for i in range(count):
            if amp <= 0:
                samples.append(0)
            else:
                val = amp * math.sin(2.0 * math.pi * 220.0 * (i / sample_rate))
                samples.append(int(max(-1.0, min(1.0, val)) * 32767))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack(f"<{len(samples)}h", *samples))
    return buf.getvalue()


@pytest.fixture()
def isolated_client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test.db"
    storage_dir = tmp_path / "storage"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")
    monkeypatch.setenv("STORAGE_DIR", str(storage_dir))
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    get_settings.cache_clear()
    init_db(db_file)
    app = create_app()
    with TestClient(app) as client:
        yield client
    get_settings.cache_clear()


def test_vad_detects_empty_silent_short_mixed_and_sufficient_speech(tmp_path: Path):
    empty_p = tmp_path / "empty.wav"
    empty_p.write_bytes(b"")
    assert analyze_voice_sample(empty_p)["condition"] == "empty"

    corrupt_p = tmp_path / "corrupt.wav"
    corrupt_p.write_bytes(b"NOT_A_VALID_WAV_HEADER_1234567890")
    assert analyze_voice_sample(corrupt_p)["condition"] == "corrupted"

    silent_p = tmp_path / "silent.wav"
    silent_p.write_bytes(_make_wav_bytes([(6.0, 0.0)]))
    res_silent = analyze_voice_sample(silent_p)
    assert res_silent["condition"] == "silent"
    assert res_silent["speech_detected"] is False

    one_sec_p = tmp_path / "one_sec.wav"
    one_sec_p.write_bytes(_make_wav_bytes([(1.0, 0.3)]))
    res_1s = analyze_voice_sample(one_sec_p)
    assert res_1s["condition"] == "short_speech"
    assert 0.8 <= res_1s["vocal_duration_seconds"] <= 1.2

    two_sec_p = tmp_path / "two_sec.wav"
    two_sec_p.write_bytes(_make_wav_bytes([(2.0, 0.3)]))
    res_2s = analyze_voice_sample(two_sec_p)
    assert res_2s["condition"] == "short_speech"
    assert 1.8 <= res_2s["vocal_duration_seconds"] <= 2.2

    # Exact production bug reproduction: 6.0s file containing only 2.0s actual speech + 4.0s silence
    padded_6s_p = tmp_path / "six_sec_two_sec_speech.wav"
    padded_6s_p.write_bytes(_make_wav_bytes([(2.0, 0.0), (2.0, 0.3), (2.0, 0.0)]))
    res_6s = analyze_voice_sample(padded_6s_p)
    assert res_6s["duration_seconds"] == pytest.approx(6.0, abs=0.1)
    assert res_6s["condition"] == "short_speech"
    assert res_6s["vocal_duration_seconds"] < 4.0

    valid_5s_p = tmp_path / "valid_5s.wav"
    valid_5s_p.write_bytes(_make_wav_bytes([(0.3, 0.0), (5.0, 0.3), (0.3, 0.0)]))
    res_5s = analyze_voice_sample(valid_5s_p)
    assert res_5s["condition"] == "sufficient"
    assert res_5s["vocal_duration_seconds"] >= 4.0


def test_standard_voice_catalog_and_neutral_routing():
    te_fem = select_standard_voice("te-IN", "feminine")
    te_masc = select_standard_voice("te-IN", "masculine")
    assert te_fem["supported"] is True and te_fem["voice_id"] == "kavitha_te_conversation"
    assert te_masc["supported"] is True and te_masc["voice_id"] == "tarun_te_narration"

    en_list = list_standard_voices("en-IN", "feminine")
    assert en_list["native_supported"] is True
    assert en_list["voices"][0]["presentation"] == "feminine"

    # Non-Bulbul language must honestly report unavailable TTS
    ur = select_standard_voice("ur-IN", "feminine")
    assert ur["supported"] is False and ur["voice_id"] == ""

    # Never assume relationship or hardcode name in consent text
    assert "grandfather" not in NEUTRAL_VOICE_CONSENT_TEXT.lower()
    assert "grandmother" not in NEUTRAL_VOICE_CONSENT_TEXT.lower()
    assert "chai" not in NEUTRAL_VOICE_CONSENT_TEXT.lower()

    # Routing returns CLONED only with active consented clone + voice_id
    route_std = resolve_voice_route(
        {"voice_mode": "cloned_voice", "voice_preference": "masculine", "bulbul_speaker": ""},
        {"consent_granted": 1, "consent_rights_confirmed": 1, "status": "short_sample", "sarvam_voice_id": ""},
        "en-IN",
    )
    assert route_std["mode"] == "STANDARD"
    assert route_std["is_cloned"] is False
    assert route_std["standard_voice"]["voice_id"] == "shubh_en_narration_gentle"

    route_cloned = resolve_voice_route(
        {"voice_mode": "cloned_voice", "voice_preference": "feminine"},
        {"consent_granted": 1, "consent_rights_confirmed": 1, "status": "active", "sarvam_voice_id": "vc_real_123"},
        "en-IN",
    )
    assert route_cloned["mode"] == "CLONED"
    assert route_cloned["cloned_voice_id"] == "vc_real_123"


def test_optional_voice_sample_all_cases_never_block_profile(isolated_client: TestClient):
    # Create profile with NO voice sample — must succeed cleanly with STANDARD voice
    create_resp = isolated_client.post(
        "/api/companions",
        data={
            "name": "Chai",
            "relationship": "Friend",
            "preferred_language": "en-IN",
            "voice_preference": "feminine",
        },
    )
    assert create_resp.status_code == 201
    comp = create_resp.json()
    cid = comp["id"]
    assert comp["voice_routing_mode"] == "STANDARD"
    assert comp["standard_voice_id"] == "aparna_en_companion"

    # Case C: No audio uploaded
    r_none = isolated_client.post(
        f"/api/companions/{cid}/voice-sample",
        data={"language_code": "en-IN", "voice_preference": "feminine"},
    )
    assert r_none.status_code == 200
    assert r_none.json()["voice_creation_status"] == "standard_no_audio"
    assert r_none.json()["cloned"] is False

    # Case C: Empty audio file
    r_empty = isolated_client.post(
        f"/api/companions/{cid}/voice-sample",
        files={"file": ("empty.wav", b"", "audio/wav")},
        data={"consent_granted": "true", "consent_rights_confirmed": "true"},
    )
    assert r_empty.status_code == 200
    assert r_empty.json()["voice_creation_status"] == "standard_no_audio"

    # Case E: Unsupported file extension
    r_badext = isolated_client.post(
        f"/api/companions/{cid}/voice-sample",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
        data={"consent_granted": "true", "consent_rights_confirmed": "true"},
    )
    assert r_badext.status_code == 200
    assert r_badext.json()["voice_creation_status"] == "fallback_unsupported_format"

    # Case E: Corrupted WAV file
    r_corrupt = isolated_client.post(
        f"/api/companions/{cid}/voice-sample",
        files={"file": ("bad.wav", b"corrupt_header_bytes", "audio/wav")},
        data={"consent_granted": "true", "consent_rights_confirmed": "true"},
    )
    assert r_corrupt.status_code == 200
    assert r_corrupt.json()["voice_creation_status"] == "fallback_corrupted_audio"

    # Case D: Silent 6s WAV file
    r_silent = isolated_client.post(
        f"/api/companions/{cid}/voice-sample",
        files={"file": ("silent.wav", _make_wav_bytes([(6.0, 0.0)]), "audio/wav")},
        data={"consent_granted": "true", "consent_rights_confirmed": "true"},
    )
    assert r_silent.status_code == 200
    assert r_silent.json()["voice_creation_status"] == "fallback_silent_audio"
    assert r_silent.json()["sample_saved"] is False

    # Case B: 6s WAV with only 2s speech — MUST preserve sample AND auto-fallback to STANDARD
    with patch("app.routers.companions.create_sarvam_voice_profile") as mock_clone:
        r_short = isolated_client.post(
            f"/api/companions/{cid}/voice-sample",
            files={"file": ("short_6s.wav", _make_wav_bytes([(2.0, 0.0), (2.0, 0.35), (2.0, 0.0)]), "audio/wav")},
            data={"consent_granted": "true", "consent_rights_confirmed": "true"},
        )
        assert r_short.status_code == 200
        body = r_short.json()
        assert body["voice_creation_status"] == "fallback_short_sample"
        assert body["sample_saved"] is True
        assert body["cloned"] is False
        assert body["voice_routing_mode"] == "STANDARD"
        mock_clone.assert_not_called()

    # Profile still exists and HTTP conversation room creation + end works cleanly
    room_resp = isolated_client.post("/api/conversations", json={"companion_id": cid, "language_code": "en-IN"})
    assert room_resp.status_code == 201
    room_id = room_resp.json()["id"]
    assert room_id

    end_resp = isolated_client.post(f"/api/conversations/{room_id}/end")
    assert end_resp.status_code == 200
    assert end_resp.json()["status"] == "ended"

    # Standard voices list endpoint returns SDK-verified speakers
    sv_resp = isolated_client.get("/api/companions/voices/standard?language_code=en-IN&voice_preference=masculine")
    assert sv_resp.status_code == 200
    assert sv_resp.json()["voices"][0]["presentation"] == "masculine"

    # Health endpoint reports transport_mode + websocket_supported
    h = isolated_client.get("/api/health").json()
    assert "websocket_supported" in h and "transport_mode" in h

    # Error classification covers vocal_duration
    cat, friendly = classify_voice_error(Exception("422 VALIDATION_FAILED vocal_duration: Please speak for at least 4 seconds"))
    assert cat == "vocal_duration"
    assert "standard voice" in friendly.lower()


def test_quiet_full_length_sample_reaches_sarvam_and_retry_switches_mode(
    isolated_client: TestClient, monkeypatch
):
    monkeypatch.setenv("SARVAM_API_KEY", "sk_test_dummy_key")
    monkeypatch.setenv("CONTENT_STUDIO_ENABLED", "true")
    monkeypatch.setenv("VOICE_CLONING_ENABLED", "true")
    get_settings.cache_clear()

    create_resp = isolated_client.post(
        "/api/companions",
        data={
            "name": "Quiet Mic Test",
            "relationship": "Grandparent",
            "preferred_language": "en-IN",
            "voice_preference": "masculine",
        },
    )
    assert create_resp.status_code == 201
    cid = create_resp.json()["id"]

    # 6.0s quiet laptop-level speech (~amp=0.008) MUST reach Sarvam create_voice instead of failing local VAD
    quiet_6s = _make_wav_bytes([(0.3, 0.0), (5.4, 0.008), (0.3, 0.0)])
    with patch(
        "app.routers.companions.create_sarvam_voice_profile",
        return_value={
            "sarvam_voice_id": "vc_quiet_ok",
            "status": "active",
            "reference_text": "hello world",
            "provider_metadata_json": "{}",
        },
    ) as mock_clone:
        r_ok = isolated_client.post(
            f"/api/companions/{cid}/voice-sample",
            files={"file": ("quiet_6s.wav", quiet_6s, "audio/wav")},
            data={
                "consent_granted": "true",
                "consent_rights_confirmed": "true",
                "consent_authorizer_name": "Tester",
            },
        )
        assert r_ok.status_code == 200
        assert mock_clone.call_count == 1
        assert r_ok.json()["cloned"] is True
        assert r_ok.json()["voice_routing_mode"] == "CLONED"
        assert r_ok.json()["companion"]["voice_mode"] == "cloned_voice"

    # Also verify POST /api/voice-profiles/{id}/register switches the linked companion to cloned_voice
    c2 = isolated_client.post(
        "/api/companions",
        data={"name": "Retry Switch Test", "relationship": "Parent", "preferred_language": "en-IN"},
    ).json()
    cid2 = c2["id"]
    with patch("app.routers.companions.create_sarvam_voice_profile", side_effect=RuntimeError("503 temporary")):
        r_fail = isolated_client.post(
            f"/api/companions/{cid2}/voice-sample",
            files={"file": ("sample_6s.wav", _make_wav_bytes([(6.0, 0.25)]), "audio/wav")},
            data={
                "consent_granted": "true",
                "consent_rights_confirmed": "true",
                "consent_authorizer_name": "Tester",
            },
        )
        assert r_fail.status_code == 200
        vp_id = r_fail.json()["companion"]["voice_profile_id"]
        assert vp_id
        assert r_fail.json()["companion"]["voice_mode"] == "bulbul_preset"

    with patch(
        "app.routers.voice_profiles.create_sarvam_voice_profile",
        return_value={
            "sarvam_voice_id": "vc_retry_ok",
            "status": "active",
            "reference_text": "retry transcript",
            "provider_metadata_json": "{}",
        },
    ):
        r_retry = isolated_client.post(f"/api/voice-profiles/{vp_id}/register")
        assert r_retry.status_code == 200
        assert r_retry.json()["status"] == "active"

    comp_after = isolated_client.get(f"/api/companions/{cid2}").json()
    assert comp_after["voice_mode"] == "cloned_voice"
    assert comp_after["voice_routing_mode"] == "CLONED"
    assert comp_after["voice_creation_status"] == "cloned_ready"

    # Abandoned empty ended conversation room should be hidden from default GET /api/conversations
    room_id = isolated_client.post("/api/conversations", json={"companion_id": cid2}).json()["id"]
    assert any(x["id"] == room_id for x in isolated_client.get("/api/conversations", params={"companion_id": cid2}).json())
    isolated_client.post(f"/api/conversations/{room_id}/end")
    assert not any(x["id"] == room_id for x in isolated_client.get("/api/conversations", params={"companion_id": cid2}).json())
    assert any(
        x["id"] == room_id
        for x in isolated_client.get("/api/conversations", params={"companion_id": cid2, "include_empty": "true"}).json()
    )
