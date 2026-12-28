# Smritiya AI

**Every Voice Holds a Memory.** — A local-first family memory archive and multilingual voice companion built with **Sarvam AI**.

> **Honest AI Disclosure:** AI voice companions in Smritiya AI generate simulated responses grounded strictly in saved family memories and authorized voice samples. They are AI recreations, not the real person.

---

## Core Capabilities

- **Family Profiles & Authorized Voice Library (`/companions`, `/companions/new`, `/companions/:id`):** Multi-person isolated profiles with portrait photos, consent verification, and Sarvam Instant Voice Cloning (`POST /voices/create`) or explicitly labeled Bulbul narrator fallback.
- **Real-Time Voice Companion (`/call`, `/call/:companionId`):** Bi-directional WebSocket audio & text sessions combining Sarvam Saaras Realtime STT, isolated SQLite FTS5 memory retrieval, streaming Sarvam 105B Conversations (`sarvam-105b-conversations`), and authorized cloned-voice streaming (`wss://api.sarvam.ai/voices/clone/ws` with `POST /voices/clone` fallback).
- **Memory Vault, Recorder & Multilingual Bridge (`/vault`, `/record`, `/memories/:id`, `/voice-bridge/:id`):** Audio story preservation, Saaras transcription, Sarvam 105B story intelligence, Mayura translation, photo asset cataloging, and voice reflection journals.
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
DATABASE_URL=sqlite:///./backend/data/smritiya.db
STORAGE_DIR=./backend/storage
MAX_UPLOAD_MB=50
BACKEND_HOST=127.0.0.1
BACKEND_PORT=8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Sarvam products used (all executed server-side via `SARVAM_API_KEY`):
- **Saaras (`saaras:v4`):** Batch & real-time WebSocket speech-to-text.
- **Sarvam 105B (`sarvam-105b-conversations`):** Memory-grounded conversation and story intelligence.
- **Content Studio Instant Voice Cloning (`voices/create`, `voices/clone`, `voices/clone/ws`):** Consented reference voice creation & synthesis.
- **Bulbul (`bulbul:v3`, `bulbul:v4-flash`) & Mayura (`mayura:v1`):** Multilingual speech synthesis and translation.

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
