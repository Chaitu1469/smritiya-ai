# Smritiya AI — Capability Matrix

Statuses strictly follow engineering verification discipline:
- **Working and verified:** Built and verified via local tests, WebSocket protocol checks, and/or live browser checks without simulated responses.
- **Implemented but awaiting API credentials:** Backend SDK/REST/WebSocket code and UI workflows implemented directly against verified `docs.sarvam.ai` and `sarvamai==0.1.52`; awaiting `SARVAM_API_KEY` in `.env` for live Sarvam execution.
- **Partially implemented:** Feature exists with documented technical boundary (noted explicitly).
- **Not supported by current API:** Documented API boundary.
- **Planned:** Future cloud/enhancement work outside current local release.

| Module / Capability | Status | Verification Evidence & Technical Notes |
| --- | --- | --- |
| Multi-Person Family Voice Library (`/`, `/companions`, `/companions/new`, `/companions/:id`) | Working and verified | CRUD, authentic photo upload, zero-cross-contamination fact retrieval, lifecycle filters, and deletion verified in pytest & browser QA. |
| Living Family Archive Editorial Design & Theme (`#211A17`, `#34261F`, `#26352B`, `#F7F0E5`) | Working and verified | Native `<dialog>` consent modal, accessible `<nav>` + mobile drawer, verified at desktop (`1440×900`) & mobile (`390×844`) with zero horizontal overflow. |
| Sample Upload, Duration & Clarity Validation + SHA-256 Duplicate Guard | Working and verified | Rejects `<5s` WAV clips, unconsented submissions (HTTP 400), and duplicate uploads within companion scope (HTTP 409). |
| **Browser AudioWorklet (`16 kHz linear16`) + VAD + Auto Barge-In** | Working and verified (code/UI); mic hardware requires live browser permission | Dedicated `pcm-capture-worklet.js` AudioWorkletProcessor (with ScriptProcessor fallback), RMS energy silence detection, and instant playback interrupt. |
| **Sarvam Instant Voice Cloning (`POST /voices/create`, `/voices/clone`, `DELETE /voices/delete/{id}`)** | Implemented but awaiting API credentials | `voice_cloning_service.py` wired to `sarvamai==0.1.52` SDK; returns honest setup error when `SARVAM_API_KEY` unset. |
| **Real-Time Conversation Pipeline (Saaras Realtime WS -> 105B Conversations -> Cloned Voice WS)** | Implemented but awaiting API credentials | FastAPI WS `/api/ws/conversations/{id}` + `AsyncSarvamAI` verified against local WS handshake tests; real latency telemetry logged per turn (`—` before live turns). |
| **Hybrid SQLite FTS5 RAG & Evidence Sufficiency Guard** | Working and verified | FTS5 BM25 + lexical + provenance scoring strictly by `companion_id`; flags low-evidence queries honestly (`test_advanced_platform.py`). |
| **Family Timeline (`/timeline`), Memory Graph & Contribution Review (`/family`)** | Working and verified | Chronological event CRUD, SVG relationship graph derived from real DB entities, and steward-gated contributor approval workflow. |
| **Photo-to-Memory EXIF & Emotional Voice Journal (`/vault`)** | Working and verified (transcription awaits API key) | Real JPEG/PNG dimensions & EXIF metadata extraction, personal reflection audio archive, date/keyword filtering, and honest Saaras error handling. |
| **Conversation History & User-Approved Memory Promotion** | Working and verified | Transcript export, turn listing, deletion, latency storage, and explicit `/promote` approval endpoint verified cleanly. |
| **Digital Legacy Milestone Messages & Voice Blessings (`/legacy`)** | Working and verified | Consent-locked creation, audio blessing playback, recipient conditions, and permanent revocation verified in pytest & browser. |
| **Service Health Registry (`/settings`), Audit Trail & JSON Export (`/privacy`)** | Working and verified | Probes never fake Healthy without real requests; masks API keys; exports clean archive JSON and logs consent/deletion events. |
| Multi-Tenant Cloud Auth / S3 Deployment | Planned | Current release targets local-first private family SQLite & filesystem isolation. |
