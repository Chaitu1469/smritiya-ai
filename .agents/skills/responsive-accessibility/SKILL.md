---
name: responsive-accessibility
description: >-
  Project rules for authoring mobile-first responsive layouts, semantic landmarks, WCAG
  color contrast, keyboard focus rings, and reduced-motion support in Smritiya AI.
  Use alongside the installed `a11y-debugging` skill when building or reviewing UI.
---

# Responsive Accessibility — Smritiya AI

*(For runtime Chrome DevTools MCP accessibility audits and Lighthouse checks, activate the installed `a11y-debugging` skill rather than duplicating those procedures here.)*

## Authoring Standards for Smritiya AI

1. **Contrast Across Contrasting Surfaces:**
   - On Dark Walnut (`#38271F`) and Deep Espresso (`#49352A`) sections, use Ivory Paper (`#FBF6EC`) or Warm Parchment (`#F2E8D8`) text—never low-contrast faded brown or muted gray.
   - On Ivory Paper (`#FBF6EC`) and Warm Parchment (`#F2E8D8`), use Soft Ink (`#29241F`) or Deep Espresso (`#49352A`) for prose (`>= 4.5:1`), reserving `#806B57` / `#754C4A` only for large headings or verified-contrast secondary labels.
2. **Deliberate Multi-Breakpoint Adaptation:**
   - Test and design separately for `390px` (mobile), `768px–1023px` (tablet), `1280px` (laptop), and `1440px+` (desktop).
   - Ensure zero horizontal overflow (`scrollWidth <= innerWidth`), uncluttered mobile drawers below `lg`, and generous `>= 44px` interactive button/control heights.
3. **Keyboard, Focus & Landmarks:**
   - Apply a high-visibility `:focus-visible` copper ring (`2px solid #A56B4F`, `outline-offset: 2px`) across buttons, links, inputs, selects, and custom waveform sliders.
   - Maintain single `<h1>` per page, sequential headings (`h1 -> h2 -> h3`), explicit `<label>`/`aria-label` associations, and `prefers-reduced-motion: reduce` support.
