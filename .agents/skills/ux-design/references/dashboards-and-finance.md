# Dashboards, Data Visualization & Financial Documents

## 1. Dashboard Architecture & Data Visualization

```
Dashboard Viewport Hierarchy:
Top:         Global Scope & Timeframe Selector (Propagates downward)
Upper Tier:  3–5 Primary KPI Anchors with Comparative Deltas (Miller's Law)
Mid Tier:    Temporal Trends & Comparative Charts (Hero Visualizations)
Lower Tier:  Operational Tables & Detailed Breakdowns
```

### Layout & Cognitive Restraint
- **3-Second Health Scan (Serial Position Effect):** Place primary health indicators in the upper-left quadrant (primacy) and operational logs/tables toward the bottom or right.
- **Open Gutters Over Caged Boxes (Gestalt Proximity, Rams):** Avoid cramped, heavy-bordered card grids. Group metrics with generous whitespace (`gap: 32px`) and subtle `1px` hairlines; keep each label tightly bound to its value (`margin-bottom: 4px`).
- **KPI Cap (Miller's Law):** Limit top-level KPIs to **3–5 core metrics**; place secondary metrics in tabs or drill-downs. Strip decorative gradients, drop shadows, and non-semantic icons.

### Charts, Semantics & Context
- **Data-Ink Maximization (Gestalt Figure–Ground):** Data lines/bars are the crisp figure; axes and gridlines recede (`rgba(0,0,0,0.05)` or omitted). Avoid heavy solid fills under area charts—use `1.5px` strokes with transparent or `~2%` wash fills.
- **Restrained Semantic Color (WCAG 1.4.1):** Use neutrals for baseline volumes; reserve saturated color strictly for semantics (growth, caution, alert) and **always pair with directional indicators** (`+12.4% ↑`, `-3.2% ↓`).
- **Comparative Baselines (Nielsen #2, Gestalt Connectedness):** Raw totals lack meaning without context—dock an explicit comparator directly beside/below every KPI (e.g., *"vs. prior 30 days"*, *"vs. budget"*).

### Timeframe Scope & Scrubbing Micro-Interactions
- **Date Presets (Hick's Law, Jakob's Law):** Place global date/scope controls at top-right. Offer `3–4` preset pills (*7D*, *30D*, *QTD*, *YTD*) with *"Custom Range…"* in secondary disclosure.
- **Scope Loading (Nielsen #1, Doherty Threshold):** Never blank the screen with full-page spinners when changing scope. Use geometry-matched skeletons (`CLS = 0`) or show cached data with an inline *"Updating…"* badge if `>400ms`.
- **Full-Slice Chart Scrubbing (Fitts's Law, Shneiderman #3, Gestalt Common Fate):** Trigger hover across the entire vertical column slice (infinite Y-axis hit target) rather than tiny data points. Render a vertical scrub hairline, a floating tooltip showing exact timestamp + value + delta (**Nielsen #6**), and synchronize the scrub line across stacked timelines.

---

## 2. Financial Documents (Invoices, Receipts & Budgets)

```
Financial Scaffolding:
Header / Meta   (Document #, Date, Parties, High-Contrast Status Badge)
───────────────────────────────────────────────────────────────────────
Line-Item Ledger (Description [left] | Qty [right] | Rate [right] | Total [right])
───────────────────────────────────────────────────────────────────────
Summary Block   (Subtotal -> Discounts (-) -> Taxes/Fees (+) [itemized])
═══════════════════════════════════════════════════════════════════════
Grand Total     (Maximum Typographic Contrast)
```

### Precision, Math Flow & Grouping
- **Tabular Right-Alignment (Norman Mapping, Gestalt Continuity):** Text left-aligned; quantities, rates, and monetary figures strictly right-aligned with `font-variant-numeric: tabular-nums`. Use `1px` hairlines for headers/subtotals and a double-rule or bold rule for the Grand Total—no zebra stripes.
- **Arithmetic Order (Norman Conceptual Model, Rams Honest):** Always stack summaries in exact arithmetic order: `Subtotal → Discounts (−) → Taxes/Surcharges (+) → Grand Total`. Mark deductions with an explicit leading minus sign (`-$25.00`) plus tonal cue (**WCAG 1.4.1**). Itemize tax/fee rates inline (e.g., *"VAT (20%)"*).
- **Categorical Grouping for Budgets (Miller's Law):** Group `30+` line items into `3–5` collapsible categories with section subtotals.

### Status, Inputs & Print Ergonomics
- **Settlement Proof & Closure (Nielsen #1, Shneiderman #4, Peak-End Rule):** Display an unmistakable top-right status badge (*Paid*, *Pending Due…*, *Overdue*) and explicit payment proof on receipts (e.g., *"Billed to Visa ending in 4114 on Oct 24, 2026"* + confirmation code).
- **Liberal Budget Inputs (Postel's Law, Nielsen #5 & #9):** Accept values with or without currency symbols, commas, or decimals (`1200`, `1,200`, `$1200.00`) and normalize on blur. If allocations exceed `100%`, disable submit (**Norman Constraints**) and show a non-blocking inline diagnostic above the baseline.
- **Utility Dock & `@media print` (Fitts's Law, WCAG Robust):** Group consumption utilities (*Download PDF*, *Print*, *Share*) separately from contractual/destructive actions (*Dispute*, *Edit PO*). Provide a clean `@media print` stylesheet: strip navigation/buttons, enforce `#000000` on `#FFFFFF`, and add `break-inside: avoid` on table rows.

---

## Dashboards & Finance Matrix

| Component | Implementation Pattern | Framework Justification |
| --- | --- | --- |
| **KPI Deck** | `3–5` primary metrics with explicit comparative deltas + directional arrows | Miller's Law, WCAG *1.4.1*, Nielsen *#2* |
| **Chart Scrubbing** | Vertical full-slice hit zone + synchronized crosshair across stacked charts | Fitts's Law, Gestalt *Common Fate* |
| **Ledger & Math** | Right-aligned `tabular-nums`; `Subtotal → Deductions → Taxes → Total` | Norman *Mapping*, Rams *Honest* |
| **Status & Closure** | Top-right status pill + payment source/confirmation code on receipts | Nielsen *#1*, Shneiderman *Closure (#4)* |
| **Print Styles** | `@media print` hides chrome, enforces pure black text, prevents mid-row breaks | Universal Usability, WCAG *Robust* |
