# Smritiya AI — Capability Matrix

Statuses strictly follow engineering verification discipline:
- **Working and verified:** Built and verified via local tests, WebSocket protocol checks, and/or live browser + Sarvam API checks without simulated responses.
- **Verified reachable (usage gated):** Authenticated Sarvam endpoint verified healthy cleanly (`list_voices` / config checks); full heavy/billable generation preserved during build stage behind consent & quota controls.
- **Partially implemented:** Feature exists with documented technical boundary (noted explicitly).
- **Planned:** Future cloud/enhancement work outside current local release.

| Module / Capability | Status | Verification Evidence & Technical Notes |
| --- | --- | --- |
| Family Directory & Profiles (`/companions`, `/companions/new`, `/companions/:id`) | Working and verified | 8-step guided builder, client Web Audio validation, typographic `PersonIdentity` or real uploaded photo, CRUD, Edit/Archive/Restore, duplicate active guard (`HTTP 409`), and `<ConfirmDialog>` deletion verified in pytest & browser. |
| Living Family Archive UI (`#F3F0E9`, `#FAF9F5`, `#EAE6DC`, `#35483A`, `#414B3B`, `#A66D53`) | Working and verified | Pure editorial typography (`DM Serif Display` + `Manrope`), zero stock images or dark glowing orbs, native `<dialog>` consent & confirmation modals, horizontal `AudioLevelVisualizer`, verified at `1440×900` & `390×844`. |
| Sample Upload, Duration & Clarity Validation + SHA-256 Duplicate Guard | Working and verified | Rejects `<5s` WAV clips, unconsented submissions (`HTTP 400`), and duplicate audio uploads within companion scope (`HTTP 409`). |
| **Browser AudioWorklet (`16 kHz linear16`) + VAD + Auto Barge-In** | Working and verified | `pcm-capture-worklet.js` AudioWorkletProcessor (with ScriptProcessor fallback), RMS energy silence detection, and instant playback interrupt. |
| **Real-Time Conversation Pipeline (Saaras -> 105B Conversations -> Bulbul/IVC WS)** | Working and verified | Live WebSocket session streamed grounded `sarvam-105b-conversations` reply and `bulbul:v4-flash` PCM chunks with citation grounding. |
| **Sarvam Instant Voice Cloning (`create_voice`, `list_voices`, `convert`, `delete_voice`)** | Verified reachable (usage gated) | `voice_cloning.list_voices` verified `healthy` (`611.1 ms`) in live probe; create/clone/delete flow strictly consent-gated in UI & backend. |
| **Hybrid SQLite FTS5 RAG & Evidence Sufficiency Guard** | Working and verified | FTS5 BM25 + lexical + provenance scoring strictly by `companion_id`; flags insufficient evidence honestly. |
| **Memories Archive, Recorder & Voice Bridge (`/vault`, `/record`, `/memories/:id`, `/voice-bridge/:id`)** | Working and verified | Search-synced (`?q=`), XHR upload progress bar, `>30s` Batch + `with_diarization` toggle, 105B truthfulness separation, JPEG/PNG EXIF extraction, and voice journals. |
| **Family Timeline (`/timeline`), Connections Map & Contributions (`/family`)** | Working and verified | Chronological event CRUD, natural botanical SVG entity map across real DB entities, and relative contribution review workflow. |
| **Conversations & Approval Gate (`/conversations`)** | Working and verified | Session transcript replay, playable turn WAVs, JSON export, deletion, and explicit `/promote` biography approval gate. |
| **Saved Milestone Messages (`/legacy`)** | Working and verified | Consent-locked creation, audio blessing playback, recipient rules, and permanent revocation verified. |
| **Settings (`/settings`), Privacy Audit Trail & JSON Export (`/privacy`)** | Working and verified | Server-only custody inside gitignored `backend/.env` (`Configured (••••Wd0w)`), live 4-service probe, storage accounting, and audit trail. |
| Multi-Tenant Cloud Auth / S3 Deployment | Planned | Current release targets local-first private SQLite & filesystem isolation. |
