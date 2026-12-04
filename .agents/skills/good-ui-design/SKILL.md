---
name: good-ui-design
description: Guidelines for creating polished, consistent, usable user interfaces, covering visual hierarchy, geometry, shadows, spacing, colour, typography, components, interaction states, and motion.
---

# Good UI Design

## Objective

Create polished, intuitive, consistent interfaces through deliberate visual decisions. Prioritise usability, clarity, hierarchy, consistency, and restraint over decoration. **Every visual decision should serve a purpose** — communicating hierarchy, defining structure, improving usability, or reinforcing product identity.

Define **design tokens** for radii, spacing, colours, type, shadows, and durations; reference the tokens rather than assigning arbitrary values. Build reusable components against these tokens, and keep component variants explicit.

---

## 1. Geometry

### 1.1 Corner radius scale

Start from a consistent scale:

| Element | Radius |
|---|---:|
| Small inputs | 4–6px |
| Buttons | 4–8px |
| Cards | 8–12px |
| Dialogs | 12–16px |
| Pills and tags | 999px |

Prefer sharable token values over per-component radii. Use pill shapes selectively. Sharper corners suit editorial and formal identities; softer corners suit approachable ones.

### 1.2 Borders

- Prefer subtle, low-contrast borders.
- Use them to establish boundaries, not to outline every component.
- Before adding a border, check whether whitespace or surface contrast would separate content more effectively.

---

## 2. Elevation

Use shadows to communicate depth and hierarchy, not as decoration. Escalate elevation only when the element is genuinely above the content layer:

| Level | Use |
|---|---|
| 0 | Normal content (no shadow) |
| 1 | Slightly elevated cards |
| 2 | Dropdowns and popovers |
| 3 | Floating panels |
| 4 | Dialogs and modal overlays |

Prefer subtle, soft shadows. Avoid dark, hard-edged shadows on ordinary components. **Do not apply shadows to every card or container** — a page full of levelled cards flattens rather than reinforces hierarchy.

---

## 3. Spacing and layout

Use a consistent spacing scale based on multiples of 4px:

> 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64px

- Related elements closer than unrelated elements (proximity).
- Consistent internal padding for equivalent components.
- Whitespace establishes hierarchy; do not confuse it with waste.
- Maintain deliberate alignment across components and sections.

---

## 4. Colour

Define semantic colour tokens rather than per-component colours:

> Background · Surface · Elevated surface · Primary text · Secondary text · Muted text · Border · Primary action · Destructive action · Success · Warning

- Use a limited, coherent palette.
- Establish a clear surface hierarchy.
- Maintain sufficient text contrast (WCAG AA at minimum).
- Distinguish interactive from static elements — but **never rely on colour alone** to communicate meaning or state.

---

## 5. Typography

Establish a deliberate hierarchy, typically:

1. Page heading
2. Section heading
3. Component heading
4. Body text
5. Secondary text
6. Metadata and labels

Define a consistent type scale; use weight and size together to establish hierarchy. Maintain comfortable body-text readability (line height ≈ 1.4–1.6 for body), avoid overly long lines (~65–75ch), and be careful with letter spacing on uppercase labels.

---

## 6. Interactive components

Establish three action tiers:

- **Primary** — the most important action on a surface.
- **Secondary** — an alternative or supporting action.
- **Tertiary** — a low-emphasis action, often a text link.

Every interactive component should support these states:

| State | Purpose |
|---|---|
| Default | Normal appearance |
| Hover | Pointer feedback |
| Focus | Keyboard navigation feedback (must be visible) |
| Active | Pressed or selected |
| Disabled | Unavailable |
| Loading | Processing |

Make the most important action visually prominent without overemphasising secondary actions. Maintain consistent component dimensions within a tier. Keep touch targets at least ~44 × 44 CSS px. **Never rely on colour alone** to communicate state.

---

## 7. Motion

Use motion to communicate change, relationship, and feedback — not as decoration.

| Interaction | Duration |
|---|---:|
| Hover feedback | 100–180ms |
| Button transitions | 120–200ms |
| Dropdowns | 150–250ms |
| Dialogs | 180–300ms |
| Page transitions | 200–400ms |

Use restrained easing. Keep interactions responsive. **Do not delay important actions with decorative transitions.** Respect `prefers-reduced-motion`.

---

## 8. Verification

Before considering an interface complete, verify:

- [ ] The primary action on every surface is visually unambiguous.
- [ ] Keyboard focus is visible on every interactive element.
- [ ] Text contrast passes WCAG AA against its actual background.
- [ ] No state is communicated by colour alone.
- [ ] The interface remains usable across the project's supported viewport widths.

---

**Guiding principle:** good UI design is not about adding visual effects. Every visual decision should serve a purpose — communicating hierarchy, defining structure, improving usability, or reinforcing the product's identity.