---
name: responsive-web-design
description: Design, implement, and review responsive websites across viewport sizes. Use when creating or modifying layouts, components, typography, spacing, navigation, and interactions.
---

# Responsive Web Design

## 1. Objective

Build websites that adapt gracefully to viewport size while preserving visual consistency, readability, accessibility, and usability.

Responsive design is not scaling elements down. It is adapting layout structure, proportions, content density, hierarchy, and component behavior to available space.

**Core principle: design for content and spatial constraints, not device categories.** Build a fluid foundation; introduce structural changes only when constraints require them.

---

## 2. Principles

1. **Content-driven** — identify primary vs. secondary content, dependencies, minimum/maximum space needs, and what can resize, move, collapse, or disappear before implementing layout.
2. **Fluid first** — prefer layouts that adapt naturally (Grid, Flexbox, relative units, intrinsic sizing, `min()`/`max()`/`clamp()`). Introduce breakpoints only when fluid behavior fails.
3. **Structural adaptation** — some components should change structure, not just shrink (see table below).
4. **Reconsider density** — do not shrink dense desktop UIs onto mobile. Restructure the information.
5. **Intentionality** — visual identity is preserved by coherent proportions and hierarchy, not by identical dimensions across viewports.

### 2.1 Structural adaptation reference

| Component | Larger screens | Smaller screens |
|---|---|---|
| Navigation | Horizontal | Collapsible menu |
| Main layout | Multi-column | Single column |
| Sidebar | Visible | Drawer / collapsible |
| Cards | Grid or horizontal | Stacked |
| Tables | Full table | Scrollable or alternative presentation |
| Filters | Inline | Drawer / collapsible |
| Related content | Sidebar | Below primary content |
| Forms | Multi-column | Single column |
| Modals | Constrained dialog | Near-full-screen |

Preserve logical reading order and content hierarchy when restructuring.

### 2.2 Content density on small screens

When a desktop interface is too dense for a small viewport, **restructure the presentation** rather than shrinking it:

- Demote secondary metadata (smaller, lower contrast, collapsed).
- Move filters into drawers.
- Make secondary sections collapsible.
- Reposition related content below primary content.
- Use alternative presentations for complex tables.
- Reduce simultaneously visible content.

Important information must remain **accessible** — never remove it without an accessible alternative.

---

## 3. Responsive Elements

### 3.1 Typography

Body text should remain relatively stable; prominent headings can scale more fluidly.

```css
h1 { font-size: clamp(2rem, 4vw + 1rem, 4rem); }
body {
  font-size: clamp(0.95rem, 0.3vw + 0.9rem, 1.125rem);
  line-height: 1.6;
}
p { max-width: 65ch; }
```

Maintain readable line lengths and prevent awkward wrapping.

### 3.2 Spacing and dimensions

Define spacing as tokens. Not every dimension should be fluid — buttons, icons, borders, and other interface details often benefit from stable sizing.

```css
:root {
  --space-xs: 0.25rem;  --space-sm: 0.5rem;  --space-md: 1rem;
  --space-lg: 1.5rem;   --space-xl: 2rem;    --space-2xl: 3rem;
  --page-gutter: clamp(1rem, 4vw, 4rem);
  --section-spacing: clamp(3rem, 7vw, 7rem);
}
```

### 3.3 Images and media

Consider aspect ratio, cropping, object positioning, and composition — not just width.

```css
.hero-image {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  object-position: center;
}
```

Use `<picture>` and responsive sources when different compositions or resolutions are needed. **When** cropping would look wrong at some sizes, **change** the image source or aspect ratio rather than only its width.

### 3.4 Interactive elements

- Use ~44 × 44 CSS px as a practical minimum touch target.
- Never rely exclusively on hover — provide touch/focus equivalents.
- Verify focus indicators, input widths, dropdown behavior, modal dimensions, and scrolling/sticky behavior across input methods.

### 3.5 Vertical space

Account for viewport **height**, especially for full-screen sections, sticky headers, modals, fixed elements, and mobile browser toolbars.

**When** sizing a full-viewport section, **use** `100svh` (or `100dvh` when dynamic height is desired). **Avoid** blind `100vh` on mobile.

```css
.full-screen { min-height: 100svh; }
.dynamic-screen { min-height: 100dvh; }
```

