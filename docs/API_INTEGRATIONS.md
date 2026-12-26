# Sarvam AI API Integrations & Protocol Reference

All Sarvam API calls run **exclusively on the FastAPI backend** using `SARVAM_API_KEY` (`api-subscription-key`). No API credentials ever ship in frontend JavaScript bundles.

---

## 1. Instant Voice Cloning (`sarvamai` >= 0.1.51)

- **Voice Profile Creation:** `POST /voices/create` (`client.voice_cloning.create_voice`)
  - Implemented in `backend/app/services/voice_cloning_service.py` -> `create_sarvam_voice_profile()`.
  - Persists returned `sarvam_voice_id` (`svc-*`), `reference_text`, and provider metadata in `voice_profiles` linked to `companions`.
  - Validates local clip duration (`>=5s`, recommending `10–15s`) and clear RMS audio before upload.
- **Cloned Voice Synthesis (Test Phrase & Bridge):** `POST /voices/clone` (`client.voice_cloning.convert`)
  - Implemented in `synthesize_cloned_test_phrase()` and `synthesize_cloned_voice_audio()`.
- **Real-Time Cloned Speech Streaming:** `wss://api.sarvam.ai/voices/clone/ws` (`AsyncSarvamAI.voice_cloning_streaming.connect`)
  - Implemented in `backend/app/services/realtime_conversation_service.py` -> `_synthesize_cloned_ws_turn()`.
  - Sends `VoiceCloningConfigureConnection` with saved `voice_id`, `target_language_code`, `output_audio_codec="linear16"`, `speech_sample_rate=22050`, then streams text frames (`VoiceCloningSendText`) + `FlushSignal()`, forwarding PCM chunks live to the browser `RealtimePcmPlayer`.
- **Voice Inspection & Revocation:** `GET /voices/{voice_id}` and `DELETE /voices/delete/{voice_id}` (`delete_voice`).

**Supported Cloning Languages (12):** `as-IN`, `bn-IN`, `en-IN`, `gu-IN`, `hi-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN`.

---

## 2. Saaras Speech-to-Text (`saaras:v4`)

- **Real-Time Streaming:** `wss://api.sarvam.ai/speech-to-text-realtime/ws` (`AsyncSarvamAI.speech_to_text_realtime_streaming.connect`)
  - Implemented in `backend/app/routers/conversations.py` (`/api/ws/conversations/{companion_id}`).
  - Streams `linear16` `16000 Hz` mono PCM frames wrapped in `RealtimeAudioInput(audio=b64)`.
  - Emits live `transcript.partial`, `transcript.final`, and triggers immediate playback interruption on `vad.speech_start`.
- **REST (<30s) & Batch Job (>30s):** `POST /speech-to-text` & `POST /speech-to-text/job/v1` in `saaras_service.py`.

---

## 3. Sarvam 105B Conversations & Language Intelligence

- **Endpoint:** `POST /v2/chat/completions` (`AsyncSarvamAI.chat.completions_v2` / `SarvamAI.chat.completions_v2`).
- **Real-Time Dialogue Model:** `sarvam-105b-conversations` (`stream=True`) in `realtime_conversation_service.py` with bounded recent context (last 8 turns) + top-K retrieved companion memories.
- **Structured Story Analysis & Translation Model:** `sarvam-105b` in `story_service.py` and `voice_bridge_service.py`.

---

## 4. Bulbul Text-to-Speech (Separately Labeled Alternative)

- **Endpoint / WS:** `POST /text-to-speech` and `AsyncSarvamAI.text_to_speech_streaming.connect`.
- **Models:** `bulbul:v4-flash` (`<name>_<lang>_<style>` speakers) and `bulbul:v3` (`shubh`, etc.).
- Used **only** when a companion explicitly selects `"Bulbul Preset Narrator (Non-Cloned)"` or in explicit fallback mode—never substituted silently for a cloned family voice.
