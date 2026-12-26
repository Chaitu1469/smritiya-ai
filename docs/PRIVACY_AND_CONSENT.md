# Privacy, Consent & Ethical AI Stewardship — Smritiya AI

Smritiya AI handles deeply personal family voices, stories, photographs, and reflections. Privacy, explicit consent, and truthfulness are enforced technically on both the frontend and backend.

## 1. Zero Unauthorized Voice Cloning

- **Explicit Permission Checkboxes & Speaker Ledger:** Both UI (`ConsentModal`, Companion Creation Wizard Step 5) and FastAPI validation (`POST /api/voice-profiles`, `POST /api/companions`, `POST /api/legacy`, `POST /api/contributions`) enforce explicit authorization and reject missing permission with HTTP `400`.
- **Deceased Companion Safeguard:** Creating a memorial voice clone for a loved one who has passed away requires documented family authorization / prior-consent notes (`consent_evidence_note`). System instructions (`build_companion_system_prompt`) strictly forbid claiming a deceased person is alive, conscious, or physically conversing.
- **Persistent AI Disclosure:** `/call/:companionId` displays a fixed **`AI-Generated Memory Companion · Not the actual person`** disclosure banner alongside per-turn audio provenance (`content-studio-ivc` vs. separated `bulbul_preset`).
- **No Silent Fallback to Generic Voices:** Cloned voice mode requires an active `sarvam_voice_id`. When unavailable or pending API credentials, the call fails honestly with actionable setup/registration status rather than substituting a preset narrator.

## 2. Strict Profile Memory Isolation & Approval Gate

- **Isolated Retrieval:** All SQLite queries (`companion_facts`, `companion_facts_fts`, `memories`, `memories_fts`, `family_events`) filter strictly by `WHERE companion_id = ?`.
- **No Auto-Promotion of AI Speech:** Generated responses remain tagged `is_ai_generated = 1` in `conversation_turns` and never enter verified companion facts unless a user explicitly triggers `POST /api/conversations/{id}/turns/{turn_id}/promote`.
- **Contributor Review Queue:** External family submissions (`memory_contributions`) enter as `pending` with attribution and require steward approval (`POST /api/contributions/{id}/review`) before merging into companion facts.

## 3. Data Custody, Audit Trail, Export & Deletion

- **Backend-Only Credentials:** `SARVAM_API_KEY` stays strictly inside backend `.env`. `GET /api/settings` exposes only a masked label (`Not configured` or last 4 characters) and never ships secrets in frontend JS bundles.
- **Duplicate Prevention & Separated Directories:** Media uploads hash with SHA-256 (`file_hash`) to block accidental duplicate entries (HTTP `409`) and store strictly inside separated local directories (`storage/originals/`, `storage/voice_samples/`, `storage/photos/`, `storage/conversations/`, `storage/legacy/`, `storage/generated/`).
- **Retention & Audit Ledger:** Retention toggles (`retain_conversation_audio`, `retain_conversation_transcripts`) persist in `app_settings`, while consent grants, revocations, exports, approvals, and deletions record timestamped events in `audit_events` (`GET /api/privacy/audit`).
- **Full User Export & Permanent Revocation:**
  - `GET /api/privacy/export` downloads all user-owned archive JSON cleanly without server disk paths or secrets.
  - Revoking a voice profile deletes `sarvam_voice_id` remotely (`DELETE /voices/delete/{voice_id}` when configured) and unlinks all local sample and test audio files.
  - Deleting a companion cascades database deletion and unlinks every associated photo, memory attachment, legacy file, and conversation turn clip from disk.
