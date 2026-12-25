---
name: premium-frontend-design
description: >-
  Guides editorial React and Tailwind CSS layout composition, reusable component styling,
  restrained micro-interactions, and non-destructive UI refactoring in Smritiya AI.
  Use when redesigning React pages or shared UI components without altering application logic.
---

# Premium Frontend Design — Smritiya AI

## Non-Destructive Redesign Contract

1. Preserve all React state, hooks, API calls, route paths, event handlers, props, and data structures verbatim.
2. Never replace live API data or empty states with hardcoded mockups or fake statistics.
3. Prefer CSS token/class updates first; adjust JSX structure only when strictly needed for editorial layout hierarchy.

## Layout & Component Architecture

- **Editorial Asymmetry:** Break away from uniform identical card grids. Use lead/featured archive frames, split-panel Voice Bridge layouts, and dedicated reading-column proportions (`max-w-3xl` / `max-w-6xl`).
- **Tactile Controls:** Every button, link, input, card, and modal must specify explicit default, hover, active, focus-visible, and disabled states using warm walnut, copper, burgundy, olive, and faded-gold borders.
- **Audio & Media Separation:** Visually anchor `Original Family Recording` (olive/ivory) separately from `AI-Generated Audio` (muted burgundy/copper) so provenance is unmistakable at a glance.
- **Restrained Motion:** Use short (`200ms`–`450ms`) cubic-bezier transitions for page fades, photo-frame lifts, and modal entrances, wrapped cleanly with `@media (prefers-reduced-motion: reduce)` overrides.
- **Honest Loading Skeletons:** Style loading placeholders in warm antique cream (`#E9D9C1`) and ivory (`#FBF6EC`) rather than cool gray bars.
