# Browser Test Report — Smritiya AI

**Test Date:** December 25, 2026  
**Browser Engine:** Antigravity WebView Browser (`http://localhost:5173/`)  
**Viewports Tested:** Desktop (`1280×800`) and Mobile (`390×844`)

| Screen | Action Performed | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| Home (`/`) — Desktop | Loaded root URL, checked hero, 4 CTAs, status banner, empty state | Warm ivory layout, clear actions, honest key-pending banner, 0 console errors | Rendered cleanly; all 4 CTAs and empty state visible; 0 console errors | PASS |
| Home (`/`) — Mobile (`390×844`) | Checked horizontal overflow and mobile menu toggle | No horizontal overflow (`<=390px`), hamburger menu opens/closes all 5 links | Root width `375.2px`; buttons wrapped cleanly; menu toggled open/closed | PASS |
| Header Navigation (Visual Audit) | Inspected screenshot of desktop header at `1280×800` | Single-line navigation items without wrapping | Nav labels wrapped onto 2 lines initially; fixed with `whitespace-nowrap` and verified via build | FIXED |
| Record & Upload (`/record`) | Switched to Upload tab, uploaded `sample-family-story.wav`, filled metadata, checked consent, submitted | `POST /api/memories` `201`, preserves audio and runs transcription | `201 Created`, redirected to `/memories/:id`, honest 502 error shown for missing key | PASS |
| Memory Detail (`/memories/:id`) | Played original audio, edited transcript & summary, clicked Save Edits, refreshed page | Audio plays (`200`/`206`), edits persist in SQLite across refresh | Audio played (`0:00`→`0:02`), edits persisted after reload | PASS |
| Voice Bridge (`/voice-bridge/:id`) | Attached `sample-voice-ref.wav`, opened ConsentModal, verified disabled state until checked, saved profile | Consent modal blocks until checkboxes checked; profile saved as pending key | Button disabled initially; saved `201 Created`; updated dropdown label polish | PASS |
| Memory Vault (`/vault`) | Searched `"Rajahmundry"` then `"ZebraMissing"`, cleared search, tested delete | Exact search hits/empty states; delete removes memory & file | Search returned 1 hit then 0 hits; delete returned `200` and cleared vault | PASS |
| Call Companion (`/call-companion`) | Clicked Generate Questions without key; submitted Call Reflection form | Honest missing-key alert; call log persists under Recent Call Reflections | Honest `502` alert shown; call log `201 Created` persisted cleanly | PASS |
| Privacy & Consent (`/privacy`) | Verified governance cards, inspected saved profile, clicked Revoke Consent & Delete | Consent profile shown; revocation removes DB record and audio file | `DELETE /api/voice-profiles/:id` returned `200`, profile removed | PASS |

**Console & Network Summary:**
- `0` JavaScript console errors across all screens.
- Only intentional `HTTP 502` responses occurred on `POST /transcribe` and `POST /call-companion/prompts/generate` while `SARVAM_API_KEY` was intentionally unset (verifying honest error handling with zero fabricated AI results).
