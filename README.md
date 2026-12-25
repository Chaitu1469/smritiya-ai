# Smritiya AI

**Every Voice Holds a Memory.**  
*Preserve their stories. Understand their voices. Stay closer.*

Built for the **Sarvam AI Year-End Hackathon (December 25–30, 2026)** on **Resolution 06 — Call Family More**.

---

## 1. Overview & Problem Statement

Millions of irreplaceable family stories are spoken every day in Telugu, Hindi, Tamil, Marathi, Bengali, Kannada, and other Indian languages—yet most are never written down or preserved. Busy schedules, long distances, and generational language differences make family phone calls feel rushed or repetitive.

**Smritiya AI** turns a simple family voice recording into a lasting, searchable family memory—and turns those memories into thoughtful, personalized questions for your next phone call.

### Core User Journey
1. **Record or Upload:** Record a story directly in the browser (16 kHz WAV with live waveform) or upload an existing permitted audio clip.
2. **Transcribe & Edit (`Saaras`):** Transcribe Indian-language or code-mixed speech via Sarvam `saaras:v4`, while keeping the original recording untouched and letting users refine the transcript.
3. **Organize Truthfully (`Sarvam 105B`):** Extract a concise summary, detailed story, chapters, topics, people, places, dates/events, and explicit-vs-AI-inferred separation—without inventing any unstated family facts.
4. **Bridge Languages Safely (`Content Studio IVC` / `Bulbul` Fallback):** Translate stories into 12 supported languages and play AI-labeled speech via consent-gated Content Studio Instant Voice Cloning—or standard Bulbul narration when voice cloning is not consented.
5. **Call Family More (`Your Next Family Call`):** Generate personalized questions grounded in saved memories, favorite key prompts, mark questions discussed, and log call reflections with reminders.

---

## 2. Feature Highlights

- **Home (`/`):** Warm editorial family album aesthetic with direct actions for recording, uploading, exploring the vault, and preparing for your next call—plus live API readiness status.
- **Memory Recorder (`/record`):** Native browser Web Audio WAV capture + file upload validation (format whitelist, empty check, 25 MB limit, required permission checkbox).
- **Story Intelligence (`/memories/:id`):** Editable transcript and summary, original audio waveform player, extracted people/places/dates/topics, and strict separation of *Explicitly in Recording*, *AI Interpretations*, and *Unknown / Unstated*.
- **Multilingual Voice Bridge (`/voice-bridge/:id`):** Separate original vs. AI-generated playback, explicit Voice Cloning consent modal, Content Studio IVC integration, Bulbul standard narrator fallback, and downloadable WAV output.
- **Family Memory Vault (`/vault`):** Search across titles, people, topics, and transcripts; filter by language and topic; export memories as Markdown or JSON; permanently delete audio and records.
- **Your Next Family Call (`/call-companion`):** Filter by family member or memory, generate call prompts from saved stories, toggle favorites/discussed state, save post-call notes, log calls, and set optional call reminders.
- **Privacy & Consent (`/privacy`):** Local audio isolation, server-only API keys, voice-cloning consent ledger, and one-click voice revocation (`DELETE /voices/delete/{voice_id}`).

---

## 3. Architecture

```mermaid
flowchart TB
    User["Family User (Browser)"] -->|Record WAV / Upload Audio| FE["React + TypeScript + Vite UI"]
    FE -->|/api/* REST Proxy| API["FastAPI Backend"]

    subgraph LocalStorage["Local Persistence & Media Isolation"]
        DB[("SQLite Database\nmemories, voice_profiles,\nvoice_bridge_outputs, call_prompts, call_logs")]
        Orig["storage/originals/\nUntouched Family Recordings"]
        Samples["storage/voice_samples/\nConsented Reference Clips"]
        Gen["storage/generated/\nAI-Generated Audio (Labeled)"]
    end

    API --> DB
    API --> Orig
    API --> Samples
    API --> Gen

    subgraph Sarvam["Sarvam AI Platform (Server-Side api-subscription-key)"]
        Saaras["Product 1: Saaras (saaras:v4)\nREST (<30s) & Batch Job (>30s)"]
        LLM["Product 2: Sarvam 105B (sarvam-105b)\nStory Intelligence, Translation & Call Prompts"]
        CS["Product 3: Content Studio IVC (Beta)\ncreate_voice, convert, delete_voice"]
        Bulbul["Fallback TTS: Bulbul (bulbul:v4-flash)\nStandard AI Narrator"]
    end

    API --> Saaras
    API --> LLM
    API --> CS
    API -.->|Consent Declined / Fallback| Bulbul
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed module and schema notes.

---

## 4. Sarvam AI Product Integrations

> **Verification Transparency:** All three primary Sarvam integrations and the Bulbul fallback are implemented against the verified `https://docs.sarvam.ai` specification and installed `sarvamai==0.1.52` SDK. Per project workflow, `SARVAM_API_KEY` will be placed into `.env` after application development to execute live endpoint tests (`scripts/verify_sarvam_apis.py` and `tests/test_sarvam_live.py`). No API responses are simulated or mocked as real.

