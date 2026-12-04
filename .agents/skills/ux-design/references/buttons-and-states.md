# Buttons, Empty States & Skeleton Loaders

## 1. Buttons & Action Lifecycle

```
State:  Idle ───────> Hover / Focus ────────> Active (Click) ─────> Pending / Closure
Visual: Rest State    Tonal Shift + Cursor    Optical Depression    Inline Status / Undo
```

### Pre-Interaction: Signifiers Without Clutter
- **Clear Signifiers (Norman & Gestalt Common Region):** Flat screens have no physical push affordance. Never disguise a button as static body text—provide a background fill, enclosing border, or distinct padding so it separates cleanly from prose.
- **Target Size (Fitts's Law & WCAG Operable):** Keep the clickable bounding box at least `44×44px` (`24×24px` WCAG 2.2 minimum) via invisible padding even when the visible label is compact typography.
- **Contrast (WCAG Perceivable & Figure–Ground):** Minimum `3:1` for button boundaries against the canvas and `4.5:1` for label text.

### Hover, Focus & Active Compression
- **Instant Hover/Focus Feedback (Nielsen #1, Shneiderman #3):** Fire immediately on `:hover` and `:focus-visible`. Use a subtle `4–8%` optical tint shift or `0.5px` apparent border weight gain (inset shadow) rather than heavy shadows.
- **Pointer & Keyboard Conventions (Jakob's Law, WCAG Operable):** Always keep `cursor: pointer`. Pair keyboard focus with a `2px solid` `:focus-visible` ring offset by `2px`.
- **Tactile Active State (Norman Mapping & Aesthetic-Usability):** Simulate mechanical compression with `transform: scale(0.98)` or `translateY(1px)` on `:active`, using `transition: transform 50ms ease-out`. Depress symmetrically without text blur or sibling reflow.

### Latency & Execution (Doherty Threshold `<400ms`)
- **Sub-400ms responses:** Do not flash a spinner—it causes visual flicker and extraneous load.
- **Above 400ms (Tesler's Law):** Smoothly swap label text or show an inline indeterminate indicator (e.g., `"Publish"` → `"Publishing…"`). **Lock `width` and `height`** during pending states to prevent layout shift.
- **Prevent Double-Submits (Norman Constraints, Nielsen #5):** Immediately disable duplicate triggers (`aria-disabled="true"` or pointer throttling) upon click.

### Post-Action Closure & Reversibility
- **Definitive Closure (Shneiderman #4, Peak-End Rule):** Transition cleanly from pending to a clear success state or back to idle.
- **Undo Over Confirmation Modals (Shneiderman #6, Nielsen #3):** Avoid blocking `"Are you sure?"` modals for routine/reversible actions. Execute immediately and offer a `4–6s` timed **Undo** inline or in a non-blocking toast.

---

## 2. Empty States (Zero-Data & First-Run)

```
Empty State Anatomy:
         —                     (Restrained typographic mark, not generic clip-art)
   No saved items yet          (Plain-language diagnosis of current state)
   Create a new entry or import an existing template to get started.
     [ Create item ]           (Single primary CTA — Fogg Behavior Model)
```

- **Actionable Guidance (Fogg Behavior Model `B = MAP`, Nielsen #9):** Never leave a dead-end `"No items"` string. Pair a clear diagnosis, one sentence of context, and **one** high-contrast primary prompt inside a subtle dashed hairline region (**Gestalt Common Region**).
- **Visual Restraint (Dieter Rams):** Skip oversized decorative illustrations; keep empty states calm and instructional.

---

## 3. Skeleton Loaders & Layout Stability

- **Exact Dimensional Parity (Gestalt Closure, Zero CLS):** Mirror the exact outer dimensions, padding, and internal block slots of the real content so live data fades in with **zero layout shift** (never jumping buttons under the cursor).
- **Timing Threshold (Doherty Threshold):** Suppress skeletons for cached or `<400ms` transitions; show them only when latency crosses `400ms`.
- **Reduced Motion (WCAG Perceivable & Operable):** Use a slow, quiet surface shimmer (`~1.8s ease-in-out`) and switch to static blocks under `@media (prefers-reduced-motion: reduce)`.

---

## Quick Reference Matrix

| Element | Implementation Pattern | Framework Justification |
| --- | --- | --- |
| **Button Hitbox** | `>= 44×44px` (`24px` min), `cursor: pointer`, `2px` offset `:focus-visible` | Fitts's Law, Jakob's Law, WCAG *Operable* |
| **Active Press** | `scale(0.98)` or `translateY(1px)`, `50ms ease-out`, zero reflow | Norman *Mapping*, Aesthetic-Usability |
| **Async Button** | Suppress spinner `<400ms`; dimension-locked pending text `>400ms`; disable re-clicks | Doherty Threshold, Nielsen *Error Prevention (#5)* |
| **Empty State** | Typographic mark + plain diagnosis + 1 primary CTA | Fogg Behavior Model, Rams *Unobtrusive* |
| **Skeletons** | Identical height/padding/slots (`CLS = 0`), suppressed `<400ms`, static on reduced motion | Gestalt *Closure*, Doherty Threshold, WCAG |
