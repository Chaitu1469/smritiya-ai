---
name: smritiya-creative-direction
description: >-
  Enforces the Smritiya AI visual identity as a timeless digital family-memory archive.
  Use when designing, reviewing, or updating colors, typography, textures, photographic
  treatments, and per-page atmospheric styling across Smritiya AI.
---

# Smritiya AI — Creative Direction

Smritiya AI must feel like opening a treasured family photo album, reading handwritten letters, and sitting with grandparents—never an AI SaaS dashboard, corporate CRM, or neon tech template.

## Heritage Color System

Use contrasting dark anchors and luminous paper surfaces rather than flat uniform beige:

| Token | Hex | Role |
|---|---|---|
| Dark Walnut | `#38271F` | Hero architectural anchors, gallery mastheads, dark bookplate panels |
| Deep Espresso | `#49352A` | Secondary dark surfaces, studio acoustic panels, strong headlines |
| Warm Parchment | `#F2E8D8` | Primary archive canvas |
| Ivory Paper | `#FBF6EC` | Reading sheets, memoir pages, form containers |
| Antique Cream | `#E9D9C1` | Secondary bands, album dividers, filter bars, skeleton states |
| Soft Ink | `#29241F` | High-contrast editorial body text |
| Muted Burgundy | `#754C4A` | Intimate correspondence, AI-generated audio distinction, call accents |
| Antique Copper | `#A56B4F` | Primary recording/action tactile highlights |
| Olive Green | `#74765A` | Original family recording badges, verified facts, trust states |
| Faded Gold | `#B49A68` | Hairline rules, exhibition frame borders, subtle catalog details |

## Typography Hierarchy

- **Headings & Story Titles:** `Cormorant Garamond` (fallback `Playfair Display`, `Georgia`, `serif`) with restrained editorial weights (`500`–`600`) and subtle negative tracking.
- **Body Reading:** `Lora` (`Georgia`, `serif`) with `1.65`–`1.75` line height for memoir transcripts and stories.
- **Interface Labels & Timestamps:** `Inter` (`system-ui`, `sans-serif`) with `tabular-nums` for durations and archival dates.
- **Handwritten Accents:** `Caveat` only for short photo captions or margin cues—never for long paragraphs.

## Visual & Surface Rules

1. Vary page atmospheres deliberately across routes (dark walnut hero/exhibition headers vs. ivory reading sheets vs. ruled correspondence stationery).
2. Keep paper grain (`opacity <= 0.04`) subtle and never place heavy textures directly behind body prose.
3. Frame local photographs cleanly (`frontend/public/assets/`) with warm borders and soft sepia warmth; never invent fictional personal family memories or use cartoon/robot art.
4. Forbid purple-blue gradients, neon colors, glassmorphism blobs, and identical generic SaaS card grids.
