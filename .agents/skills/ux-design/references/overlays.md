# Overlays: Modals, Drawers, Tooltips, Popovers & Toasts

## 1. System-Wide Overlay Mechanics

```
Z-Index Hierarchy:
Base Page (z: 0) ──> Backdrop Scrim (z: 10) ──> Overlay Surface (z: 20) ──> Transient (z: 30)
(Page Context)       (Focus Separation)         (Modal / Drawer)            (Tooltip / Toast)
```

- **Figure–Ground Scrim (Gestalt):** Use a restrained neutral scrim with subtle blur (e.g., `backdrop-filter: blur(4px); background: rgba(0, 0, 0, 0.25)` or light wash) to recede background noise without harsh disorientation.
- **Multiple Escape Hatches (Nielsen #3, Shneiderman #6):** Every non-blocking/non-mandatory overlay must support:
  1. A visible close button (Signifier).
  2. Pressing `Escape` (WCAG Operable).
  3. Clicking outside on the backdrop scrim (Spatial Mapping).
- **Focus Management (WCAG Operable & Robust):**
  - Move keyboard focus into the overlay immediately on open.
  - Lock Tab cycling inside via a **Focus Trap** (`aria-modal="true"` or native `<dialog>`).
  - On close, restore focus to the exact trigger element that opened it, preserving scroll position.

---

## 2. Overlay Archetypes

### Modal Dialogs (High Interruption)
- **When to use (Shneiderman #4, Nielsen #5, Rams):** Strictly for critical decisions, destructive confirmations, or isolated single-step tasks that yield clear closure. Never use modals for marketing popups, passive notices, or multi-step nested flows.
- **Minimal Decision Space (Hick's Law):** Present one primary action and one secondary cancel action.

### Drawers / Sheets (Contextual Deep Dives)
- **Spatial Continuity (Norman Mapping, Gestalt Common Region):** Slide in from a viewport edge (right on desktop, bottom on mobile) so the user keeps awareness of the parent page.
- **Complexity Absorption (Tesler's Law):** Ideal for inspecting table row details, editing rich records, multi-tier filter panels, or long reference notes that would cramp a modal.

### Tooltips (Micro-Context on Hover/Focus)
- **Auxiliary Clarification Only (Nielsen #6, WCAG 1.4.13):** Use strictly to label icon-only buttons or explain abbreviations. Never hide essential instructions, errors, or mobile-only info inside a tooltip.
- **Pacing (Doherty Threshold):** Delay `300–400ms` before showing (prevents pass-through flicker); dismiss in `<100ms` on leave.
- **WCAG 1.4.13 Compliance:** Must be dismissible via `Escape` without moving the pointer, and remain open when the pointer moves onto the tooltip itself.

### Popovers & Anchored Menus
- **Local Docking (Gestalt Proximity & Connectedness, Fitts's Law):** Anchor directly to the trigger control so motor distance to the first option is minimal.
- **Keyboard Conventions (Jakob's Law):** `Down Arrow` enters the list, `Enter` selects, `Escape` closes and returns focus to the trigger.

### Toasts / Snackbars (Passive Non-Blocking Feedback)
- **Silent Closure & Undo (Nielsen #1, Shneiderman #3 & #6, Peak-End Rule):** Confirm background completions (*"Draft saved"*, *"Link copied"*) and host `4–6s` non-blocking **"Undo"** actions.
- **Peripheral Placement (Cognitive Load):** Anchor to a corner (bottom-left/right) or unobtrusive top-center; never cover primary content or active navigation. Do not put critical blocking errors that require user correction inside auto-dismissing toasts.

---

## Overlay Decision Matrix

| Overlay Type | Cognitive Intrusion | Ideal Use Case | Key Anti-Pattern to Avoid |
| --- | --- | --- | --- |
| **Modal** | **High** (blocks page) | Destructive confirmations, single isolated critical task | Passive notices, multi-step nested workflows (*Rams: Unobtrusive*) |
| **Drawer / Sheet** | **Medium** (preserves context) | Complex filters, record inspection, secondary editing | Simple Yes/No confirmations (*Hick's Law*) |
| **Popover** | **Low** (anchored locally) | Overflow action menus, compact inline pickers | Long prose, detached positioning (*Gestalt Proximity*) |
| **Tooltip** | **Very Low** (transient) | Labeling icon-only buttons or acronyms | Hiding required form rules or essential copy (*WCAG 1.4.13*) |
| **Toast** | **Minimal** (auto-dismiss) | `"Saved"`, `"Copied"`, `4–6s` non-blocking Undo | Critical errors requiring user diagnosis/action (*Nielsen #9*) |
