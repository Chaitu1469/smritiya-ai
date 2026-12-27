# Smritiya AI

**Every Voice Holds a Memory.**  
*A Living Family Archive · Powered by Sarvam AI*

**Smritiya AI** is a local-first, privacy-hardened family memory archive and voice companion platform powered by **Sarvam AI** (`Saaras v4`, `Sarvam 105B Conversations`, `Instant Voice Cloning`, and `Bulbul`).

> **Honest AI Ethics:** An AI voice companion inside Smritiya AI is strictly an AI-generated simulation grounded in verified family memories—never claiming a deceased loved one is alive, conscious, or physically communicating.

---

## 1. Core Modules Built

1. **Home Archive (`/`):** Editorial family opening (`"Some memories deserve to stay close."`), direct paths to start a conversation or explore memories, your people profiles (`PersonIdentity`), recently preserved stories, recent conversations, and family timeline highlights—with an inviting empty state (`"Your family's stories begin with a voice."`) when empty.
2. **People Directory (`/companions`):** Manage independent family biographies with real uploaded photographs or typographic initials (`PersonIdentity`), filter by voice status or archived profiles, edit metadata inline, test saved voices, restore/archive, and delete via accessible confirmation dialogs.
3. **Guided 8-Step Companion Builder (`/companions/new`):** `1. Person details` -> `2. Voice sample` -> `3. Audio validation` (Web Audio header, RMS, clipping & duration analysis) -> `4. Consent check` -> `5. Sarvam cloning` (`POST /voices/create`) -> `6. Voice preview` -> `7. Memory setup` -> `8. Save companion`.
4. **Listening Room (`/call`, `/call/:companionId`):** Quiet mineral-and-paper listening room with a horizontal Canvas `AudioLevelVisualizer` that rests flat when idle and reacts strictly to genuine microphone RMS and streamed PCM playback RMS (`AudioWorklet 16 kHz PCM` + `ScriptProcessor` fallback, VAD silence detection, auto barge-in, Saaras STT, isolated FTS5 memory retrieval, Sarvam 105B streaming, and `wss://api.sarvam.ai/voices/clone/ws` or Bulbul WS playback).
5. **Memories, Recorder & Multilingual Voice Bridge (`/vault`, `/record`, `/memories/:id`, `/voice-bridge/:id`):** Search-synced archive (including `?q=` header search), Chronology vs Index views, browser WAV recording with upload progress, `<30s` Saaras REST and `>30s` Saaras Batch with optional diarization, Sarvam 105B story extraction, authentic user photographs with EXIF metadata, and voice journals.
6. **Family Timeline & Connections (`/timeline`, `/family`):** Chronological milestone ledger, paper botanical SVG relationship map across real database entities, and relative contribution review workflow.
7. **Conversations, Saved Messages & Governance (`/conversations`, `/legacy`, `/privacy`, `/settings`):** Conversation replay with explicit biography promotion gates, conditional milestone voice keepsakes, consent/revocation custody ledger, backend key isolation (`••••Wd0w` masked display), storage accounting, and Sarvam connectivity diagnostics.

---

## 2. Architecture & Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Sarvam API Integrations](docs/API_INTEGRATIONS.md)
- [API Verification Record](docs/API_VERIFICATION.md)
- [Capabilities Matrix](docs/CAPABILITIES.md)
- [Privacy, Consent & Ethical Stewardship](docs/PRIVACY_AND_CONSENT.md)
- [Testing Report](docs/TESTING.md)
- [Browser Test Report](docs/BROWSER_TEST_REPORT.md)
- [Known Issues & Limitations](docs/KNOWN_ISSUES.md)

---

## 3. Verified Live Screenshots

| Home Archive | 8-Step Companion Builder | Settings & Service Health |
| --- | --- | --- |
| ![Smritiya AI Home Archive](docs/screenshots/home.png) | ![Smritiya AI Companion Builder](docs/screenshots/companion-wizard.png) | ![Smritiya AI Service Health](docs/screenshots/settings-health.png) |

*(See `docs/screenshots/` and [Browser Test Report](docs/BROWSER_TEST_REPORT.md) for verified screen captures.)*

---

## 4. Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6 (with WebSocket `/api` proxy), Tailwind CSS 3 (`A Living Family Archive` mineral & paper palette: `#F3F0E9` / `#FAF9F5` / `#EAE6DC` / `#35483A` / `#414B3B` / `#A66D53`, `DM Serif Display` + `Manrope`), React Router 7, Lucide Icons, Web Audio PCM Resampler, Canvas RMS Visualizer.
- **Backend:** Python 3.14, FastAPI, Uvicorn (`ws`), Official `sarvamai` SDK (`0.1.52`), Pydantic, SQLite + FTS5.
- **Tests:** Pytest (`13 passed`), Vitest + React Testing Library (`6 passed`), TypeScript + Vite build, and live browser QA verification across desktop (`1440×900`) and mobile (`390×844`).

---

## 5. Local Setup, Deployment & Verification

### 1. Environment Variables (Server-Side Only)
Copy `.env.example` into `backend/.env` and add your `SARVAM_API_KEY` inside **`backend/.env`** (both `.env` and `backend/.env` are strictly gitignored; never commit real keys):
```env
SARVAM_API_KEY=your_api_key_here
SARVAM_BASE_URL=https://api.sarvam.ai
```

### 2. Install & Run
```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt   # Windows
# .venv/bin/python -m pip install -r requirements.txt       # macOS/Linux
cd ..

# Frontend
cd frontend && npm install && cd ..

# Start both backend (127.0.0.1:8000) & frontend (localhost:5173)
npm run dev
```

### 3. Production Build & Automated Verification
```bash
# Backend integration & WebSocket contract tests (offline CI-safe)
backend/.venv/Scripts/python.exe -m pytest tests -v --ignore=tests/test_sarvam_live.py

# Frontend tests & production TypeScript build
cd frontend && npm run test && npm run build

# Live Sarvam connectivity checks (consumes minimal API credits)
backend/.venv/Scripts/python.exe scripts/verify_sarvam_apis.py
backend/.venv/Scripts/python.exe -m pytest tests/test_sarvam_live.py -v -s
```

---

## License

[MIT](LICENSE)
