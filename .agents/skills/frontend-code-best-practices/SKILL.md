---
name: frontend-code-best-practices
description: Best practices for writing maintainable, reusable, consistent, accessible, and performant frontend code across modern web technologies and frameworks.
---

# Frontend Code Development Best Practices

## Objective

Build maintainable, reusable, consistent, and performant user interfaces. Treat the frontend as a coherent software system rather than a collection of screens.

Prioritise separation of concerns, reusability, consistency, readability, predictable behaviour, accessibility, performance, and maintainability. These guidelines are framework-independent unless otherwise specified.

**The dominant failure mode is over-engineering.** Centralise shared decisions; isolate responsibilities; reuse meaningful components. But **do not** create a token for every literal, a file for every function, or an abstraction for every repeated line. Complexity should be proportional to the application's actual needs.

---

## 1. Configuration and constants

Centralise values that are **reused** or need **consistent global adjustment** — colours, spacing, typography, radii, shadows, borders, breakpoints, durations, component dimensions.

```css
:root {
  --color-bg: #f5f3ef;   --color-surface: #ffffff;
  --color-text: #292929; --color-text-secondary: #77736e;
  --color-border: #dedbd5;

  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px;

  --radius-sm: 4px; --radius-md: 8px; --radius-lg: 12px;
  --shadow-sm: 0 2px 8px rgb(0 0 0 / 5%);
  --shadow-md: 0 4px 16px rgb(0 0 0 / 8%);
}
```

Name values whose purpose is non-obvious — limits, timeouts, animation durations, z-index levels, repeated dimensions, configuration values, API endpoints:

```javascript
const MAX_CART_ITEMS = 120;
const TABLET_BREAKPOINT = 768;
```

**When centralising, distinguish:**
- **Meaning, reuse, or configurability** justify a token. "I might need it later" does not.
- Component-specific decisions belong near the component, not in the global token file.
- **Keep responsive layout decisions in CSS.** Do not duplicate breakpoints into JavaScript to drive layout; use CSS media/container queries.

---

## 2. Separation of concerns

| Concern | Responsibility |
|---|---|
| Structure | HTML and component hierarchy |
| Presentation | Colours, typography, spacing, layout |
| Behaviour | Events, state, interactions |
| Configuration | Shared settings and constants |
| Data | Application entities and content |
| Communication | API requests and external services |

Keep business logic out of purely presentational components. Keep data-fetching out of components that only render. But **do not create files or abstractions merely to separate code** — separation is a tool, not a goal.

---

## 3. Components

Build components around **meaningful interface concepts**, not around every repeated snippet:

- Give each component a clear responsibility.
- Use explicit, predictable props with sensible defaults.
- Keep interfaces small; split when a component acquires unrelated responsibilities.

**When deciding whether to extract a component, ask whether it represents a reusable concept — not whether the code appears more than once.** A utility function shared in two places is usually a function, not a component. Premature extraction is worse than duplication because it locks in the wrong abstraction.

---

## 4. Organisation and styling

A workable structure:

```text
src/
├── styles/
│   ├── tokens.css        ← design variables
│   ├── reset.css         ← browser normalisation
│   ├── global.css        ← base typography and elements
│   └── utilities.css     ← reusable utilities
├── components/
│   ├── Button/
│   │   ├── Button.jsx
│   │   └── Button.css
│   └── ProductCard/
│       ├── ProductCard.jsx
│       └── ProductCard.css
├── pages/
│   ├── Home/
│   └── Products/
└── App.jsx
```

Keep shared styles centralised, component styles colocated. Avoid one enormous global stylesheet **and** avoid hundreds of tiny files without organisational value.

**Keep CSS out of JSX and templates:**
- Do not embed static presentation rules via inline `style={{ ... }}` objects in JSX (gradients, shadows, `env(safe-area-inset-*)`, typography, spacing). Inline styles outrank stylesheets, cannot express media queries or interactive pseudo-classes, and bloat rendered markup.
- Reserve inline `style` strictly for genuinely dynamic runtime values (e.g. a computed progress width or pointer coordinates).
- Place component-specific styling in colocated stylesheets or CSS Modules (`Component.module.css`) that consume design tokens, rather than piling complex arbitrary CSS expressions into JSX class strings.

