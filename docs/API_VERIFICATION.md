# Sarvam AI API Verification Record

**Verification Date (Docs Inspection):** December 25, 2026  
**Source Inspected:** `https://docs.sarvam.ai` (live browser inspection)  
**Live Credential Verification:** Pending `SARVAM_API_KEY` configuration in `.env`

---

## 1. Authentication, Base URL, SDK & Credits

- **Base URL:** `https://api.sarvam.ai` (OpenAI-compatible Chat V2 uses `https://api.sarvam.ai/v2`)
- **Primary Auth Header:** `api-subscription-key: <SARVAM_API_KEY>`
  - Note: `Authorization: Bearer` works on STT, TTS, Translation, Chat, and `POST /voices/clone`, **but is rejected** on Dubbing, Document Translation, Document AI, and the Voice Cloning library (`/voices`). Always send `api-subscription-key` from the backend.
- **Official Python SDK:** `sarvamai` (`pip install -U sarvamai`).
  - Minimum versions from feature docs: `>=0.1.31a1` (Dubbing upload), `>=0.1.37` (Instant Voice Cloning), `>=0.1.51` (Realtime STT word timestamps).
- **Credits & Licensing:**
  - Verified accounts receive **₹100 free credits** (never expire, usable across APIs, production license included under EULA).
  - Exhausted credits return HTTP `402` (`insufficient_quota_error`).

---

## 2. Product 1 — Saaras (Speech-to-Text)

- **Status:** Documented & publicly accessible (`Implemented: Pending Live Key Test`)
- **Recommended Model:** `saaras:v4` (`saaras:v3` legacy; `saarika:v2.5` / `saaras:v2.5` deprecated)
- **Endpoints & SDK:**
  - **REST (<30s audio):** `POST /speech-to-text` (`client.speech_to_text.transcribe(...)`)
  - **Batch (up to 2 hours/file):** `POST /speech-to-text/job/v1` (`client.speech_to_text_job.*`)
  - **Realtime WS:** `GET /speech-to-text-realtime/ws`
- **Modes:** `transcribe`, `translate`, `verbatim`, `translit`, `codemix`
- **Supported Languages (23):** 22 Indian languages + English including `te-IN`, `hi-IN`, `en-IN`, `ta-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN`, `od-IN`, `as-IN`, `ur-IN`, etc. (`unknown` for auto-detect on REST).
- **Limits & Pricing:**
  - REST max duration: **30 seconds/request**. Batch max: **2 hours/file**, 20 files/job.
  - Formats: WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, raw PCM.
  - Rate limit (PAYG): `150 req/min` (REST), `20 req/min` (Batch).
  - Pricing: **₹0.49/min** (billed per second).

---

## 3. Product 2 — Sarvam 105B (Language Intelligence)

- **Status:** Documented & publicly accessible (`Implemented: Pending Live Key Test`)
- **Model IDs:**
  - `sarvam-105b` (128K context window; reasoning `low` on by default, disable with `reasoning_effort=None` for deterministic JSON `response_format`)
  - `sarvam-105b-conversations` (32K context, reasoning off)
- **Endpoints & SDK:**
  - V2 (recommended): `POST /v2/chat/completions` (`client.chat.completions_v2(...)`)
  - V1: `POST /v1/chat/completions` (`client.chat.completions(...)`)
