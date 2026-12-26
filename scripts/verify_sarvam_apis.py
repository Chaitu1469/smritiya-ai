"""
Live verification script for Sarvam AI APIs used by Smritiya AI.
Run after setting SARVAM_API_KEY in .env:
    backend/.venv/Scripts/python.exe scripts/verify_sarvam_apis.py
"""
import io
import os
import sys
import time
import wave
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / "backend" / ".env", override=False)
load_dotenv(ROOT / ".env", override=False)


def make_test_wav_bytes(seconds: float = 2.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * int(seconds * sample_rate))
    return buf.getvalue()


def main() -> int:
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key:
        print("ERROR: SARVAM_API_KEY is not set in .env. Add your Indus API key first.")
        return 1

    from sarvamai import SarvamAI

    client = SarvamAI(api_subscription_key=api_key)

    print("=== 1. Testing Sarvam 105B (chat.completions_v2) ===")
    t0 = time.monotonic()
    try:
        chat_res = client.chat.completions_v2(
            model="sarvam-105b",
            reasoning_effort="none",
            max_tokens=100,
            messages=[{"role": "user", "content": "Reply with exactly: SMRITIYA_105B_OK"}],
        )
        print(f"PASS ({time.monotonic() - t0:.2f}s):", chat_res.choices[0].message.content)
    except Exception as exc:
        print(f"FAIL ({time.monotonic() - t0:.2f}s):", exc)

    print("\n=== 2. Testing Bulbul TTS (bulbul:v4-flash) ===")
    t0 = time.monotonic()
    tts_audio_bytes = b""
    try:
        import base64

        tts_res = client.text_to_speech.convert(
            text="Namaste! Welcome to Smritiya AI family voice verification.",
            language_code="en-IN",
            model="bulbul:v4-flash",
            speaker="shubh_en_narration_gentle",
            output_audio_codec="wav",
        )
        tts_audio_bytes = base64.b64decode(tts_res.audios[0])
        print(f"PASS ({time.monotonic() - t0:.2f}s): received {len(tts_audio_bytes)} bytes WAV")
    except Exception as exc:
        print(f"FAIL ({time.monotonic() - t0:.2f}s):", exc)

    print("\n=== 3. Testing Saaras STT (saaras:v4) ===")
    t0 = time.monotonic()
    try:
        sample_wav = tts_audio_bytes or make_test_wav_bytes(2.0)
        stt_res = client.speech_to_text.transcribe(
            file=("verify.wav", io.BytesIO(sample_wav), "audio/wav"),
            model="saaras:v4",
            mode="transcribe",
            language_code="en-IN",
        )
        print(f"PASS ({time.monotonic() - t0:.2f}s): lang={stt_res.language_code} transcript={stt_res.transcript!r}")
    except Exception as exc:
        print(f"FAIL ({time.monotonic() - t0:.2f}s):", exc)

    print("\n=== 4. Testing Content Studio Instant Voice Cloning (Beta) ===")
    t0 = time.monotonic()
    created_voice_id = None
    try:
        import base64

        # Generate a >= 10s sample via Bulbul if needed so IVC meets duration threshold cleanly
        long_text = (
            "Our grandfather used to walk beside the Godavari river every morning during summer holidays "
            "and share stories about his childhood village, mango orchards, and family festivals."
        )
        sample_tts = client.text_to_speech.convert(
            text=long_text,
            language_code="en-IN",
            model="bulbul:v4-flash",
            speaker="shubh_en_narration_gentle",
            output_audio_codec="wav",
        )
        ref_wav = base64.b64decode(sample_tts.audios[0])
        voice_res = client.voice_cloning.create_voice(
            file=("verify_ref.wav", io.BytesIO(ref_wav), "audio/wav"),
            name="smritiya-verify-temp",
            language="en-IN",
            remove_background_noise=False,
        )
        created_voice_id = voice_res.data.voice_id
        clone_res = client.voice_cloning.convert(
            voice_id=created_voice_id,
            text="నమస్తే తాతయ్య, మీ చిన్ననాటి కథ చాలా బాగుంది.",
            language_code="te-IN",
            output_audio_codec="wav",
        )
        print(
            f"PASS ({time.monotonic() - t0:.2f}s): voice_id={created_voice_id}, "
            f"cloned_b64_len={len(clone_res.audio_b64)}"
        )
    except Exception as exc:
        print(f"FAIL ({time.monotonic() - t0:.2f}s):", exc)
    finally:
        if created_voice_id:
            try:
                client.voice_cloning.delete_voice(created_voice_id)
                print(f"Cleaned up temporary test voice {created_voice_id}")
            except Exception as del_exc:
                print(f"Cleanup warning for {created_voice_id}: {del_exc}")

    print("\n=== 5. Testing Mayura Translation Fallback (mayura:v1) ===")
    t0 = time.monotonic()
    try:
        tr_res = client.text.translate(
            input="My grandfather told us a story about his childhood village.",
            source_language_code="en-IN",
            target_language_code="te-IN",
            model="mayura:v1",
            mode="modern-colloquial",
        )
        print(f"PASS ({time.monotonic() - t0:.2f}s): {tr_res.translated_text!r}")
    except Exception as exc:
        print(f"FAIL ({time.monotonic() - t0:.2f}s):", exc)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
