# Browser Test Report — Smritiya AI

**Test Date:** December 25, 2026  
**Browser Engine:** Antigravity WebView Browser (`http://localhost:5173/`)  
**Viewports Tested:** Desktop (`1280×800`), Tablet (`960×800`), and Mobile (`390×844`)

## Visual Theme Redesign & Full Regression Verification

| Screen | Action Performed | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| Home (`/`) — Desktop (`1280×800`) | Verified parchment `#F3E8D5` backdrop, Cormorant Garamond & Lora typography, single-line header nav, `/assets/heirloom-grandfather.jpg` & `/assets/heirloom-album.jpg` (`naturalWidth > 0`), and empty state | Nostalgic album cover aesthetic, crisp readability, non-overlapping polaroid captions, 0 console/asset errors | Rendered warm parchment/cream book cover; both vintage photos loaded HTTP 200; fixed polaroid margin so `"FAMILY ARCHIVE"` sits cleanly above lower photo | PASS |
| Home (`/`) — Tablet (`960×800`) & Mobile (`390×844`) | Checked `960×800` and `390×844` responsive breakpoints and mobile nav drawer | Zero horizontal overflow or header overlap; menu toggle opens/closes all 5 links | Fixed nav breakpoint (`lg:flex` / `lg:hidden`) so `960px` tablet uses clean menu button; `390px` mobile rendered cleanly with zero overflow | PASS |
| Record & Upload (`/record`) | Inspected Keepsake Audio Studio panel, switched to Upload tab, uploaded `sample-family-story.wav`, filled metadata, checked consent, submitted | `POST /api/memories` `201`, preserves audio and runs transcription | `201 Created`, redirected cleanly to `/memories/:id`, honest missing-key error notice displayed | PASS |
| Memory Detail (`/memories/:id`) | Inspected ruled letter-paper panels, played olive Original audio (`0:02 / 0:02`), edited transcript & clicked `Save Edits`, reloaded page | Audio plays (`200`/`206`), edits persist across refresh | Audio played cleanly; edited transcript persisted identically across full page reload | PASS |
| Voice Bridge (`/voice-bridge/:id`) | Inspected stationery panels, attached `sample-voice-ref.wav`, opened `ConsentModal`, verified disabled button until checkboxes ticked, saved profile | Consent modal blocks until confirmed; profile saved cleanly | `ConsentModal` enforced both checkboxes; `POST /api/voice-profiles` returned `201` | PASS |
| Memory Vault (`/vault`) | Verified `/assets/heirloom-gathering.jpg` loaded (`naturalWidth > 0`), inspected album-book-cover card, searched `"jasmine"` then non-matching term | Photo loads HTTP 200; search filters cards accurately | `/assets/heirloom-gathering.jpg` loaded HTTP 200; search matched 1 then 0 cards cleanly | PASS |
| Call Companion (`/call-companion`) | Verified `/assets/heirloom-grandfather.jpg` loaded, logged call reflection, verified list entry, deleted reflection | Image loads; call reflection creates & deletes cleanly | Reflection created (`201`), displayed under Recent Call Reflections, and deleted (`200`) | PASS |
| Privacy & Consent (`/privacy`) & Cleanup | Verified governance cards & `Nani` profile, revoked profile, deleted test memory from `/vault` | Revocation & memory deletion remove DB rows and audio cleanly | Both `DELETE` calls returned `200`; vault returned cleanly to empty state | PASS |

**Console & Network Summary:**
- `0` unexpected JavaScript console errors across all routes and viewports.
- All three local vintage photography assets (`/assets/heirloom-grandfather.jpg`, `/assets/heirloom-album.jpg`, `/assets/heirloom-gathering.jpg`) loaded with HTTP `200`.
- Only intentional `HTTP 502` responses occurred on Sarvam API calls while `SARVAM_API_KEY` remained unset in `.env`.
