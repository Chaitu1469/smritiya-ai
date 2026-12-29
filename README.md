# Smritiya AI

**Every Voice Holds a Memory.** — A private, India-first family memory space and multilingual AI voice companion powered by **Sarvam AI**.

> **Honest AI Disclosure:** AI voice companions in Smritiya AI generate simulated responses grounded strictly in saved family memories and authorized voice samples. They are AI recreations, never the real person returning or claiming consciousness.

**Production URL:** https://smritiya-ai.vercel.app/  
**GitHub Repository:** https://github.com/Chaitu1469/smritiya-ai

---

## Problem & Solution

Families lose irreplaceable stories, expressions, and everyday warmth as generations live further apart or elders pass on. Existing chatbots feel cold and generic, while rigid voice-cloning apps reject short clips or lock users out if they don't have a clean 15-second recording.

**Smritiya AI** combines a calm, accessible family memory archive with **optional** voice cloning and automatic **standard Sarvam Bulbul voice fallback**:
- Anyone can create a family member profile in seconds — **no voice sample required**.
- Short (`1–3s`), silent, or unsupported recordings are handled safely (preserving real short recordings without padding silence) and automatically use a verified, user-selected standard voice (`Feminine-sounding`, `Masculine-sounding`, or `Let me choose`).
- When an authorized sample meets Sarvam's vocal-duration requirement (`>= 4s` detected speech), Smritiya registers a real Sarvam Instant Voice Clone and keeps the standard voice as a backup.
- Works for living relatives across distance and memorial keepsakes, clearly labeled as AI-generated simulations.

---

## Key Features

- **Home & Navigation (`/`)**: Original editorial multi-generational family illustration, deep-forest connection band, family arch cards, saved memories, and 4-item navigation (`Home`, `Family`, `Memories`, `Settings`) with floating mobile bottom bar.
- **5-Step Family Member Creation (`/companions/new`)**:
  1. Name, relationship, optional photograph (initials fallback if skipped).
  2. Optional voice sample (live microphone capture with real waveform, upload, playback preview, Retake, Continue without voice).
  3. Explicit voice preference (`Feminine-sounding voice`, `Masculine-sounding voice`, `Let me choose`) + language selection (23 languages).
  4. Standard voice preview (SDK-verified Sarvam Bulbul speakers, real synthesized WAV playback).
  5. Non-blocking save (profile always persists even if cloning fails or sample is too short).
- **Family Directory & Profile (`/companions`, `/companions/:id`)**: Edit/archive/delete profiles, attach written memories and photos, replace voice sample, retry cloning, switch voice preference/language, preview standard voice, or remove saved voice samples.
- **Conversation Sanctuary (`/call`, `/call/:companionId`)**:
  - 13-state connection machine (`IDLE`, `LOADING_COMPANION`, `CREATING_ROOM`, `CONNECTING`, `CONNECTED`, `LISTENING`, `PROCESSING`, `SPEAKING`, `RECONNECTING`, `DISCONNECTED`, `ENDING`, `ENDED`, `ERROR`).
  - Dual transport: **HTTP conversation rooms with inline WAV audio** on Vercel Serverless (`POST /api/conversations`, `/turns/audio`, `/turns/text`, `/end`) and **WebSocket streaming** (`wss://.../api/ws/conversations/{id}`) on persistent WS-capable hosts.
  - Real microphone capture, audio-reactive visualizer halo (no fake waveforms), mute/unmute, pause/interrupt reply, speaker toggle, real speaker test, bounded exponential backoff reconnection, and saved conversation history.
- **Memory Vault, Recorder & Documents (`/vault`, `/record`, `/documents`, `/memories/:id`, `/voice-bridge/:id`)**: Audio story recording, Saaras v4 transcription, optional Dictate polished preview, Sarvam 105B story intelligence, Sarvam Vision document OCR with human review before saving, Sarvam Translate & Mayura translation, photo cataloging, and voice reflection journals.
- **Settings, Privacy & Timeline (`/settings`, `/privacy`, `/timeline`, `/family`, `/conversations`, `/legacy`)**: Consumer-friendly preferences (language, voice playback speed, microphone permission, larger text & simplified view accessibility toggles), consent audit log, data export, chronological milestones, relationship graph, and saved milestone messages.

