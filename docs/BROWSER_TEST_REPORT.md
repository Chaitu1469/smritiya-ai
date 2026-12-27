# Browser Test Report — Smritiya AI

**Test Date:** December 27, 2026  
**Browser Engine:** Antigravity WebView Browser (`http://localhost:5173/`)

---

## Living Family Archive Redesign & Multi-Viewport Verification

- **Origin tested:** `http://localhost:5173` (host-verified via `BROWSER_HOST_FACTS`, `0` blocked origins, `0` console errors, `0` uncaught JavaScript exceptions).
- **Viewports checked:** Desktop (`1440×900`) and Mobile (`390×844`, measured content width `381.6px <= 390px`, `horizontalScrollShift: 0` on `/`, `/companions/new`, `/vault`, `/settings`, and clean stacked mobile navigation drawer).

### Verified Routes & Interactive Controls

1. **Home Archive (`/`, [home.png](screenshots/home.png)):**
   - Verified light mineral-and-paper palette (`#F3F0E9` main background, `#FAF9F5` editorial hero, `#292D28` ink, `#35483A` forest green CTA, `DM Serif Display` headings, `Manrope` body copy).
   - Verified exact copy (`YOUR FAMILY ARCHIVE`, `"Some memories deserve to stay close."`, `"Keep the voices, stories and moments of the people who matter within reach."`, `"Start a conversation"`, `"Explore memories"`, and empty state `"Your family's stories begin with a voice."` / `"Create your first companion and preserve a memory."`).
   - Verified zero dark `#080B12` remnants, zero telemetry dashboard cards on `/`, and notifications bell hidden when pending items equal zero.
2. **Global Header Controls:**
   - Verified `Family Archive` dropdown menu renders all 8 secondary archive links cleanly and closes on `Escape`.
   - Verified inline header `Search` navigates to `/vault?q=...` and pre-populates the Memories search bar (`tea` test query).
3. **Guided 8-Step Builder (`/companions/new`, [companion-wizard.png](screenshots/companion-wizard.png)):**
   - Verified validation on Step 1, stepping across all 8 steps (`1. Person details` through `8. Save companion`), and choice between `Sarvam Instant Voice Cloning` and `Bulbul preset narrator` cleanly styled in light paper tones.
4. **Settings & Connectivity Registry (`/settings`, [settings-health.png](screenshots/settings-health.png)):**
   - Verified masked key display `Configured (••••Wd0w)` (never exposes raw API keys), storage breakdown (`0 B across 0 stored files`), and previously recorded live Sarvam connectivity checks (`sarvam_105b` 836.6 ms, `saaras` 832.7 ms, `content_studio_ivc` 611.1 ms, `bulbul_tts` 521.3 ms).
5. **All Remaining Application Routes:**
   - Verified `/companions` (People), `/call` (Start a conversation), `/vault` (all 3 tabs: `Recordings & stories`, `Photographs`, `Personal journals`), `/record` (Microphone & Upload tabs with quiet flat waveform standby strip), `/timeline`, `/family` (`Connections` & `Family contributions` tabs), `/conversations`, `/legacy`, and `/privacy` (native `ConsentModal` open/cancel + `/api/privacy/export`) all render cleanly with zero console or page errors.
