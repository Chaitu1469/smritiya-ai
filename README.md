# Smritiya AI

**Every Voice Holds a Memory.**  
*Your Family. Their Voices. Their Memories.*

**Smritiya AI** is a responsible, local-first multi-person family memory archive and real-time voice companion platform built around **Sarvam AI** (`Saaras v4`, `Sarvam 105B Conversations`, `Instant Voice Cloning`, and `Bulbul`).

> **Honest AI Ethics:** An AI companion inside Smritiya AI is strictly an AI-generated representation grounded in preserved family stories—never claiming a deceased person is alive, conscious, or actually communicating.

---

## 1. Core Modules Built

1. **Family Voice Library (`/` & `/companions`):** Manage independent family profiles with real uploaded photographs, lifecycle status filters (`Active`, `Consent Saved`, `Failed`, `Bulbul Preset`), voice test playback, storage breakdown, pending review widgets, and clean empty states without fabricated profiles.
2. **Guided 6-Step Companion Creator (`/companions/new`):** Step-by-step workflow for Person Details (including memorial safeguard for loved ones who have passed), Voice Sample upload & duration/RMS/SHA-256 validation, Sarvam Voice Creation (`POST /voices/create`) + Cloned Test Phrase (`POST /voices/clone`), Initial Memories, Documented Consent & Rights, and Profile Creation.
3. **Live Call Hub & Acoustic Calling Studio (`/call`, `/call/:companionId`):** AudioWorklet `16 kHz linear16` PCM capture (with ScriptProcessor fallback) + energy VAD silence detection & auto barge-in -> `Saaras Realtime WS` -> hybrid **SQLite FTS5** memory retrieval -> `sarvam-105b-conversations` streaming -> `wss://api.sarvam.ai/voices/clone/ws` gapless `22.05 kHz` audio playback with configurable response length, measured turn latencies (`—` when no live calls executed), reconnect recovery, and persistent AI disclosure.
4. **Individual Memory Intelligence (`/companions/:id`):** Strictly separated per-companion memory store (`WHERE companion_id = ?`) backed by FTS5 full-text indexes and provenance-weighted evidence checks.
5. **Family Memory Vault, Photo EXIF & Emotional Voice Journal (`/vault`, `/record`, `/memories/:id`, `/voice-bridge/:id`):** Record `16 kHz WAV` stories, extract truths vs. AI interpretations with `sarvam-105b`, bridge stories across 12 languages, upload photographs with genuine PNG/JPEG dimension & EXIF extraction, and save/transcribe personal reflection journals.
6. **Family Memory Timeline (`/timeline`) & Connections Graph (`/family`):** Chronological milestone archive (`birthday`, `marriage`, `career`, `festival`, etc.) with inline edits, contributor review queue (`Approve into Archive` / `Decline`), and interactive SVG Family Memory Graph.
7. **Conversation History & Approval Gate (`/conversations`):** Review transcripts and retained audio turns per companion, export transcripts, delete logs, and require explicit human **Approve as Permanent Memory** consent before promoting conversation snippets into the archive.
8. **Digital Legacy (`/legacy`):** Consent-locked future milestone letters and voice blessings with delivery conditions and revocation controls.
9. **Privacy, Audit Log & Service Health Settings (`/privacy`, `/settings`):** Local directory & SHA-256 isolation, full JSON archive export (`/api/privacy/export`), immutable consent/deletion audit trail, retention settings, masked backend key status, and live connectivity verification probes (never marking unprobed services Healthy).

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

## 3. Screenshots

![Smritiya AI Living Family Archive](docs/screenshots/home.png)

*(See `docs/screenshots/` and [Browser Test Report](docs/BROWSER_TEST_REPORT.md) for verified desktop and mobile screen captures.)*

---

## 4. Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6 (with WebSocket `/api` proxy), Tailwind CSS 3 (`The Living Family Archive` design system), React Router 7, Lucide Icons, Web Audio PCM Resampler & Gapless Player.
- **Backend:** Python 3.14, FastAPI, Uvicorn (`ws`), Official `sarvamai` SDK (`0.1.52`), Pydantic, SQLite.
- **Tests:** Pytest + `TestClient` / WebSocket tests (backend), Vitest + React Testing Library (frontend), Playwright live browser verification.

---

## 5. Local Setup, Deployment & Running

### 1. Environment Variables
```bash
cp .env.example .env
```
Add your Indus Sarvam key inside `.env` (keep server-side only; never commit `.env`):
```env
SARVAM_API_KEY=your_key_here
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

### 3. Production Build & Deployment Notes
1. Build the static frontend bundle:
   ```bash
   cd frontend && npm run build
   ```
2. Run FastAPI cleanly behind a TLS reverse proxy (Nginx/Caddy) supporting WebSocket upgrade (`Upgrade: websocket`, `Connection: Upgrade`) on `/api/ws/*`, configure `CORS_ORIGINS` to your HTTPS origin, and mount persistent disk storage for SQLite (`DATABASE_URL`) and media directories (`STORAGE_DIR`).

### 4. Automated Test Commands
```bash
# Backend integration & WebSocket contract tests
backend/.venv/Scripts/python.exe -m pytest tests -v

# Frontend tests & production build
cd frontend && npm run test && npm run build

# Live Sarvam verification (once SARVAM_API_KEY is configured in .env)
backend/.venv/Scripts/python.exe scripts/verify_sarvam_apis.py
backend/.venv/Scripts/python.exe -m pytest tests/test_sarvam_live.py -v -s
```

---

## License

[MIT](LICENSE)
