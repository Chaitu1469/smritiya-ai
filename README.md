# Smritiya AI

**Every Voice Holds a Memory.**  
*Voice Memory Intelligence · Powered by Sarvam AI*

**Smritiya AI** is a local-first, privacy-hardened family memory intelligence and real-time AI voice companion platform powered by **Sarvam AI** (`Saaras v4`, `Sarvam 105B Conversations`, `Instant Voice Cloning`, and `Bulbul`).

> **Honest AI Ethics:** An AI voice companion inside Smritiya AI is strictly an AI-generated simulation grounded in verified family memories—never claiming a deceased loved one is alive, conscious, or physically communicating.

---

## 1. Core Modules Built

1. **Home Workspace (`/`):** Real-time telemetry overview (live companion count, saved memories, call sessions, local vault storage bytes), Voice Memory Intelligence quick actions, and clean empty states without fabricated profiles or stock photography.
2. **Multi-Person Voice Library (`/companions`):** Manage independent family voice companions with abstract acoustic wave signatures (`VoiceAvatar`) or authentic user photos, filter by cloning lifecycle (`Active`, `Consent Verified`, `Failed`, `Bulbul Preset`) or `Show Archived`, inline profile editing, archive/restore toggle, duplicate-profile conflict guard (`HTTP 409`), and deletion.
3. **Guided 8-Step Companion Builder (`/companions/new`):** `1. Person details` -> `2. Voice sample` -> `3. Audio validation` (Web Audio header, RMS, clipping & duration analysis) -> `4. Consent check` -> `5. Sarvam cloning` (`POST /voices/create`) -> `6. Voice preview` -> `7. Memory setup` -> `8. Save companion`.
4. **Live Voice Calling Studio (`/call`, `/call/:companionId`):** Full-screen obsidian audio workspace with central HTML5 Canvas waveform visualizer that rests calm when idle and reacts strictly to genuine microphone RMS and streamed PCM playback RMS (`AudioWorklet 16 kHz PCM` + `ScriptProcessor` fallback, VAD silence detection, auto barge-in, Saaras STT, isolated FTS5 memory retrieval, Sarvam 105B streaming, and `wss://api.sarvam.ai/voices/clone/ws` or Bulbul WS playback).
5. **Memory Vault, Recorder & Multilingual Voice Bridge (`/vault`, `/record`, `/memories/:id`, `/voice-bridge/:id`):** Browser WAV recording + upload progress tracking, `<30s` Saaras REST and `>30s` Saaras Batch with optional speaker diarization, Sarvam 105B story extraction (separating *Explicit Facts* vs. *AI Interpretations* vs. *Unknown Details*), user photo EXIF extraction, and voice journals.
6. **Family Timeline & Memory Graph (`/timeline`, `/family`):** Chronological milestone archive, interactive SVG entity graph across real database nodes/edges, and contributor review workflow.
7. **Conversations, Legacy & Governance (`/conversations`, `/legacy`, `/privacy`, `/settings`):** Audio replay with promotion consent gates, conditional milestone voice messages, immutable consent/revocation audit trail, backend key custody (`••••Wd0w` masked display), storage accounting, and live Sarvam connectivity diagnostics.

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

| Home Workspace | 8-Step Companion Builder | API Health & Service Registry |
| --- | --- | --- |
| ![Smritiya AI Home Workspace](docs/screenshots/home.png) | ![Smritiya AI Companion Builder](docs/screenshots/companion-wizard.png) | ![Smritiya AI Service Health](docs/screenshots/settings-health.png) |

*(See `docs/screenshots/` and [Browser Test Report](docs/BROWSER_TEST_REPORT.md) for verified screen captures.)*

---

## 4. Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6 (with WebSocket `/api` proxy), Tailwind CSS 3 (`Voice Memory Intelligence` obsidian dark system: `#080B12` / `#121A29` / `#8B7CFF` / `#46D9C6`), React Router 7, Lucide Icons, Web Audio PCM Resampler, Canvas RMS Visualizer.
- **Backend:** Python 3.14, FastAPI, Uvicorn (`ws`), Official `sarvamai` SDK (`0.1.52`), Pydantic, SQLite + FTS5.
- **Tests:** Pytest (`13 passed`), Vitest + React Testing Library (`5 passed`), TypeScript + Vite build, and live browser QA verification.

---

## 5. Local Setup, Deployment & Verification

### 1. Environment Variables (Server-Side Only)
Copy `.env.example` into `backend/.env` and add your rotated `SARVAM_API_KEY` inside **`backend/.env`** (both `.env` and `backend/.env` are strictly gitignored; never commit real keys):
```env
SARVAM_API_KEY=your_rotated_key_here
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