1. **Saaras (`saaras:v4`) — Speech-to-Text:**
   - Implemented in `backend/app/services/saaras_service.py` using `client.speech_to_text.transcribe` (`<=30s` REST) and `client.speech_to_text_job` (Batch API for longer audio), supporting `transcribe`, `codemix`, `translate`, `translit`, and `verbatim` modes.
2. **Sarvam 105B (`sarvam-105b`) — Language Intelligence & Call Companion:**
   - Implemented in `backend/app/services/story_service.py` and `backend/app/services/voice_bridge_service.py` using `client.chat.completions_v2` with strict truthfulness rules and JSON schema extraction.
3. **Content Studio — Instant Voice Cloning (Beta):**
   - Implemented in `backend/app/services/voice_bridge_service.py` using `client.voice_cloning.create_voice`, `convert`, and `delete_voice` across 12 Indian languages + English, gated behind explicit speaker consent and labeled **AI-Generated Audio**.
   - **Honest Fallback:** **Bulbul (`bulbul:v4-flash`)** (`client.text_to_speech.convert`) is integrated when users decline voice cloning or if Content Studio Beta access is unavailable.

See [docs/API_VERIFICATION.md](docs/API_VERIFICATION.md) and [docs/CAPABILITIES.md](docs/CAPABILITIES.md) for exact verification status.

---

## 5. Screenshots

![Smritiya AI Home](docs/screenshots/home.png)

*(Additional walkthrough screenshots and the 2–3 minute demo video will be added once live `SARVAM_API_KEY` end-to-end recordings are captured.)*

---

## 6. Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Lucide Icons, Web Audio WAV Recorder
- **Backend:** Python 3.14, FastAPI, Uvicorn, Official `sarvamai` SDK (`0.1.52`), Pydantic, SQLite
- **Testing:** Pytest + `httpx.ASGITransport` (backend), Vitest + React Testing Library (frontend), live WebView browser inspection

---

## 7. Local Setup & Running

### Prerequisites
- Python 3.11+ (tested on Python 3.14.2)
- Node.js 20+ (tested on Node v26.13.1 / npm 11.21.2)
- A Sarvam AI Indus API key (`SARVAM_API_KEY`) for live AI features

### 1. Configure Environment
```bash
cp .env.example .env
```
Open `.env` and add your Indus key to `SARVAM_API_KEY=` (never commit `.env`—it is gitignored).

### 2. Install Backend Dependencies
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\python.exe -m pip install -r requirements.txt
# macOS/Linux:
# .venv/bin/python -m pip install -r requirements.txt
cd ..
```

### 3. Install Frontend Dependencies
```bash
cd frontend
npm install
cd ..
```

### 4. Start Both Servers
From the repository root:
```bash
npm run dev
```
- **Frontend:** `http://localhost:5173`
- **Backend API & Docs:** `http://127.0.0.1:8000` (`/docs` for Swagger UI)

---

## 8. Testing & Live Verification

```bash
# Backend unit & API contract tests
backend/.venv/Scripts/python.exe -m pytest tests -v

# Frontend component tests & production build
npm --prefix frontend run test
npm --prefix frontend run build

# Live Sarvam API verification (once SARVAM_API_KEY is set in .env)
backend/.venv/Scripts/python.exe scripts/verify_sarvam_apis.py
```

---

## 9. Privacy & Voice Consent Design

- Original family audio is stored locally in `backend/storage/originals/` and never overwritten or confused with AI-generated speech (`backend/storage/generated/`).
- Recording upload requires explicit speaker-permission confirmation.
- Voice cloning requires a two-point consent modal confirming speaker permission and usage rights, and can be revoked anytime from **Privacy & Consent** (`/privacy`), invoking `delete_voice` and deleting local files.
- Family audio is never used for model training, and `SARVAM_API_KEY` stays strictly server-side.

---

## 10. Known Limitations & Roadmap

- **Known Limitations:** See [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) (live API verification pending `.env` key; single-family local SQLite store).
- **Documentation Suite:**
  - [Architecture](docs/ARCHITECTURE.md)
  - [API Verification](docs/API_VERIFICATION.md)
  - [Capabilities Matrix](docs/CAPABILITIES.md)
  - [Browser Test Report](docs/BROWSER_TEST_REPORT.md)
  - [Demo Script](docs/DEMO_SCRIPT.md)
  - [Hackathon Scorecard](docs/HACKATHON_SCORECARD.md)
  - [Sarvam Product Feedback](docs/SARVAM_PRODUCT_FEEDBACK.md)
  - [Social Post Drafts](docs/SOCIAL_POSTS.md)
- **Roadmap:** Live Sarvam verification with `.env` key, hosted deployment, multi-speaker family diary diarization (`Saaras Batch`), and scheduled family call reminders.

---

## License

[MIT](LICENSE)
