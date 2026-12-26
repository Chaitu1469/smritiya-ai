---
name: premium-product-ui
description: >-
  Guides non-destructive React and Tailwind CSS frontend architecture, reusable
  editorial signature components, motion restraint, and interactive control polish
  for Smritiya AI's Living Family Archive redesign.
---

# Premium Product UI — Smritiya AI

## Strict Functional Protection Contract

1. **Zero Backend or Logic Drift:** Never modify FastAPI routes, SQLite schemas, Sarvam SDK calls, API URLs, React props, state structures, event handlers, or test expectations (`App.test.tsx`).
2. **True Capabilities Only:** Display only real saved memories, real Sarvam readiness from `/api/capabilities`, real verified languages (`SUPPORTED_LANGUAGES`), and authentic empty/loading/error states.

## Signature Component System

Build and reuse shared editorial primitives under `frontend/src/components/archive/` across routes rather than duplicating one-off card shells:

- `BrandMark`: Heirloom voice-ribbon SVG emblem + editorial typography lockup.
- `ArchiveLabel`: Restrained museum/catalog metadata pills (`Original`, `Saaras`, `Sarvam 105B`, `Content Studio / Bulbul`, dates, durations).
- `PhotoFrame`: Exhibition mat frame with brass hairline trim, subtle vignette depth, and crisp aspect ratios.
- `EditorialDivider`: Hairline brass rules with archival section numerals/labels instead of excessive boxes.
- `StoryQuote`: Editorial pull-quote block (`Playfair Display` / italic serif) for genuine transcript excerpts or summaries.
- `MemoryTimeline`: Chronological editorial rail for browsing saved stories by creation date and status.
- `MemoryCollectionBand`: Asymmetric lead + supporting archival frames for Memory Vault and Home stories.

## Interactive States & Motion Discipline

- Every button, link, input, slider, modal, and filter must define explicit default, hover, active, `:focus-visible`, and disabled/loading styles.
- Distinguish `Original Family Recording` (olive `#7A8064` / ivory) cleanly from `AI-Generated Audio` (burgundy `#784E4B` / copper `#A8664B`) inside `AudioWaveformPlayer`.
- Limit transitions to tactile micro-interactions (`180ms`–`450ms`), waveform motion when actively recording, and warm cream loading skeletons—honoring `prefers-reduced-motion: reduce`.
