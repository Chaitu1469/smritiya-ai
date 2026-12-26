---
name: visual-qa-accessibility
description: >-
  Verifies Smritiya AI's live browser rendering across all 7 routes, desktop/laptop/
  tablet/mobile viewports, WCAG contrast, keyboard navigation, reduced-motion safety,
  and end-to-end feature regression alongside chrome-devtools-plugin skills.
---

# Visual QA & Accessibility — Smritiya AI

*(Reuse installed `chrome-devtools-plugin` skills `a11y-debugging` and `chrome-devtools` for runtime audit procedures rather than duplicating their steps here.)*

## Multi-Viewport Verification Matrix

Inspect the live Vite + FastAPI app at:
- **Large Desktop (`1440×900`)**
- **Laptop (`1280×800`)**
- **Tablet (`960×800`)**
- **Mobile (`390×844`)**

Check every route (`/`, `/record`, `/memories/:id`, `/voice-bridge/:id`, `/vault`, `/call-companion`, `/privacy`) for:
1. Distinct full-bleed dark/light section rhythm (no continuous flat beige fallback, zero unintended horizontal overflow `scrollWidth <= innerWidth`).
2. High contrast across both dark heritage surfaces (`#F9F4EA` / `#F7F0E5` text on `#211A17`, `#34261F`, `#26352B`) and light archival surfaces (`#26211D` ink prose on `#FCF8F0` / `#F7F0E5`), verifying `>= 4.5:1` for body copy.
3. Single `<h1>` hierarchy, visible `:focus-visible` outlines, explicit form labels, `>= 44px` touch targets, working mobile navigation drawer, and loaded local images (`complete && naturalWidth > 0`).
4. Clean console and zero unexpected network failures (`API 4xx/5xx` checked honestly).

## Mandatory Regression Gate After Visual Refinements

Before committing any visual redesign pass, verify:
- Audio upload (`WAV`), waveform playback, transcript/summary persistence, `ConsentModal` disabled-until-confirmed enforcement, Vault search/filter, Call Companion reflection notes & delete, Privacy profile deletion, and Memory deletion.
- Automated suites pass: `npm.cmd run test`, `npm.cmd run build` (`frontend/`), and `pytest tests -v` (root).
- Capture updated screenshots in `docs/screenshots/` and inspect them directly with `read_file`.