Naming: `PascalCase` components, `camelCase` variables/functions, `SCREAMING_SNAKE` constants, `kebab-case` CSS classes, `is`/`has` boolean prefixes, `handle` event handler prefixes. Be consistent with singular/plural.

**CSS complexity — prefer:**
- Simple, class-based, low-specificity selectors over deeply nested DOM-dependent ones.
- Deliberate `z-index` in a documented scale; understand stacking contexts.
- Content-driven heights over fixed heights.
- Simple reuse over repeated overrides.

**When a declaration seems to need `!important` or heavy nesting, look for a specificity or structure problem first.** `!important` and absolute positioning are legitimate but should be rare and intentional.

---

## 5. Semantics and accessibility

**Use native HTML semantics before reaching for ARIA.** Choose elements by meaning: `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<form>` for structure; `<button>` for actions; `<a>` for navigation. Never use a clickable `<div>` where a native interactive element exists.

Accessibility follows naturally from semantics, but also verify:
- Inputs have accessible labels; informative images have meaningful alt text.
- Colour contrast passes WCAG AA; state is **never** communicated by colour alone.
- Keyboard navigation works with visible focus indicators.
- Touch targets are at least ~44 × 44 CSS px.
- `prefers-reduced-motion` is respected.
- **ARIA is used only when native semantics are genuinely insufficient** — incorrect ARIA is worse than no ARIA.

---

## 6. Responsive behaviour

Responsiveness is part of the implementation, not a final adjustment. Use Flexbox and Grid for layout, `rem` for typography and spacing, `min()`/`max()`/`clamp()` for fluid constraints, media queries for structural change, and container queries when a component's layout depends on its own container rather than the viewport.

Avoid fixed widths that cause overflow. Test intermediate viewport sizes. Do not assume every component needs the same breakpoints. For detailed responsive guidance, follow the `responsive-web-design` skill.

---

## 7. State management

Distinguish state types — they have different lifetimes and appropriate homes:

| Type | Example | Typical home |
|---|---|---|
| Local UI state | Dropdown visibility | Component |
| Form state | Input values | Form component |
| Application state | Shopping cart | Store/context |
| Server state | Retrieved products | Data layer with caching |
| URL state | Search query, filters | Router |

- Keep state as close to its use as practical; lift only when sharing requires it.
- Avoid unnecessary global state; avoid derived state that duplicates a computable value.
- Separate server state from transient UI state — they have different caching, invalidation, and loading semantics.
- Avoid direct DOM manipulation when a declarative alternative exists.

---

## 8. Application states

Every data-driven component should handle five states, not just "success":

1. **Initial** — nothing fetched yet.
2. **Loading** — fetch in flight; show meaningful feedback (skeletons, spinners, or progressive content — not a blank screen).
3. **Success** — data present.
4. **Empty** — request succeeded but returned nothing; distinguish from loading and from error.
5. **Error** — request failed; show the error near the relevant content, preserve user input, and offer recovery.

Disable actions during processing to prevent duplicate submissions. Never leave a failed operation visually indistinguishable from one that never happened.

---

## 9. Performance

- Optimise image sizes and formats; lazy-load off-screen images.
- Avoid unnecessarily large dependencies; split code only where it meaningfully reduces initial load.
- Avoid unnecessary re-renders; use CSS for simple visual transitions; avoid expensive layout recalculations.

**Measure before optimising.** Premature memoisation, virtualisation, and code-splitting introduce complexity that often costs more than it saves. Start simple, profile real bottlenecks, then optimise the specific thing that is slow.

---

**Guiding principle:** write UI code as a system, not as a collection of screens. Centralise shared decisions, isolate responsibilities, reuse meaningful components, and keep implementation complexity proportional to the application's needs.
