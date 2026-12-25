---
name: visual-regression-qa
description: >-
  Defines the Smritiya AI 7-route visual inspection, before/after screenshot comparison,
  responsive overflow verification, and feature regression workflow. Use alongside the
  installed `chrome-devtools` skill before committing UI changes.
---

# Visual Regression & Functional QA — Smritiya AI

*(For low-level DevTools MCP commands, activate the installed `chrome-devtools` skill. For browser subagent runs, verify claims against `BROWSER_HOST_FACTS`.)*

## Required Verification Matrix

1. **Before & After Baselines:**
   - Keep baseline captures (`docs/screenshots/before-home.png`) before major visual updates and inspect updated captures (`docs/screenshots/home.png`) via image inspection.
2. **Complete 7-Route Visual Inspection:**
   - Visit `/`, `/record`, `/memories/:id`, `/voice-bridge/:id`, `/vault`, `/call-companion`, and `/privacy`.
   - Verify all local assets (`/assets/heirloom-grandfather.jpg`, `/assets/heirloom-album.jpg`, `/assets/heirloom-gathering.jpg`) load (`complete && naturalWidth > 0`) with zero broken URLs.
3. **Responsive & Interaction Checks:**
   - Inspect Desktop (`1280×800`), Tablet (`960×800`), and Mobile (`390×844`) for zero horizontal overflow, clean photo cropping, readable text over backgrounds, and accessible mobile menu drawer.
   - Confirm end-to-end feature integrity: upload audio, play original WAV, edit & persist transcript/summary, open `ConsentModal` and enforce disabled-until-checked state, search/filter vault, create & delete call reflections, revoke voice profile, and delete test memory.
4. **Automated Suite Gate:**
   - Run `npm run test` + `npm run build` in `frontend/` and `pytest tests -v` at root, ensuring zero regressions before committing.
