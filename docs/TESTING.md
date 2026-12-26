# Testing & Verification Report — Smritiya AI

## 1. Automated Test Suites

Run backend integration tests (use non-sandboxed PowerShell on Windows due to Python 3.14 `TestClient` asyncio socketpair rules):

```powershell
cd smritiya-ai
.\backend\.venv\Scripts\python.exe -m pytest tests -v
```

Latest verified run covers:
- `tests/test_backend_api.py` (6 tests):
  - Honest health & capabilities status when key is unset
  - Memory upload validation & permission gate
  - Memory CRUD, search, Markdown export & deletion cleanup
  - Honest error surfacing for STT/105B without key
  - Voice profile consent enforcement & cascading revocation
  - Call Companion prompts & logs lifecycle
- `tests/test_platform_companions_and_realtime.py` (3 tests):
  - Multi-person companion creation, real photo upload/download, and **strict Grandpa vs. Grandma memory isolation**
  - Deceased companion authorization attestation gate + `<5s` WAV duration validation + zero Bulbul silent fallback
  - Real-time WebSocket `/api/ws/conversations/{companion_id}` honest error state without key + Digital Legacy consent/audio/revocation CRUD
- `tests/test_advanced_platform.py` (3 tests):
  - SQLite FTS5 hybrid memory retrieval scoring, evidence-sufficiency guard, and SHA-256 duplicate audio upload conflict (`HTTP 409`)
  - Family Timeline CRUD (`/api/events`), Contribution consent gate & Steward review/promotion (`/api/contributions`), Photo EXIF/dimensions & Memory Graph (`/api/assets`, `/api/graph`), and Emotional Voice Journal (`/api/journals`)
  - Settings masked key custody, honest unconfigured service health probe (`/api/settings/verify-sarvam`), workspace storage accounting, privacy audit trail, and JSON archive export (`/api/privacy/export`)
- `tests/test_sarvam_live.py` (1 skipped test): Live integration suite skipped automatically when `SARVAM_API_KEY` is unset; runs live against Sarvam cloud once `.env` key is configured.

Run frontend tests & production TypeScript build:

```powershell
cd smritiya-ai\frontend
npm.cmd run test
npm.cmd run build
```

Covers unit/rendering checks (`HomePage` Family Voice Library empty state & CTAs, `ConsentModal` native `<dialog>` checkbox enforcement, `CreateCompanionPage` 6-step builder, `TimelinePage`, `FamilyHubPage`, and `SettingsPage` honest health status).

## 2. Live Sarvam API Verification Checklist (Once `.env` Key Is Added)

```powershell
.\backend\.venv\Scripts\python.exe scripts/verify_sarvam_apis.py
.\backend\.venv\Scripts\python.exe -m pytest tests/test_sarvam_live.py -v -s
```