- **Supported Languages (11):** `en-IN`, `hi-IN`, `te-IN`, `bn-IN`, `ta-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `pa-IN`, `od-IN` (native script, romanized, and code-mixed).
- **Limits & Pricing:**
  - Starter `max_tokens`: up to `4,096` (Pro `16,384`, Business `128,000`).
  - Rate limit (PAYG): `60 req/min`.
  - Pricing: **₹10 / 1M input tokens**, **₹0.25 / 1M cached**, **₹25 / 1M output tokens**.

---

## 4. Product 3 — Content Studio (Instant Voice Cloning & Dubbing)

### A. Instant Voice Cloning API (Beta)
- **Status:** Publicly documented Beta (`Pending Live Key Test`)
- **Endpoints & SDK (`sarvamai>=0.1.37`):**
  - `POST /voices/create` → `client.voice_cloning.create_voice(file=..., name=..., language=..., remove_background_noise=True)`
  - `GET /voices`, `GET /voices/{voice_id}`, `DELETE /voices/delete/{voice_id}`
  - `POST /voices/clone` → `client.voice_cloning.convert(voice_id=... | ref_audio=..., text=..., language_code=...)`
  - `POST /voices/clone/stream` & `GET /voices/clone/ws`
- **Supported Languages (12):** `as-IN`, `bn-IN`, `en-IN`, `gu-IN`, `hi-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN`. Cross-lingual supported.
- **Consent & Licensing:** Requires explicit speaker authorization/rights; prohibited for impersonation or unconsented deepfakes. Supports deletion/revocation via `DELETE /voices/delete/{voice_id}`.
- **Limits & Pricing:**
  - Saved voice reference: min **5s** (recommended **10–15s**), max 50 MB, up to **50 saved voices** on Starter.
  - Convert text max: **1,000 chars** (REST/stream).
  - Rate limit: `60 req/min`.
  - Pricing: **₹2.00 / 1,000 characters**.

### B. Dubbing API (Beta)
- **Status:** Publicly documented Beta (`Pending Live Key Test`)
- **Endpoints:** `POST /dubbing/jobs` (or `/jobs`), blob `PUT`, `POST /jobs/{job_id}/start`, `GET /jobs/{job_id}/live-status`, `GET /jobs/{job_id}/export-status`.
- **Supported Target Languages (12):** `en-IN`, `hi-IN`, `bn-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `or-IN` (note `or-IN` instead of `od-IN`), `pa-IN`, `ta-IN`, `te-IN`, `as-IN`.
- **Limits & Pricing:**
  - Rate limit: `5 req/min`.
  - Pricing: **₹40/min** of source media × target languages (significantly higher credit burn than Instant Voice Cloning + Text Translation).

---

## 5. Evaluated Fallback Products

### A. Bulbul (Text-to-Speech)
- **Models:** `bulbul:v4-flash` (latest, 200+ voices, ₹2.00 / 1K chars) and `bulbul:v3` (37 speakers, ₹3.00 / 1K chars).
- **Endpoint:** `POST /text-to-speech` (`client.text_to_speech.convert(...)`), max `2,500` chars (REST), 11 languages (`hi-IN`, `en-IN`, `te-IN`, `ta-IN`, `bn-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`), `150 req/min`.
- **Role in Smritiya AI:** Used when user declines voice cloning consent or if Instant Voice Cloning Beta is unavailable.

### B. Mayura / Sarvam Translate (Text Translation)
- **Models:** `mayura:v1` (11 languages, `modern-colloquial` / `code-mixed` / `formal`, max `1,000` chars, ₹2.00 / 1K chars) and `sarvam-translate:v1` (23 languages, `formal`, max `2,000` chars).
- **Endpoint:** `POST /translate` (`client.text.translate(...)`), `60 req/min`.

---

## 6. Live API Verification Results

Verified live on December 26, 2026 via backend connectivity probes (`POST /api/settings/verify-sarvam`) and live WebSocket call execution with `SARVAM_API_KEY` stored exclusively in gitignored `backend/.env`:

| Product | Test Performed | Status | Latency | Notes |
| --- | --- | --- | --- | --- |
| Saaras (`saaras:v4`) | Probe audio (`Namaste`) STT roundtrip + real-time WS & Batch Diarization check | **Healthy / Verified** | `832.7 ms` | Returned `transcript='Namaste.'`; Batch job supports `with_diarization` + timestamps |
| Sarvam 105B (`sarvam-105b-conversations`) | Connectivity probe (`Reply with OK`) + Live streaming conversation turn | **Healthy / Verified** | `836.6 ms` probe / `1519.6 ms` 1st token | Grounded reply streamed with isolated FTS5 memory retrieval (`9.67 ms`) |
| Content Studio — IVC | Authenticated library probe (`client.voice_cloning.list_voices(limit=5)`) | **Healthy / Reachable** | `611.1 ms` | Minimal-credit read probe; full create/clone flow gated behind consent & API quota |
| Bulbul (`bulbul:v4-flash`) | REST probe (`31796B` WAV) + Live WS streaming (`linear16`) | **Healthy / Verified** | `521.3 ms` REST / `2320.5 ms` WS 1st chunk | Produced `22s` playable turn WAV archived into conversation replay |
