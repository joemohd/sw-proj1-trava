---
name: editorial-ui
description: Design and refine interfaces with an expensive, editorial, quiet-luxury aesthetic tailored for Trava. Use when styling pages, components, typography, surfaces, spacing, or interactive states.
---

# Editorial & Quiet-Luxury UI

## 1. Aesthetic Direction
Trava is an editorial, slow-travel concierge—not a loud, high-urgency booking engine. Every screen should feel like a thoughtfully typeset print magazine paired with calm, tactile stationery.

**Core principle: Luxury is restraint.** Generous whitespace, crisp typographic hierarchy, and subtle surface shifts do the heavy lifting—never heavy shadows, neon gradients, or visual clutter.

---

## 2. Surface & Color Discipline
- **Paper-first layering:** Use `--bg-primary` (`#fdfdfc`) as the canvas and `--bg-secondary` (`#f5f4ef`) for recessed or elevated surfaces (cards, sidebars, inputs) instead of drop shadows.
- **Hairline borders over shadows:** Separate sections and cards with `1px solid var(--border-subtle)` (`#e5e3dc`). Avoid blurry box-shadows; if elevation is needed (e.g., modals/popovers), use a crisp `1px` border plus a barely perceptible shadow (`0 8px 24px rgba(28, 30, 34, 0.06)`).
- **Ink hierarchy:** Use `--text-primary` (`#1c1e22`) for headlines and primary copy, and `--text-muted` (`#5c6066`) for metadata, captions, and secondary labels.
- **Single-accent discipline:** Reserve `--accent` (`#315f61`) for primary CTAs, active navigation states, key links, and subtle eyebrows. Never flood large backgrounds with the accent color.

---

## 3. Typography & Optical Rhythm
- **Three-voice pairing:**
  - `Konkhmer Sleokchher` (`--font-display`): Hero titles, destination headers, and major section anchors. Keep weight regular (`400`) with tight tracking (`-0.02em`) and `1.1–1.15` line-height.
  - `Betania Patmos` (`--font-editorial`): Editorial pull-quotes, handwritten-style notes, and curated story titles.
  - `Inter` (`--font-sans`): Body copy, form labels, tables, and UI controls.
- **Eyebrows & metadata:** Use small uppercase labels (`0.75rem`, `font-weight: 600`, `letter-spacing: 0.1em–0.14em`) for section numbers, dates, and categories.
- **Tabular numerals:** Always apply `font-variant-numeric: tabular-nums` to prices, flight times, dates, and budget totals so columns align cleanly.
- **Reading measure:** Cap long-form prose at `60ch–65ch` with `1.6–1.7` line-height.

---

## 4. Layout & Whitespace
- **Breathe:** Prefer fewer elements per viewport with generous padding (`clamp(1.25rem, 4vw, 4rem)` gutters) over dense, boxed-in grids.
- **Editorial asymmetry:** Pair wide narrative/imagery columns with narrow, structured metadata sidebars on desktop; stack cleanly on smaller viewports.
- **Crisp radii:** Keep border-radius restrained (`4px` for inputs/buttons, `8px` for cards/containers). Avoid overly bubbly `24px+` pills except for small status tags.

---

## 5. Interactive States & Motion
- **Calm transitions:** Use `150ms–220ms ease-out` for hover, border, and background shifts. Never use bouncy springs or attention-seeking animations.
- **Tactile feedback:** On hover, subtly darken borders or shift surface tint (`--accent-tint`), rather than scaling cards up.
- **Accessible focus:** Always provide a clear `2px solid var(--accent)` focus-visible ring with `2px` offset for keyboard navigation.

---

## 6. Anti-Patterns to Avoid
- Generic SaaS gradients, glassmorphism, or heavy drop shadows.
- Urgency-driven travel-site clutter (flashing badges, countdowns in bright red, overcrowded cards).
- Mixing more than two font families in a single small component.