---

## 4. CSS Techniques

### 4.1 Units — quick reference

| Unit | Typical use |
|---|---|
| `rem` | Typography, spacing, dimensions |
| `em` | Context-dependent dimensions |
| `%` | Parent-relative dimensions |
| `vw` / `vh` | Viewport-relative sizing |
| `svh` / `dvh` | Mobile viewport height |
| `fr` | Grid space distribution |
| `ch` | Text-width constraints |
| `px` | Borders and precise small details |

Combine viewport units with `clamp()` for bounded fluid sizing.

### 4.2 Layout tools

- **Grid** for two-dimensional layouts: `repeat(auto-fit, minmax(250px, 1fr))` adapts column count automatically.
- **Flexbox** for one-dimensional arrangements; use `flex-wrap`, `flex-grow`, `flex-shrink`, `flex-basis` deliberately.
- **Intrinsic sizing** (`min-content`, `max-content`, `fit-content()`, `minmax()`, `min-width`/`max-width`) to accommodate content and available space.

**When** a Grid or Flexbox child overflows unexpectedly, **check** the default `min-width: auto` behavior first. **Add** `min-width: 0` (or `min-height: 0`) before reaching for `overflow: hidden`.

```css
.card { width: min(100%, 350px); min-width: 0; }
```

### 4.3 Container queries

**When** a reusable component's behavior should depend on its own available space (not the viewport), **use** container queries rather than viewport media queries.

```css
.card-container { container-type: inline-size; }
.card { display: flex; flex-direction: column; }

@container (min-width: 500px) {
  .card { flex-direction: row; }
}
```

This is the preferred mechanism for components that appear in multiple contexts (grids, sidebars, drawers, constrained containers).

---

## 5. Breakpoints and Testing

### 5.1 When to introduce a breakpoint

Introduce a breakpoint **only** when content actually breaks — for example:

- Content no longer fits.
- Navigation becomes crowded.
- Columns become too narrow to read.
- Text wrapping becomes awkward.
- Component proportions become inappropriate.

Do not target device categories. Prefer fluid behavior (Grid/Flexbox/`clamp()`) and container queries first.

### 5.2 Test widths (not mandatory breakpoints)

| Width | Category |
|---|---|
| 320px | Small mobile |
| 375px | Standard mobile |
| 430px | Large mobile |
| 768px | Tablet |
| 1024px | Small desktop |
| 1280px | Desktop |
| 1440px | Large desktop |
| 1920px | Wide desktop |

Also test **intermediate widths**, especially around layout transitions.

### 5.3 What to verify

- Layout proportions, alignment, and hierarchy.
- Typography, text wrapping, and long words/URLs.
- Image cropping and aspect ratios.
- Content density and logical reading order.
- No unintended horizontal scrolling or clipping.
- Grid/Flexbox overflow.
- Navigation, dropdowns, forms, modals, drawers, sticky elements.
- Touch and keyboard interactions.

Prefer real devices; emulation does not reproduce every touch, viewport, or browser behavior.

---

## 6. Accessibility checklist

- Semantic HTML and logical reading order (not just visual order).
- Keyboard navigation with visible focus indicators.
- Sufficient color contrast.
- Readable and resizable text; **support 200% zoom** without losing content or function.
- Adequate touch targets (~44 × 44 CSS px minimum).
- No hover-only interactions.
- Respect reduced motion:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

**When** reordering content visually (e.g., with `order` or `grid-area`), **verify** that DOM order still matches the intended reading order for keyboard and screen-reader users.

---

## 7. Definition of done

A responsive implementation is complete when **all** of the following are true:

1. Layouts adapt to intermediate widths and heights without unintended overflow or clipping.
2. Typography remains readable and hierarchically clear at every tested width.
3. Images maintain appropriate proportions and cropping across sizes.
4. Components remain usable across pointer, touch, and keyboard input.
5. Reading order and focus order are logical at every breakpoint.
6. 200% zoom preserves essential content and functionality.
7. Tested at all widths in §5.2 **and** the intermediate widths between them.

**Guiding principle:** a responsive site should not merely *fit* different screen sizes — its layout, typography, hierarchy, proportions, and interactions should remain intentional and visually coherent at every size.
