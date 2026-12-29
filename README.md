# Smritiya AI

**Every Voice Holds a Memory.** — A local-first family memory archive and multilingual voice companion built with **Sarvam AI**.

> **Honest AI Disclosure:** AI voice companions in Smritiya AI generate simulated responses grounded strictly in saved family memories and authorized voice samples. They are AI recreations, not the real person.

---

## Core Capabilities

- **Family Profiles & Authorized Voice Library (`/companions`, `/companions/new`, `/companions/:id`):** Multi-person isolated profiles with portrait photos, consent verification, and Sarvam Instant Voice Cloning (`POST /voices/create`) or explicitly labeled Bulbul narrator fallback.
- **Real-Time Voice Companion (`/call`, `/call/:companionId`):** Bi-directional WebSocket audio & text sessions combining Sarvam Saaras Realtime STT, isolated SQLite FTS5 memory retrieval, streaming Sarvam 105B Conversations (`sarvam-105b-conversations`), and authorized cloned-voice streaming (`wss://api.sarvam.ai/voices/clone/ws` with `POST /voices/clone` fallback).
- **Memory Vault, Recorder, Documents & Multilingual Bridge (`/vault`, `/record`, `/documents`, `/memories/:id`, `/voice-bridge/:id`):** Audio story preservation, Saaras v4 transcription, optional Dictate (`dictate-v1-2026-11-05`) polished preview, Sarvam 105B story intelligence, Sarvam Vision (`sarvam-vision-v1`) scanned document OCR with human review before saving, Sarvam Translate (`sarvam-translate:v1`, 23 languages) & Mayura (`mayura:v1`, 11 languages), photo asset cataloging, and voice reflection journals.
- **23-Language & Model Registry (`/settings`):** Centralized language registry covering all 22 Scheduled Indian languages + English (`rtl` layout for Urdu, Kashmiri, and Sindhi) with per-model capability truth flags (`11` native 105B/Bulbul/Mayura/transliteration, `12` Instant Voice Cloning incl. Assamese, `23` Saaras v4/Dictate/Sarvam Translate/Sarvam Vision), live `GET /v2/models` discovery, and genuine browser audio checks.
- **Family Timeline, Connections & Governance (`/timeline`, `/family`, `/conversations`, `/legacy`, `/privacy`, `/settings`):** Chronological milestones, relationship graph, family contribution review, conversation replay & memory promotion, milestone messages, consent revocation ledger, storage accounting, and live Sarvam service diagnostics.

---

## Installation

### Prerequisites
- **Python 3.11+** (tested on Python 3.14)
- **Node.js 18+** and **npm**
- **Sarvam AI Indus API Key** ([indus.sarvam.ai](https://indus.sarvam.ai))

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\python.exe -m pip install -r requirements.txt
# macOS / Linux:
# .venv/bin/python -m pip install -r requirements.txt
cd ..
```

### 2. Frontend Setup
```bash
cd frontend
npm install
cd ..
```

---

## Environment Configuration & Sarvam API Setup

Copy `.env.example` into `backend/.env` and set your Sarvam credentials on the backend server (`.env` and `backend/.env` are ignored by Git and never exposed to the browser):

```env
SARVAM_API_KEY=your_sarvam_api_key_here
SARVAM_BASE_URL=https://api.sarvam.ai
CONTENT_STUDIO_ENABLED=true
VOICE_CLONING_ENABLED=true
DUBBING_ENABLED=true
DATABASE_URL=sqlite:///./data/smritiya.db
STORAGE_DIR=./storage
MAX_UPLOAD_MB=25
BACKEND_HOST=127.0.0.1
BACKEND_PORT=8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Sarvam products used (all executed server-side via `SARVAM_API_KEY`; rotate any key ever pasted into chat/logs via Indus):
- **Saaras (`saaras:v4`):** Batch & real-time WebSocket speech-to-text across 23 languages.
- **Dictate (`dictate-v1-2026-11-05`):** Optional polished dictation preview on `/record` across 23 languages.
- **Sarvam 105B (`sarvam-105b-conversations` 32K, `sarvam-105b` 128K):** Memory-grounded conversation (native 11 languages; translation-assisted via `sarvam-translate:v1` for the other 12), story intelligence, and call prompts.
- **Content Studio Instant Voice Cloning (`voices/create`, `voices/clone`, `voices/clone/ws`):** Consented reference voice creation & synthesis (12 Indian languages incl. Assamese). Never silently replaced by Bulbul presets.
- **Bulbul (`bulbul:v4-flash`, `bulbul:v3`):** Explicitly labeled narrator voice option and Settings browser speaker check (11 languages).
- **Sarvam Translate (`sarvam-translate:v1`, 23 languages) & Mayura (`mayura:v1`, 11 languages):** Extended formal translation (with English pivot for Indic-to-Indic), colloquial translation, and transliteration.
- **Sarvam Vision (`sarvam-vision-v1`):** Scanned family document OCR on `/documents` requiring human review before saving into memory.
- **EmbeddingGemma 2 (`embeddinggemma-2`) & Sarvam Prism (`sarvam-prism`):** Companion-isolated semantic retrieval (`/v2/embeddings`) and System-1 structured decision routing (`/v2/systemone`).
- **Live Discovery (`GET /v2/models`):** Account-level model availability surfaced in `/settings`.

---

## Vercel Multi-Service Deployment

Root [vercel.json](vercel.json) defines a **Vercel Services** monorepo setup routing `/api/*` to FastAPI (`backend/main.py` -> `app.main:app`) and `/*` to Vite (`frontend/`).

> **Important Serverless Constraints:**
> - **WebSockets & Fluid Compute:** Vercel supports native Python FastAPI WebSockets under Fluid Compute, subject to function execution duration caps (300s Hobby / 800s+ Pro). Client reconnection logic is built in, but long continuous voice sessions run more reliably on a persistent container host (e.g., Render, Railway, or Fly.io) while keeping Vercel for `frontend/`.
> - **SQLite & Upload Persistence:** Vercel's local filesystem is read-only except for ephemeral `/tmp` (500 MB). When `VERCEL` is set, `backend/app/config.py` defaults to `/tmp/smritiya/` so cold starts succeed, **but uploaded audio/photos/SQLite data will NOT persist across cold starts or instances**. For durable production storage, migrate DB/uploads to persistent cloud storage (e.g., Turso/libSQL or Postgres + S3/R2) or deploy `backend/` on a persistent host with an attached disk volume.

---

## Running the Application

### Combined Development Launcher
From the repository root (`Backend: http://127.0.0.1:8000`, `Frontend: http://localhost:5173`):
```bash
npm run dev
```

### Backend Only
```bash
backend/.venv/Scripts/python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

### Frontend Only
```bash
cd frontend
npm run dev
```

### Frontend Production Build
```bash
cd frontend
npm run build
```

---

## Testing Instructions

### Offline Integration & Unit Tests (No Sarvam Credits Used)
```bash
# Backend API, SQLite FTS5, WAL, and WebSocket contract tests
backend/.venv/Scripts/python.exe -m pytest tests -v --ignore=tests/test_sarvam_live.py

# Frontend TypeScript check, Vitest suite, and Vite production build
cd frontend && npm run test && npm run build
```

### Live Sarvam API Verification (Uses Minimal Sarvam Credits)
```bash
backend/.venv/Scripts/python.exe scripts/verify_sarvam_apis.py
backend/.venv/Scripts/python.exe -m pytest tests/test_sarvam_live.py -v -s
```

---

## License

[MIT](LICENSE)
