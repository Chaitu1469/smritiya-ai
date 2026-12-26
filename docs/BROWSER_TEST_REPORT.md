# Browser Test Report — Smritiya AI

**Test Date:** December 26, 2026  
**Browser Engine:** Antigravity WebView Browser (`http://localhost:5173/`)

---

## Voice Memory Intelligence Redesign & Live Sarvam Verification

- **Origin tested:** `http://localhost:5173` (host-verified via `BROWSER_HOST_FACTS`, `0` blocked origins, `0` console errors, `0` uncaught JavaScript exceptions).
- **Viewports checked:** Desktop (`1440×900`, `1430.4px <= 1440px`) and Mobile (`390×844`, `380.8px <= 390px`) with zero horizontal overflow across routes and `0` legacy stock images (`document.images === 0` across empty/default views).

### Verified Routes & Live End-to-End Flows

1. **Home Workspace (`/`, [home.png](screenshots/home.png)):**
   - Verified `"Keep their voices close."`, obsidian `#080B12` base with indigo `#8B7CFF` and cyan `#46D9C6` palette, 4 primary CTAs (`Create Voice Companion`, `Open Voice Library`, `Start a Conversation`, `Explore Memory Vault`), `"Sarvam API key configured server-side"` status banner, and clean empty state (`Voice Profiles: 0`, `Saved Memories: 0`, `Call Sessions: 0`, `Vault Storage: 0 B`).
2. **Guided 8-Step Companion Builder (`/companions/new`, [companion-wizard.png](screenshots/companion-wizard.png)):**
   - Verified all 8 step buttons (`1. Person details`, `2. Voice sample`, `3. Audio validation`, `4. Consent check`, `5. Sarvam cloning`, `6. Voice preview`, `7. Memory setup`, `8. Save companion`) and abstract SVG `VoiceAvatar` emblem.
   - Created test companion `"Rao Verify Profile"` (`en-IN`, `bulbul_preset`, added `"Warangal Math Prize"` fact, confirmed consent) and verified profile workspace on `/companions/:id`.
3. **Live Voice Call Studio (`/call/:companionId`) & Replay (`/conversations`):**
   - Verified central `<canvas>` visualizer resting calmly when `idle`, reactive when `listening`, muted microphone control (`Mic Muted`), and live WebSocket text turn (`"Where were you a teacher?"`).
   - Returned grounded Sarvam `105b-conversations` reply citing `"Warangal Math Prize"` (`Low Match · Uncertainty Guard Active`) and streamed live `bulbul:v4-flash` `linear16` PCM audio chunks (`Memory RAG: 9.67 ms`, `105B 1st Token: 1519.6 ms`, `1st Audio Chunk: 2320.5 ms`, `Total Turn: 6208.7 ms`), saving a `0:22` playable AI-Generated turn clip visible on `/conversations`.
4. **Voice Library (`/companions`) Edit / Archive / Cleanup:**
   - Tested Edit/Archive/Delete controls (`Show Archived` toggle, Archive/Restore cycle via `PATCH /api/companions/:id`), then deleted the test profile permanently returning `/` back to clean `0` profiles.
5. **Settings & Connectivity Registry (`/settings`, [settings-health.png](screenshots/settings-health.png)):**
   - Verified masked key display `Configured (••••Wd0w)` (no raw key leaked) and executed `Verify Sarvam Connectivity` once, confirming all 4 registries report `healthy`:
     - `sarvam_105b`: `836.6 ms`
     - `saaras`: `832.7 ms` (`transcript='Namaste.'`)
     - `content_studio_ivc`: `611.1 ms` (`list_voices`)
     - `bulbul_tts`: `521.3 ms` (`31796B` probe WAV)
6. **Additional Verified Routes:**
   - Confirmed `/record` (Acoustic Capture Studio with visualizer & specs), `/vault` (`Stories`, `Photos`, `Journals`), `/timeline`, `/family` (SVG Memory Graph + Contributions), `/legacy`, and `/privacy` all load HTTP `200` cleanly with zero console errors.
