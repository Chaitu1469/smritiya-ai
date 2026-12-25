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
