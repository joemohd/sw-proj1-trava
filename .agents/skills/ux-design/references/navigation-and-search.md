# Navigation, Wayfinding & Search / Filtering

## 1. Global Header & Wayfinding

```
Desktop Header Architecture:
┌─────────────────────────────────────────────────────────────────────────┐
│ [Brand Wordmark]      [Primary 1] [Primary 2] [Primary 3]   [Search / ⌘K] │
└─────────────────────────────────────────────────────────────────────────┘
  Primacy (Home)        Core Pillars (4–6 max, Miller's Law)  Utility / Recency
```

- **Spatial Mapping (Jakob's Law, Serial Position Effect):**
  - Top-left: **Brand Wordmark** linking to home (primacy).
  - Center-left: **4–6 primary pillars max** (Miller's Law, Hick's Law). Consolidate granular topics under broader categories.
  - Far top-right: **Search (`Cmd+K`)** and account/utility triggers (recency).
- **Active State Signifiers (Nielsen #1, WCAG 1.4.1):** Declare the active section with a `1.5px` baseline stroke or weight shift—never a subtle color shift alone.
- **Smart-Hide Scroll Behavior (Cognitive Load, Nielsen #3):** On reading-heavy pages, avoid tall permanently fixed headers that consume `10–15%` of the viewport. Translate out on scroll-down (`translateY(-100%)`) and reveal smoothly (`200ms ease-out`) on scroll-up.

### Contextual Wayfinding
- **Breadcrumbs (Nielsen #2 & #6, Norman Constraints):** Place directly above the page title (`Parent / Section / Current Page`). Ancestors look clickable (`cursor: pointer`, hover underline); the final active leaf node is **inert text** with `aria-current="page"`.
- **Section Sub-Navigation (Gestalt Proximity):** Place local tabs/TOC closer to the body canvas than the global header (secondary pill bar below hero or sticky left rail) to clarify local scope.

### Deep Retrieval & Overflow
- **No Desktop Hamburger Menus (Norman Visibility, Nielsen #6):** Never hide 4–5 primary links behind a hamburger icon on desktop. Use a slide-over drawer only on narrow mobile viewports (`<768px`), with a clearly labeled trigger (`"Menu"` or icon + text).
- **Command Palette (`Cmd+K` / `/`) (Shneiderman #2, Doherty Threshold):** Give keyboard/power users a modal quick-jumper searching pages, items, and commands in `<400ms`.

### Footer (Anchor & Sitemap)
- **Role (Peak-End Rule, Fogg `B = MAP`):** Readers reaching the bottom have high intent to explore further or subscribe. Organize expanded sitemap links into chunked thematic columns (Miller's Law) with clear subheadings, plus legal, accessibility, and utility links.

---

## 2. Search Interface & Autocomplete

```
Query Lifecycle:
Idle (Signifier) ──> Focused (Recent/Curated) ──> Keystroke (150–250ms Debounce) ──> Results + Scope
```

- **Explicit Search Input (Norman Signifiers, Jakob's Law):** When search is a primary discovery path, render a visible enclosed input box rather than hiding it behind a lone icon. Auto-focus and expand when triggered via click or `Cmd+K` / `/`.
- **Empty-Focus Suggestions (Nielsen #6):** Populate newly focused empty search inputs with recent searches or curated top categories to eliminate blank-canvas recall load.
- **Debounced Typeahead (Doherty Threshold):** Debounce keystrokes by `150–250ms` and return suggestions within `400ms`.
- **Tolerant Matching (Postel's Law):** Handle typos, plurals, hyphens, extra spaces, and synonyms gracefully.
- **Substring Highlighting (Gestalt Figure–Ground):** Bold the matched substring and keep the predicted suffix normal weight.
- **Zero-Result Recovery (Nielsen #9, Peak-End Rule):** Never show a dead-end `"0 Results"`. Restate the query (*"No results matching 'X'"*), offer spelling corrections, suggest broader categories, or offer one-click filter relaxation.

---

## 3. Filter Systems & Faceting

```
Facet Count:   1–4 Facets            5–10 Facets            10+ Facets / Deep Taxonomy
UI Pattern:    Horizontal Pill Bar   Collapsible Sidebar    Slide-Over Filter Drawer
Behavior:      Instant Toggle        Inline Multi-Select    Batch "Show N Results" Apply
```

- **Progressive Disclosure (Hick's Law, Rams):**
  - `1–4` facets → Horizontal pill bar above results.
  - `5–10` facets → Collapsible vertical sidebar grouped by proximity.
  - `10+` facets or mobile → Slide-over filter drawer keeping the canvas clean.
- **Live vs. Batch Application (Nielsen #1):**
  - Use **live filtering** (`<200ms` inline DOM update, no page reload) for fast/cached datasets.
  - Use **batch apply** when queries are expensive or on mobile; update a live result counter on the apply button (e.g., `"Show 14 Results"`).
- **Active Filter Chips (Nielsen #1 & #3, Shneiderman #6):** Always surface active filters as removable chips directly above the results list (`×` hit target `>= 24×24px`) alongside a single-click **"Clear All"** action.
- **Facet Counts & Zero-Count Constraints (Norman Constraints, Nielsen #5, Miller's Law):** Show live item counts per option; disable (`aria-disabled="true"`) or hide options that would yield `0` results. For facets with `>7` options, show the top `5` with a `"View all (N) ↓"` toggle or inline micro-search.

---

## Navigation & Search Reference Matrix

| Component | Implementation Pattern | Framework Justification |
| --- | --- | --- |
| **Global Header** | Wordmark left, `4–6` pillars, `Cmd+K` right; smart-hide on long reads | Jakob's Law, Serial Position, Miller's Law |
| **Breadcrumbs** | Above title; clickable ancestors + inert leaf with `aria-current="page"` | Nielsen *System Status (#1)*, Norman *Constraints* |
| **Search & Typeahead** | Visible input, `150–250ms` debounce, bold match, recent history | Doherty Threshold, Nielsen *Recognition (#6)* |
| **Zero-State Search** | Restate query + spelling/category recovery + loosen filters | Nielsen *Recovery (#9)*, Postel's Law, Peak-End |
| **Active Filter Chips** | Visible tags above results with `×` (`>= 24px`) + `"Clear All"` | Nielsen *System Status (#1)*, Shneiderman *Reversal* |
| **Facet Density** | Live counts, disable zero-result options, truncate `>7` to top 5 | Norman *Constraints*, Miller's Law, Hick's Law |
