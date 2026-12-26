"""
Opt-in live integration tests for Sarvam APIs.
Automatically skipped when SARVAM_API_KEY is unset in environment / .env.
Run manually once key is configured:
    backend/.venv/Scripts/python.exe -m pytest tests/test_sarvam_live.py -v
"""
import base64
import io
import os
import sys
from pathlib import Path

import pytest
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / "backend" / ".env", override=False)
load_dotenv(ROOT / ".env", override=False)

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY", "").strip()
pytestmark = pytest.mark.skipif(
    not SARVAM_API_KEY,
    reason="SARVAM_API_KEY is not set in .env; live API tests skipped.",
)

BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def test_live_sarvam_105b_and_saaras_and_tts():
    from sarvamai import SarvamAI

    client = SarvamAI(api_subscription_key=SARVAM_API_KEY)

    chat = client.chat.completions_v2(
        model="sarvam-105b",
        reasoning_effort="none",
        max_tokens=50,
        messages=[{"role": "user", "content": "Say hello in one short sentence."}],
    )
    assert chat.choices[0].message.content.strip() != ""

    tts = client.text_to_speech.convert(
        text="This is a live Smritiya AI family memory verification clip.",
        language_code="en-IN",
        model="bulbul:v4-flash",
        speaker="shubh_en_narration_gentle",
        output_audio_codec="wav",
    )
    wav_bytes = base64.b64decode(tts.audios[0])
    assert len(wav_bytes) > 1000

    stt = client.speech_to_text.transcribe(
        file=("live_check.wav", io.BytesIO(wav_bytes), "audio/wav"),
        model="saaras:v4",
        mode="transcribe",
        language_code="en-IN",
    )
    assert "smritiya" in stt.transcript.lower() or len(stt.transcript.strip()) > 0