---

## Architecture Overview

```mermaid
flowchart LR
  U["Browser (React + TypeScript + Vite)"] -->|HTTPS /api/*| V["Vercel Services (FastAPI Backend)"]
  U -.->|"WS when supported (local/container)"| V
  V --> DB["PostgreSQL (Neon/Supabase) in prod · SQLite local"]
  V --> ST["Vercel Blob / Supabase Storage (private) · Local disk"]
  V --> S1["Sarvam Saaras v4 (STT)"]
  V --> S2["Sarvam 105B Conversations & 105B"]
  V --> S3["Sarvam Bulbul v4-flash / v3 (Standard TTS)"]
  V --> S4["Sarvam Content Studio IVC (Optional Cloned Voice)"]
  V --> S5["Sarvam Translate / Mayura / Vision / Dictate"]
```

### Technology Stack
- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS, Lucide icons, Web Audio API (`AudioContext` + `AudioWorklet` capture)
- **Backend:** Python 3.11+, FastAPI, Uvicorn, `sarvamai` SDK, `httpx`, `psycopg[binary]` (PostgreSQL adapter with `sqlite3` preserved for local dev/tests)
- **Storage:** PostgreSQL (`DATABASE_URL` / `DATABASE_URL_POOLED`) for shared serverless persistence across instances; Vercel Blob (`BLOB_READ_WRITE_TOKEN`) or Supabase Storage for private photos & voice samples; local SQLite + disk for offline development
- **Sarvam AI Products Used:**
  - `saaras:v4` (speech-to-text, REST/batch/realtime WS)
  - `sarvam-105b-conversations` & `sarvam-105b` (memory-grounded dialogue & story analysis)
  - `bulbul:v4-flash` & `bulbul:v3` (SDK-verified standard voices & speaker check)
  - Content Studio Instant Voice Cloning (`POST /voices/create`, `POST /voices/clone`, `wss://api.sarvam.ai/voices/clone/ws`)
  - `sarvam-translate:v1` (23 languages), `mayura:v1` (11 languages + transliteration), `sarvam-vision-v1` (OCR with review), `dictate-v1-2026-11-05`

---

## Voice Cloning & Automatic Standard Fallback

| Input Condition | Cloning API Called? | Saved Sample | Selected Voice Mode |
| --- | --- | --- | --- |
| No audio / empty file | No | None | `STANDARD` (user preference) |
| Silent audio (no speech detected) | No | Not saved | `STANDARD` (user preference) |
| Short speech (`< 4.0s` detected speech, e.g., `6s` file with `2s` speech) | No (20 ms frame VAD catches it) | Preserved | `STANDARD` (user preference) |
| Corrupted / unsupported file | No | Not saved | `STANDARD` (profile preserved) |
| Valid authorized sample (`>= 4.0s` speech) | Yes (`POST /voices/create`) | Preserved | `CLONED` (with `STANDARD` backup) |
| Sarvam cloning error (e.g., `422 vocal_duration`, `429`, `401`) | Attempted once | Preserved | `STANDARD` (error category saved, retry allowed) |

No silence is ever added to bypass validation. Voice preference is never inferred from a person's name, relationship, photo, or age.

