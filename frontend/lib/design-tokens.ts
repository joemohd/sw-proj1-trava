/**
 * Script-only interaction timing and frontend defaults. Visual tokens live in
 * styles/tokens.css; booking deadlines come from the backend.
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
  /** Warning threshold for inventory hold countdown (< 2 minutes). */
  HOLD_WARNING_SECONDS: 120,
  /** Default pagination page size (GEN-05). */
  DEFAULT_PAGE_SIZE: 10,
  /** Cooldown before allowing another verification email resend. */
  RESEND_COOLDOWN_SECONDS: 60,
} as const;
