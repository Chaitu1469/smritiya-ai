# Browser Test Report — Smritiya AI

**Test Date:** December 25, 2026  
**Browser Engine:** Antigravity WebView Browser (`http://localhost:5173/`)

---

## Run 2 — Dark Walnut Family Memory Archive Transformation (Current Build)

| Screen | Viewports / Scope Checked | Visual & Functional Result | Status |
| --- | --- | --- | --- |
| Home (`/`) | `1440×900`, `1280×800`, `960×800`, `390×844` | Dark Walnut (`#38271F`) exhibition hero, `"✦ SOME MEMORIES DESERVE TO LIVE FOREVER ✦"`, `"Every Voice Holds a Memory."`, 2-button hierarchy + Antique Cream doorway band verified. All 3 photos (`/assets/heirloom-grandfather.jpg`, `heirloom-gathering.jpg`, `heirloom-album.jpg`) loaded HTTP `200` with non-overlapping captions. Zero horizontal overflow (`1430px`/`1270px`/`950px`/`380px`). Keyboard `Tab` focus stepping and mobile drawer (`44×44px` targets) verified; `0` console/network errors. | PASS |
| Record & Upload (`/record`) | `1280×800` | Dark Walnut + Espresso `"✦ QUIET FAMILY ROOM STUDIO ✦"` panel, Microphone Recorder tab, and Upload Audio File form inputs verified visually (`docs/screenshots/record-studio.png`). Live `.wav` upload blocked mid-run when host restart (`13:10:48Z`) disconnected `webview_browser` from the Hub window and removed `setInputFiles`/HUD screenshot injection. | PARTIAL (Visual PASS / Upload blocked by Hub disconnect) |
| Memory Detail (`/memories/:id`), Voice Bridge (`/voice-bridge/:id`), Vault (`/vault`), Call Companion (`/call-companion`), Privacy (`/privacy`) | Post-restart `webview_browser` check + live HTTP roundtrip | `/vault` loaded in browser (`24` interactive nodes, `has_screenshot: true`), and live HTTP/API verification (`GET /assets/*`, `POST /api/memories`, `/audio`, `PATCH`, search, `DELETE`), `pytest` (`6 passed, 1 skipped`), `vitest` (`2 passed`), and `vite build` all passed. Full visual/screenshot inspection of these 5 transformed screens in the Hub browser awaits re-opening the conversation in a Hub window with screenshot/upload support. | PENDING LIVE VISUAL INSPECTION |

---

## Run 1 — Baseline Nostalgic Theme & Complete 7-Route Regression (Prior Commit `fae2e9b`)

*(Preserved baseline screenshot: `docs/screenshots/before-home.png`)*

All 7 routes (`/`, `/record`, `/memories/:id`, `/voice-bridge/:id`, `/vault`, `/call-companion`, `/privacy`) were previously verified end-to-end in the live browser across `1280×800`, `960×800`, and `390×844` (including WAV upload, audio playback `0:02 / 0:02`, transcript edit persistence across reload, `ConsentModal` gating, search filtering, call reflection create/delete, voice profile revocation, and memory deletion) with `0` unexpected console errors.


## Run 3 — Multi-Person Family Memory & Real-Time Voice Platform E2E Pass (Dec 26, 2026)

- **Origin tested:** `http://localhost:5173` (host-verified via `BROWSER_HOST_FACTS`, `0` blocked origins, `0` console errors, `0` failed network / 5xx responses).
- **Viewports checked:** Desktop (`1440×900`) and Mobile (`390×844`) with zero horizontal overflow (`body`/`main` bounding width <= viewport width).
- **Routes & Interactive Workflows Verified:**
  1. **Home (`/`)** — Empty-state Family Voice Library (`0` companions, `0` memories), hero editorial copy, 4/4 rendered images with non-zero bounding boxes (`docs/screenshots/home.png`).
  2. **Companion Creation Wizard (`/companions/new`)** — Full 6-step flow verified end-to-end: portrait photo upload (`qa-photo.png`), audio sample upload (`qa-sample.wav`, `0:06` playback), honest Sarvam cloning disclosure (`POST /api/voice-profiles -> 201`, status `pending_registration` awaiting `SARVAM_API_KEY`), initial memory `"Steam Train Morning"`, permission confirmation, Step 6 review (`docs/screenshots/companion-wizard.png`), and companion creation.
  3. **Companion Sanctuary (`/companions/:id`)** — Verified portrait rendering, persistent `"Steam Train Morning"`, authorized clip preview, creation of `"Evening Chai"`, `1440×900` (`1430.4px <= 1440px`) and `390×844` (`380.8px <= 390px`) layouts (`docs/screenshots/companion-sanctuary.png`).
  4. **Real-Time Calling Studio (`/call/:companionId`)** — Verified Midnight Walnut UI, explicit `"AI-Generated Memory Companion · Not the actual person"` disclosure, waveform & controls, honest `SARVAM_API_KEY` configuration error notice (no simulated speech), `1440×900` and `390×844` responsiveness (`docs/screenshots/live-call.png`), and clean End Call cleanup.
  5. **Conversation History (`/conversations`)** — Verified logged test session rendered cleanly across desktop and mobile and deleted cleanly via confirm dialog.
  6. **Digital Legacy (`/legacy`)** — Verified sealing milestone keepsake (`"For Your 25th Birthday"`, `POST /api/legacy -> 201`) across desktop (`docs/screenshots/legacy.png`) and mobile (`380.8px <= 390px`), followed by clean deletion (`0` kept test rows).
  7. **Privacy & Stewardship (`/privacy`) & Clean Home (`/`)** — Verified voice profile and companion revocation/deletion returning `/` cleanly to `0` companions and `0` memories.
