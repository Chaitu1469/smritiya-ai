# Smritiya AI — Capability Matrix

Statuses strictly follow engineering verification discipline:
- **Working and verified:** Built and verified via local tests, WebSocket protocol checks, and/or live browser checks without simulated responses.
- **Implemented but awaiting API credentials:** Backend SDK/REST/WebSocket code and UI workflows implemented directly against verified `docs.sarvam.ai` and `sarvamai==0.1.52`; awaiting `SARVAM_API_KEY` in `.env` for live Sarvam execution.
- **Partially implemented:** Feature exists with documented technical boundary (noted explicitly).
- **Not supported by current API:** Documented API boundary.
- **Planned:** Future cloud/enhancement work outside current local release.

| Module / Capability | Status | Verification Evidence & Technical Notes |
| --- | --- | --- |
| Multi-Person Family Voice Library (`/`, `/companions/new`, `/companions/:id`) | Working and verified | CRUD, authentic photo upload, zero-cross-contamination fact retrieval, and deletion verified in pytest (`test_platform_companions_and_realtime.py`) & UI tests. |
| Living Family Archive Editorial Design & Theme (`#211A17`, `#34261F`, `#26352B`, `#F7F0E5`) | Working and verified | Verified across desktop (`1440×900`, `1280×800`), tablet (`960×800`), mobile (`390×844`) with zero horizontal overflow. |
| Sample Upload, Duration & Clarity Validation + Consent Modal | Working and verified | Rejects `<5s` WAV clips and unconsented submissions (HTTP 400); verified in pytest and Vitest. |
| Browser Microphone PCM (`16 kHz linear16`) + `16 kHz WAV` Capture | Working and verified (code/UI); mic hardware requires live browser permission | Resamples Web Audio stream to `16 kHz` PCM for Saaras Realtime WS and WAV capture in `realtimeAudio.ts` & `audioRecorder.ts`. |
| **Sarvam Instant Voice Cloning (`POST /voices/create`, `/voices/clone`, `DELETE /voices/delete/{id}`)** | Implemented but awaiting API credentials | `voice_cloning_service.py` wired to `sarvamai==0.1.52` SDK; returns honest setup error when `SARVAM_API_KEY` unset. |
| **Real-Time Conversation Pipeline (Saaras Realtime WS -> 105B Conversations -> Cloned Voice WS)** | Implemented but awaiting API credentials | FastAPI WS `/api/ws/conversations/{id}` + `AsyncSarvamAI` verified against local WS handshake tests; awaits `SARVAM_API_KEY` for live STT/LLM/TTS streams. |
| **Interruption / Barge-In Handling** | Working and verified (cancel pipeline); live audio barge-in awaits API key | Client `interrupt` and server `vad.speech_start` cancel active asyncio turn task cleanly and call `RealtimePcmPlayer.interrupt()`. |
| True Full-Duplex Simultaneous Conversational Overlap | Partially implemented (turn-based streaming) | Uses responsive turn-based streaming (`Saaras Realtime` + `interrupt` cancellation) honestly labeled in UI rather than claiming full-duplex telephony. |
| Individual Companion Memory Retrieval & Fact Grounding | Working and verified | Isolated strictly by `companion_id` in `memory_retrieval_service.py`, verified against Grandpa vs. Grandma leakage in pytest. |
| Conversation History & User-Approved Memory Promotion | Working and verified | Transcript export, turn listing, deletion, and explicit `/promote` approval endpoint implemented cleanly. |
| Digital Legacy Milestone Messages & Voice Blessings | Working and verified | Consent-locked creation, audio blessing playback, recipient conditions, and permanent revocation verified in pytest. |
| Story Intelligence (`saaras:v4`, `sarvam-105b`) & Voice Bridge (`bulbul` fallback) | Implemented but awaiting API credentials | Existing REST/Batch/TTS integrations verified locally; live API calls skip/fail honestly until `SARVAM_API_KEY` is supplied. |
| Multi-Tenant Cloud Auth / S3 Deployment | Planned | Current release targets local-first private family SQLite & filesystem isolation. |
