# Booking, Checkout Flows & Schedules / Timelines

## 1. Structured Search, Result Cards & Timed Checkout

```
Unified Structured Search Bar:
[Mode A | Mode B]
┌──────────────────┬──────────────────┬──────────────────┬────────────────────┬──────────┐
│ Origin      [⇄]  │ Destination      │ Date Window      │ Guests / Tier ▾    │  Search  │
└──────────────────┴──────────────────┴──────────────────┴────────────────────┴──────────┘
```

### Structured Search Bar
- **Direct Manipulation & Swap (Norman Mapping, Shneiderman #7, Fitts's Law):** For paired spatial/origin-destination queries, dock a single-click `⇄` swap control directly between the two fields.
- **Bounded Stepper Popovers (Nielsen #5, Hick's Law):** Never make users type structured parameters (e.g., `"2 Adults · Business"`) into free text. Anchor a local popover with bounded `+`/`−` steppers (`min`/`max`) and a segmented tier/option selector.
- **Seamless Mode Switching (Gestalt Common Region):** Switching search modes smoothly shows/hides irrelevant fields and updates labels without shifting scroll position or wiping entered dates.

### Multi-Action Result Cards
- **Grounded Hover (Norman Signifiers, Rams Honest):** Comparison result cards contain distinct internal actions (*Select*, *View options*, *Policies*). Never lift the entire card (`translateY(-2px)`) on hover—that falsely implies the whole surface is a single button. Use a subtle border-contrast shift only for visual scanning.
- **Real-World Timezones (Nielsen #2):** Store timestamps in UTC, but display departure/arrival or venue times in **local time** with explicit timezone/location labels and `+1` day offsets where applicable.
- **Inline Policy Disclosure (Cognitive Load):** Show the top `2` decision-critical policies inline (e.g., allowance, cancellation window) and stow full terms in an inline `<details>` disclosure on the card instead of forcing modal detours.

### Timed Inventory Holds & Checkout Closure
```
Hold Lifecycle:
Normal (e.g. 10:00–02:01) ──> Calm Warning (02:00–00:01) ──> Expired (00:00)
Neutral Accent                Muted Amber + Explicit Copy     Disabled CTA + "Re-check availability"
```
- **Calm Urgency (Rams Unobtrusive & Honest, WCAG 1.4.1):** Render countdowns in steady `tabular-nums`—never flash, pulse, or fabricate scarcity. Below the warning threshold (e.g., `02:00`), transition calmly to warning tone paired with explicit copy (*"Hold expiring soon"*).
- **Graceful Expiry Recovery (Nielsen #9, Peak-End Rule):** At `00:00`, never redirect to the homepage or wipe entered form data. Disable the payment CTA, explain the hold expired, and provide a single-click **"Re-check availability"** button inside the banner.
- **Payment Trust & Closure (Shneiderman #4, Doherty Threshold):** Explicitly state how payment data is tokenized/secured. Lock the submit button's dimensions (`CLS = 0`), suppress spinners `<400ms`, and transition cleanly to a definitive confirmation state.

---

## 2. Schedules, Itineraries & Timelines

```
Timeline Architecture:
┌────────────────────────────────────────────────────────┐
│ 10:00 AM  •  [Icon] Activity / Event Title             │  <── Activity Node (Fixed Place)
│ Location  •  2.5 hrs allocated                         │
└────────────────────────────────────────────────────────┘
          │
          │ [Icon] Transit / Transfer (35 min)              <── Transit Vector (Motion Bridge)
          ↓
┌────────────────────────────────────────────────────────┐
│ 01:15 PM  •  [Icon] Next Activity                      │  <── Activity Node
└────────────────────────────────────────────────────────┘
```

### Nodes vs. Vectors & Fuzzy Time
- **Continuous Spine (Gestalt Continuity & Connectedness):** Bind chronological events along a continuous `1px` vertical spine.
- **Activities = Nodes, Transit = Vectors (Norman Mapping):** Render stationary activities as bounded cards (`1px` hairline or subtle tint), grouped into human-scale phases (*Morning*, *Afternoon*, *Evening* — **Miller's Law**). Render transit/transfers as slim, indented bridge segments directly on the spine emphasizing transfer duration rather than full cards.
- **Flexible Temporal Precision (Postel's Law, Nielsen #1):** Support exact times (`14:30–16:00`), fuzzy windows (`"Afternoon"`, `"~2 hrs"`), and unscheduled items in a floating `"Anytime"` bucket. Mark missing transit between distant locations with a quiet dotted gap (*"Transit not specified"*) rather than a hard error.
- **Conflict Detection (Nielsen #5):** Automatically flag impossible overlaps or insufficient buffers directly on the affected connector line (*"Overlap: Insufficient transit window"*).

### Neutral Icon Taxonomy & Drag Reordering
- **6–8 Abstract Archetypes (Hick's Law, Rams, WCAG Perceivable):** Limit user-defined categories to `6–8` broad archetypes with uniform sizing (`20×20px`), `1.5px` monochromatic strokes, a clean geometric fallback (circle/diamond) for uncategorized items, and always pair with visible text or `aria-label`.
- **Direct Manipulation & Reversibility (Fitts's Law, Shneiderman #6 & #7, Doherty Threshold):**
  - Reveal a discreet drag grip on hover and apply a subtle `2px` lift on grab.
  - Dynamically expand drop zones between items (`>40px`) during drag.
  - Recalculate transit durations and conflict warnings in `<200ms`.
  - Apply reorders immediately without confirmation modals and show a `5s` **Undo** toast (*"Schedule rearranged — Undo"*).

---

## Booking & Schedules Matrix

| Element | Implementation Pattern | Framework Justification |
| --- | --- | --- |
| **Structured Search** | Inline `⇄` swap + anchored bounded stepper popover + seamless mode switch | Norman *Mapping*, Nielsen *#5*, Hick's Law |
| **Result Card** | Grounded hover (no lift), local time labels, inline `<details>` policies | Rams *Honest*, Nielsen *#2*, Cognitive Load |
| **Inventory Hold** | Steady `tabular-nums`, 3-stage escalation, in-place `"Re-check"` recovery | Rams *Unobtrusive*, Nielsen *#9*, WCAG *1.4.1* |
| **Timeline Spine** | `1px` spine; activity cards vs. indented transit vectors; Morning/Afternoon/Evening | Gestalt *Continuity*, Norman *Mapping*, Miller |
| **Fuzzy Time & Conflicts** | Exact/fuzzy/floating slots; inline overlap warnings on connectors | Postel's Law, Nielsen *Error Prevention (#5)* |
| **Drag Reordering** | `>40px` dynamic drop zones, `<200ms` recalculation, `5s` Undo toast | Fitts's Law, Doherty Threshold, Shneiderman *#6* |
