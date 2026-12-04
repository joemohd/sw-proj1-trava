# Surface Cards & Data Tables

## 1. Surface Cards

```
Containment Spectrum:
Whitespace Only ──> 1px Hairline Border ──> 2–3% Surface Tint ──> Subtle Elevation Shadow
(Pure Type Grid)    (Structured Unit)       (Modern Surface)      (Interactive Layer)
```

### Boundaries, Proximity & Grid Alignment
- **Restrained Separation (Gestalt Common Region & Figure–Ground, Rams):** Prefer `1px` hairline borders (e.g., `rgba(0,0,0,0.08)`) or a `2–3%` surface tint shift over heavy drop shadows so the frame dissolves behind the content.
- **Padding > Internal Gaps (Gestalt Proximity):** Inner card padding (`20–28px`) must strictly exceed internal element spacing (`8–12px`) so elements cohere inside the container.
- **Sibling Baseline Alignment:** Match image aspect ratios (`aspect-ratio: 16/9` or `3/2` with `object-fit: cover`) and block heights across grid rows. Avoid overlaying text directly onto arbitrary photos (high risk of failing `4.5:1` WCAG contrast); keep media and typography in distinct compartments.

### Clickability & The Stretched-Link Pattern
- **Single-Link Cards vs. Multi-Action Cards (Norman Signifiers, Rams Honest):**
  - If the **entire card** is a single link: use `cursor: pointer`, a subtle hover lift (`translateY(-2px)`, `150ms`), border/shadow deepening, or a micro-arrow shift (`→` `2px` right) / headline underline.
  - If the card contains **multiple distinct internal actions** (e.g., comparison/result cards): do **not** lift the entire card (dishonest signifier); keep it grounded with a subtle border-contrast shift only.
- **Stretched-Link Pattern (Fitts's Law, WCAG Robust):** Never wrap secondary buttons inside an `<a>` tag. Make the primary headline the canonical `<a class="stretched-link">` and expand its click area across the card with `::after`; elevate nested secondary buttons (e.g., Bookmark, Tag) via higher `z-index`.
- **Unclipped Focus Rings (WCAG Operable):** Ensure `:focus-visible` outlines (`outline: 2px solid; outline-offset: 2px`) wrap the card or headline cleanly without being clipped by `overflow: hidden`.

### Information Chunking
- **Cap at 3–4 Chunks (Miller's Law, Serial Position Effect):** (1) Kicker/category (primacy), (2) Primary title, (3) Optional 1–2 line excerpt, (4) Footer metadata/utility actions (recency).

---

## 2. Data Tables & Pagination

```
Table Anatomy:
Top Bar:  Status Filter Pills / Scope ────────────────── Result Count / Actions
Header:   [ID ↕]  [Name ↕]  [Category]  [Date (UTC) ↕]  [Status]  [Amount ↕]  [Action]
──────────────────────────────────────────────────────────────────────────────────────
Row:      ORD-842  Elena R.  Standard    2026-11-14      Active    $1,640.00   Inspect
──────────────────────────────────────────────────────────────────────────────────────
Footer:   Showing 11–20 of 84 results ────────────────── [Prev] [1] [2] [3] … [9] [Next]
```

### Tabular Restraint & Alignment
- **Text Left, Numbers Right (Norman Mapping, Gestalt Continuity):** Left-align text columns; strictly right-align numeric and currency columns with `font-variant-numeric: tabular-nums` so decimal axes align vertically.
- **Hairlines Only (Dieter Rams):** Eliminate zebra striping and vertical cell borders. Separate rows with `1px` horizontal hairlines and generous horizontal cell padding.
- **Sticky Context (Nielsen #6):** Keep `thead` sticky vertically and primary identifier columns (`tbody th`) sticky horizontally on wide tables.

### Sorting, Filtering & Empty Recovery
- **Accessible Sort Headers (Nielsen #1, WCAG Robust):** Put a native `<button>` inside each sortable `<th>`, update `aria-sort="ascending" | "descending" | "none"`, and display an explicit directional arrow (`↑`/`↓`) with weight/contrast shift.
- **Zero-Match Row (Nielsen #9):** When active filters match zero rows, render a full-width recovery row with a one-click **"Reset filters"** button instead of an empty header.

### Master-Detail & Responsive Adaptation
- **5–7 Scannable Columns + Slide-Over Drawer (Miller's Law, Tesler's Law):** Keep rows concise (`5–7` columns) and route row-level `"Inspect"` actions to a **right-side slide-over drawer** that preserves scroll position and table context.
- **Narrow Containers (`<600px`) (WCAG Operable):** Use `@container (width < 600px)` queries to stack rows into vertical cards with injected column labels (`::before`) instead of forcing horizontal scroll fights.

### Pagination Ergonomics
- **Hard Boundary Constraints (Norman Constraints):** Disable `Prev` on page 1 and `Next` on the last page (`disabled`, muted opacity, `cursor: not-allowed`).
- **Status & Hit Targets (Nielsen #1, Fitts's Law):** Pair controls with a `tabular-nums` range readout (`Showing 11–20 of 84 results`), mark the current page `aria-current="page"`, and size buttons `>= 36–44px` with `50ms` active press feedback.

---

## Cards & Tables Reference Matrix

| Element | Implementation Pattern | Framework Justification |
| --- | --- | --- |
| **Card Boundaries** | `1px` hairline or `2–3%` surface tint; inner padding (`20–28px`) > gaps (`8–12px`) | Gestalt *Common Region* & *Proximity* |
| **Card Hit Area** | Stretched-link `::after` on headline; higher `z-index` for nested actions | Fitts's Law, WCAG *Robust* |
| **Table Alignment** | Text left, numbers/currency right with `tabular-nums`; `1px` horizontal rules only | Norman *Mapping*, Rams *Minimalism* |
| **Sort & Inspect** | `<button>` in `<th>` + live `aria-sort` + `↑`/`↓`; `Inspect` opens side drawer | Nielsen *System Status*, Tesler's Law |
| **Responsive & Paging** | `@container (<600px)` stacked cards; hard-disabled bounds + range readout | WCAG *Operable*, Norman *Constraints* |
