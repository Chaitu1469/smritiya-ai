# Smritiya AI — Feature & Capability Status

Status labels follow strict verification discipline:
- **Implemented and verified:** Built and verified end-to-end via automated tests and/or live browser QA.
- **Implemented but not yet verified:** Backend and UI integration implemented against verified Sarvam SDK/API contracts, awaiting `SARVAM_API_KEY` in `.env` for live API response verification.
- **Unavailable due to API access:** Not available with current credentials (none confirmed yet).
- **Planned:** Future enhancement outside the current hackathon build.

| Capability | Status | Details |
| --- | --- | --- |
| Home Screen ("Every Voice Holds a Memory") | Implemented and verified | Tested in browser (desktop & mobile) and Vitest. |
| Browser Microphone WAV Recorder | Implemented and verified (UI/unit); mic hardware capture depends on user browser permission | 16 kHz WAV encoder + live waveform levels in `audioRecorder.ts`. |
| Audio Upload & Validation | Implemented and verified | Format whitelist, empty-file rejection, 25 MB limit, explicit permission gate verified in pytest & browser. |
| Preserved Original Audio Playback & Waveform | Implemented and verified | Separate `Original Family Recording` waveform player tested in live browser (`200`/`206` audio stream). |
| Editable Transcript, Summary & Story Persistence | Implemented and verified | Persisted in SQLite across refresh; verified in pytest & live browser. |
| Family Memory Vault (Search, Filter, Export, Delete) | Implemented and verified | Search, language/topic filters, Markdown/JSON export, cascading file deletion verified. |
| Call Companion (Manual Logs, Reminders, Prompt State) | Implemented and verified | Favorites, discussed state, notes, reminders, call log creation/deletion verified. |
| Consent Modal & Voice Profile Revocation | Implemented and verified | Local consent ledger, 5s sample validation, modal gate, and local cleanup verified. |
| **Saaras (`saaras:v4`) Speech-to-Text** | Implemented but not yet verified | Code calls `client.speech_to_text.transcribe` & `speech_to_text_job`; awaits `SARVAM_API_KEY` in `.env`. |
| **Sarvam 105B (`sarvam-105b`) Story Intelligence & Call Prompts** | Implemented but not yet verified | Code calls `client.chat.completions_v2` with strict JSON schema; awaits `SARVAM_API_KEY` in `.env`. |
| **Content Studio Instant Voice Cloning (`create_voice`, `convert`, `delete_voice`)** | Implemented but not yet verified | Code integrated against `sarvamai>=0.1.37`; awaits `SARVAM_API_KEY` to verify beta account access. |
| **Bulbul (`bulbul:v4-flash`) Non-Cloned Fallback TTS** | Implemented but not yet verified | Explicit non-cloned narrator fallback implemented; awaits `SARVAM_API_KEY` for live test. |
| **Content Studio Video/Audio Dubbing Pipeline (`/dubbing/jobs`)** | Planned | Evaluated in `API_VERIFICATION.md` (`₹40/min`); IVC + 105B selected for lower credit burn and revocable voice profiles. |
| Hosted Cloud Deployment | Planned | Currently verified locally (`localhost:5173` + `127.0.0.1:8000`). |