### Supported Languages & Real Limitations
- **23 languages registered** (22 Scheduled Indian languages + English; RTL layout for Urdu, Kashmiri, and Sindhi).
- **11 native speech languages** (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN`, `ml-IN`, `od-IN`): native Sarvam 105B, Bulbul TTS, Mayura, and voice cloning.
- **12 languages total for voice cloning** (adds `as-IN`).
- **Remaining 11 languages**: Saaras STT, Sarvam Translate, and Sarvam Vision supported; conversation replies are translation-assisted text-only until native Bulbul/cloning support launches.

---

## Privacy & Consent

- Neutral, dynamic consent confirmation required before saving a personal voice sample: *"I confirm that I have the necessary permission or authorization to create this private AI voice profile. I understand that generated speech is AI-generated and is not the person's original recording."*
- API keys and storage credentials live strictly on the backend (never exposed via `VITE_` variables or client logs).
- Private recordings can be removed and revoked anytime from the companion profile or `/privacy`.

---

## Local Setup (Windows PowerShell)

### Prerequisites
- Python 3.11+
- Node.js 18+ and npm
- A Sarvam AI API key from [indus.sarvam.ai](https://indus.sarvam.ai)

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

### 2. Frontend Setup
```powershell
cd frontend
npm install
cd ..
```

### 3. Environment Variables (`backend/.env`)
Copy `.env.example` to `backend/.env` and replace placeholders (never commit `.env`):

```env
# Required for live AI & voice features (backend only — never use VITE_ prefix)
SARVAM_API_KEY=your_sarvam_api_key_here
SARVAM_BASE_URL=https://api.sarvam.ai
CONTENT_STUDIO_ENABLED=true
VOICE_CLONING_ENABLED=true
REALTIME_VOICE_ENABLED=true

# Local dev defaults (SQLite + local disk)
DATABASE_URL=sqlite:///./data/smritiya.db
STORAGE_DIR=./storage
MAX_UPLOAD_MB=25
BACKEND_HOST=127.0.0.1
BACKEND_PORT=8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# Required for persistent Vercel production (do not use /tmp SQLite in prod)
# DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
# STORAGE_PROVIDER=vercel_blob
# BLOB_READ_WRITE_TOKEN=your_private_vercel_blob_token_here
# (or Supabase Storage alternative:)
# STORAGE_PROVIDER=supabase
# SUPABASE_URL=https://your-project.supabase.co
# SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
# SUPABASE_STORAGE_BUCKET=smritiya-media
```

### 4. Run Locally
```powershell
# Combined launcher (Backend http://127.0.0.1:8000 + Frontend http://localhost:5173)
npm run dev

# Or separately:
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
cd frontend; npm run dev
```

### 5. Database Setup & Migrations
- **SQLite (local):** Created and migrated automatically on backend startup (`init_db()`).
- **PostgreSQL (production):** Supply `DATABASE_URL` (pooled URL recommended on Vercel). On first cold start, `init_db()` automatically creates all 20 tables, runs idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` upgrades, creates indexes, and seeds default settings without touching existing data.

### 6. Tests & Production Build
```powershell
# Backend offline test suite (no Sarvam credits used)
backend\.venv\Scripts\python.exe -m pytest tests -v --ignore=tests/test_sarvam_live.py

# Frontend TypeScript check, Vitest unit tests, and Vite build
cd frontend; npx tsc --noEmit; npm run test; npm run build
```

---

## Vercel Deployment Notes

Root `vercel.json` routes `/api/*` to FastAPI (`backend/main.py`) and `/*` to Vite (`frontend/`), including SPA fallback rewrites.

1. Add **`SARVAM_API_KEY`** on the Vercel `backend` service (Production & Preview).
2. Connect **Neon Postgres** (or Supabase Postgres) so **`DATABASE_URL`** / **`DATABASE_URL_POOLED`** is set on the `backend` service. Without `DATABASE_URL`, production returns HTTP `503` on writes rather than silently saving to isolated ephemeral `/tmp` SQLite instances.
3. Connect **Vercel Blob** (private store, `BLOB_READ_WRITE_TOKEN`) or **Supabase Storage** for durable photos and voice samples.
4. Vercel Serverless does not accept persistent inbound WebSockets, so `/api/health` automatically reports `"transport_mode": "http_turns"` and conversations use HTTP rooms with inline `audio_b64` WAV audio.

---

## Submission Demo Video

Local hackathon demo video location (excluded from Git via `.gitignore`):
- `submission/demo/smritiya-ai-final-demo.mp4`

Verify it is ignored by Git:
```powershell
git check-ignore -v submission/demo/smritiya-ai-final-demo.mp4
```

---

## Known Limitations & Troubleshooting

- **Vercel `/api/health` shows `database_mode: "unconfigured_ephemeral"`:** Connect Neon Postgres or Supabase Postgres to the Vercel `backend` service and redeploy.
- **No sound in browser:** Device volume or browser autoplay protection may pause audio. Click inside the page and tap **Enable audio** or **Test audio**.
- **Short voice sample:** Sarvam requires at least `4s` of actual detected speech (leading/trailing silence does not count). Smritiya automatically selects your chosen standard voice and keeps your recording saved.
- **Regional fonts:** Languages such as Santali (Ol Chiki) require system font support on the viewer's device.

## License

[MIT](LICENSE)
