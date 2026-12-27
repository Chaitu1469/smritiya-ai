# Testing & Verification Report — Smritiya AI

## 1. Automated Test Suites

Run backend offline contract & integration tests (non-sandboxed PowerShell on Windows due to Python 3.14 `TestClient` asyncio socketpair requirements):

```powershell
cd smritiya-ai
.\backend\.venv\Scripts\python.exe -m pytest tests -v --ignore=tests/test_sarvam_live.py
```

Verified suite coverage (**13 passed**):
- `tests/test_backend_api.py` (6 tests):
  - Honest health & capabilities status when key is unset
  - Memory upload validation & permission gate
  - Memory CRUD, search, Markdown export & deletion cleanup
  - Honest error surfacing for STT/105B without key
  - Voice profile consent enforcement & cascading revocation
  - Call Companion prompts & logs lifecycle
- `tests/test_platform_companions_and_realtime.py` (3 tests):
  - Multi-person companion creation, photo upload/download, and **strict companion memory isolation**
  - Deceased companion authorization attestation gate + `<5s` WAV duration validation + zero Bulbul silent fallback
  - Real-time WebSocket `/api/ws/conversations/{companion_id}` honest error state without key + Digital Legacy consent/audio/revocation CRUD
- `tests/test_advanced_platform.py` (4 tests):
  - SQLite FTS5 hybrid memory retrieval scoring, evidence-sufficiency guard, and SHA-256 duplicate audio upload conflict (`HTTP 409`)
  - Family Timeline CRUD (`/api/events`), Contribution consent gate & approval (`/api/contributions`), Photo EXIF/dimensions & Memory Graph (`/api/assets`, `/api/graph`), and Voice Journal (`/api/journals`)
  - Settings masked key custody (`••••Wd0w`), honest unconfigured/probed service health registry (`/api/settings/verify-sarvam`), workspace storage accounting, privacy audit trail, and JSON archive export (`/api/privacy/export`)
  - Companion `is_archived` toggle/filtering and active duplicate profile guard (`HTTP 409`)

Run frontend tests & production TypeScript build:

```powershell
cd smritiya-ai\frontend
npm.cmd run test
npm.cmd run build
```

Frontend coverage (**6 passed** Vitest tests + `tsc -b && vite build` green):
- `HomePage` editorial Living Family Archive copy (`"Some memories deserve to stay close."`), `"Start a conversation"` / `"Explore memories"`, and empty state (`"Your family's stories begin with a voice."`)
- `Header` restrained 5-item navigation and hiding of notifications bell when zero pending items exist
- `ConsentModal` native `<dialog>` checkbox enforcement
- `CreateCompanionPage` 8-step builder & deceased memorial authorization disclosure
- `TimelinePage` and `FamilyHubPage` clean empty-state rendering
- `SettingsPage` honest backend credential and service health state display

## 2. Live Sarvam API Connectivity Verification (`backend/.env` Configured)

- Executed via Settings UI (`POST /api/settings/verify-sarvam`) + live WebSocket call test on Dec 26, 2026 (state verified in Settings UI on Dec 27, 2026):
  - `sarvam_105b` (`sarvam-105b-conversations`): **healthy** (`836.6 ms` probe)
  - `saaras` (`saaras:v4`): **healthy** (`832.7 ms` roundtrip STT probe -> `'Namaste.'`)
  - `content_studio_ivc` (`voice_cloning.list_voices`): **healthy** (`611.1 ms` authenticated API call)
  - `bulbul_tts` (`bulbul:v4-flash` REST + WS): **healthy** (`521.3 ms` REST WAV `31796B`)
