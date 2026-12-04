---
name: ux-design
description: >-
  General-purpose UX design and interaction engineering skill grounded in classic usability
  heuristics, behavioral laws, Gestalt perception, WCAG accessibility, and Dieter Rams' design
  principles. Use whenever designing, building, or reviewing user interfaces, flows, components,
  layouts, micro-interactions, forms, navigation, search, overlays, tables, dashboards, financial
  views, content/community feeds, reviews, booking/checkout flows, or timelines in any application.
---

# UX Design & Interaction Patterns

Apply evidence-based UX principles to make interfaces clear, fast, accessible, and low-friction across any web or app domain.

## How to Use This Skill

1. **Always apply** the [Universal UX Invariants](#universal-ux-invariants) and [Core Frameworks](#core-frameworks) below.
2. **Load only the relevant reference file(s)** from the [Pattern Reference Index](#pattern-reference-index) for the specific screen or component you are designing, implementing, or auditing. Do not load all references at once.
3. **Verify before finishing**: check every interactive element against target sizes, contrast, keyboard focus, non-color signifiers, latency thresholds, and error recovery.

---

## Pattern Reference Index

Read the matching reference file(s) before designing or implementing a component:

| If you are working on… | Read this reference |
| --- | --- |
| Buttons, hover/active/pending states, undo, empty states, skeleton loaders | [buttons-and-states.md](./references/buttons-and-states.md) |
| Forms, field layout, validation pacing, inputs, radios, checkboxes, selects, toggles | [forms.md](./references/forms.md) |
| Global headers, breadcrumbs, sub-nav, drawers, `Cmd+K`, footers, search, autocomplete, filters/facets | [navigation-and-search.md](./references/navigation-and-search.md) |
| Modals, slide-over drawers/sheets, tooltips, popovers, toasts/snackbars, scrims, focus traps | [overlays.md](./references/overlays.md) |
| Content/action cards, stretched links, data tables, sorting, master-detail inspection, pagination | [cards-and-tables.md](./references/cards-and-tables.md) |
| KPI dashboards, charts, scrubbing, date scopes, invoices, receipts, ledgers, budgets, print styles | [dashboards-and-finance.md](./references/dashboards-and-finance.md) |
| Long-form articles, reading progress, likes/bookmarks/share, threaded comments, ratings, reviews, replies | [content-and-community.md](./references/content-and-community.md) |
| Structured route/stay/slot search, multi-action result cards, timed holds, checkout, timelines, drag reorder | [booking-and-schedules.md](./references/booking-and-schedules.md) |

---

## Universal UX Invariants

Apply these non-negotiable rules to every UI regardless of domain or visual theme:

- **Hit targets (Fitts's Law & WCAG Operable):** Interactive targets should be at least `44×44px` (`24×24px` hard minimum per WCAG 2.2), using invisible padding when visual typography is compact. Maintain `cursor: pointer` on clickable elements.
- **Contrast & non-color signifiers (WCAG Perceivable 1.4.1):** Maintain `>= 4.5:1` contrast for text and `>= 3:1` for UI boundaries/controls. Never convey state, trajectory, errors, or active tabs by color alone—always pair with text, icon, directional arrow (`↑`/`↓`), or weight/stroke change.
- **Keyboard & focus (WCAG Operable & Robust):** Every interactive control must be keyboard reachable with a visible `:focus-visible` ring (`2px solid`, `2px` offset, never clipped by `overflow: hidden`). Overlays must trap focus (`aria-modal="true"` / `<dialog>`), close on `Escape`, and return focus to the trigger.
- **Timing & perceived speed (Doherty Threshold):**
  - **Active click compression:** `50ms` ease-out (`scale(0.98)` or `translateY(1px)`).
  - **Optimistic UI (toggles, likes, votes):** Update visual state in `<50ms`; revert with an error toast on failure.
  - **Loading indicators & skeletons:** Suppress spinners/skeletons for `<400ms` responses; above `400ms`, lock button/card dimensions (`CLS = 0`) and show inline progress or geometry-matched skeletons.
  - **Tooltip hover delay:** `300–400ms` to open, `<100ms` to dismiss.
- **Numbers & alignment:** Left-align text; strictly right-align numeric/currency columns with `font-variant-numeric: tabular-nums`.
- **Reversibility over interruption:** Prefer immediate execution + a `4–6s` non-blocking **Undo** toast over blocking "Are you sure?" modals; reserve modals strictly for irreversible/destructive or critical decisions.
- **Liberal input, clear recovery (Postel's Law & Nielsen #9):** Normalize user input formats (spaces, symbols, casing, typos) rather than rejecting them. Validate forms on `blur` or submit (never on every keystroke) and provide plain-language recovery copy next to the field.
- **Motion restraint:** Honor `@media (prefers-reduced-motion: reduce)` by disabling shimmer, lift, and slide animations.

---

## Core Frameworks

Use these frameworks to justify design trade-offs and audit usability:

### 1. Usability Heuristics & Golden Rules
- **Nielsen's 10 Heuristics:** (1) Visibility of system status, (2) Match between system and real world, (3) User control and freedom, (4) Consistency and standards, (5) Error prevention, (6) Recognition rather than recall, (7) Flexibility and efficiency of use, (8) Aesthetic and minimalist design, (9) Help users recognize, diagnose, and recover from errors, (10) Help and documentation.
- **Shneiderman's 8 Golden Rules:** (1) Strive for consistency, (2) Seek universal usability, (3) Offer informative feedback, (4) Design dialogs to yield closure, (5) Prevent errors, (6) Permit easy reversal of actions, (7) Keep users in control, (8) Reduce short-term memory load.

### 2. Interaction Mechanics (Don Norman)
- **Visibility:** Critical actions and states are immediately observable.
- **Feedback:** Immediate, clear confirmation of what occurred.
- **Affordance & Signifiers:** Perceived use cues + explicit visual indicators (borders, labels, icons) showing where and how to act.
- **Mapping:** Spatial/conceptual alignment between a control and its effect.
- **Constraints:** Limits that prevent invalid actions (disabled bounds, bounded steppers, native input types).
- **Conceptual Model & Consistency:** Predictable behavior matching how users think the system works.

### 3. Visual Perception (Gestalt Principles)
- **Proximity:** Closer elements are perceived as related (internal padding > internal gaps; label closer to its input than previous field).
- **Similarity:** Shared visual traits (shape, size, color) signal shared function.
- **Figure–Ground:** Focal content/overlays separate cleanly from the background canvas.
- **Continuity & Connectedness:** Eyes follow unbroken axes (right-aligned decimals, single-column forms, vertical timeline spines, left reply borders).
- **Common Region:** Shared boundaries (hairlines, subtle surface tints) group heterogeneous elements into one unit.
- **Closure, Prägnanz & Common Fate:** Minds complete simple shapes (skeletons match real layout) and group elements moving together (synchronized chart scrubbing).

### 4. Behavioral & Cognitive Laws
- **Fitts's Law:** Target acquisition time drops as target size grows and distance shrinks.
- **Hick's Law:** Decision time grows with the number and complexity of choices (expose 2–4 options inline; use presets; progressively disclose deep sets).
- **Jakob's Law:** Users expect standard conventions (logo → home, `Cmd+K` → search, round radios, square checkboxes, `cursor: pointer`).
- **Miller's Law:** Working memory holds ~`7 ± 2` chunks (cap top nav at 4–6, KPIs at 3–5, card chunks at 3–4, table columns at 5–7, form steps at 5–7 fields).
- **Aesthetic-Usability Effect:** Visually refined, tight interactions are perceived as faster and easier to use.
- **Tesler's Law:** Inherent complexity cannot be deleted—absorb it in software or move details to drawers/progressive disclosure.
- **Peak-End Rule & Serial Position Effect:** Experiences are judged by their peak and ending (confirmations, receipts, footers, empty states); users best recall first (primacy) and last (recency) items.
- **Postel's Law:** Be liberal in what you accept from users, conservative in what you output.
- **Doherty Threshold:** Keep feedback under `400ms` to maintain flow.
- **Fogg Behavior Model (`B = MAP`):** Behavior happens when Motivation, Ability, and a Prompt align—lower friction and place prompts where motivation peaks.
- **Cognitive Load Theory:** Eliminate extraneous UI noise so working memory stays on the user's task.

### 5. Accessibility & Craft
- **WCAG (POUR):** **Perceivable** (contrast, alt text, non-color cues), **Operable** (keyboard, hit targets, reduced motion), **Understandable** (plain copy, predictable controls), **Robust** (semantic HTML, ARIA states, print/AT support).
- **Dieter Rams' 10 Principles:** Innovative, useful, aesthetic, understandable, unobtrusive, honest (never disguise interactive controls or hide fees), long-lasting, thorough down to the last detail, sustainable, and *as little design as possible*.
