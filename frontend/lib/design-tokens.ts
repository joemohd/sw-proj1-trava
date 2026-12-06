/**
 * Interaction timing and domain invariants matching styles/tokens.css
 * and Trava's functional specification.
 */
export const DESIGN_TOKENS = {
  /** Hover delay before showing a tooltip to avoid cursor-scrub clutter (WCAG 1.4.13). */
  TOOLTIP_DELAY_MS: 350,
  /** Grace period when moving pointer between trigger and tooltip. */
  TOOLTIP_HIDE_DELAY_MS: 60,
  /** Doherty threshold: never flash a spinner for operations faster than 400ms. */
  DOHERTY_THRESHOLD_MS: 400,
  /** Default toast visibility duration for passive feedback. */
  TOAST_DURATION_MS: 2400,
  /** Extended toast visibility duration when an Undo action is offered. */
  TOAST_UNDO_DURATION_MS: 5000,
  /** Flight & hotel inventory hold duration (10 minutes). */
  HOLD_DURATION_SECONDS: 600,
  /** Warning threshold for inventory hold countdown (< 2 minutes). */
  HOLD_WARNING_SECONDS: 120,
  /** Default pagination page size (GEN-05). */
  DEFAULT_PAGE_SIZE: 10,
  /** Cooldown before allowing another verification email resend. */
  RESEND_COOLDOWN_SECONDS: 60,
  /** Route-level opacity transition durations matching styles/tokens.css. */
  PAGE_TRANSITION_MS: 320,
  PANEL_TRANSITION_MS: 280,
  /** Calm editorial easing curve matching `--ease-calm` in styles/tokens.css. */
  EASE_CALM: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;
