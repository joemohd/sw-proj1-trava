import type { Stripe, StripeElementsOptions } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";

/**
 * Stripe.js loader for test-mode payments (PAY-01).
 * Only the publishable key lives in the browser; secret keys stay in the NestJS backend.
 */
const STRIPE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

let stripePromise: Promise<Stripe | null> | null = null;

/** Lazily loads Stripe.js once per page session. Returns null when no key is configured. */
export function getStripe(): Promise<Stripe | null> | null {
  if (!isStripeTestKey()) return null;
  stripePromise ??= loadStripe(STRIPE_PUBLISHABLE_KEY);
  return stripePromise;
}

export function isStripeTestKey(key: string = STRIPE_PUBLISHABLE_KEY): boolean {
  return key.startsWith("pk_test_");
}

/**
 * Stripe's iframe can't inherit custom properties from the page. Read the
 * active theme after mount and pass resolved values into its Appearance API.
 */
export function getElementsOptions(clientSecret: string): StripeElementsOptions {
  const bodyStyles = getComputedStyle(document.body);
  const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const token = (name: string) => bodyStyles.getPropertyValue(name).trim();
  const length = (name: string) => {
    const value = token(name);
    return value.endsWith("rem") ? `${Number.parseFloat(value) * rootFontSize}px` : value;
  };
  const accent = token("--accent");
  const text = token("--text-primary");
  const secondaryText = token("--text-secondary");
  const error = token("--status-error");
  const caption = length("--text-caption");
  const gridSpacing = length("--space-4");
  const focusOutline = `2px solid ${accent}`;

  return {
    clientSecret,
    appearance: {
      theme: "flat",
      variables: {
        fontFamily: token("--font-sans-fallback"),
        fontSizeBase: bodyStyles.fontSize,
        fontLineHeight: token("--leading-ui"),
        colorPrimary: accent,
        colorBackground: token("--bg-elevated"),
        colorText: text,
        colorTextSecondary: secondaryText,
        colorTextPlaceholder: token("--text-muted"),
        colorDanger: error,
        colorSuccess: token("--status-success"),
        colorWarning: token("--status-warning"),
        borderRadius: length("--radius"),
        spacingUnit: length("--space-1"),
        gridRowSpacing: gridSpacing,
        gridColumnSpacing: gridSpacing,
        focusBoxShadow: "none",
        focusOutline,
      },
      rules: {
        ".Input": {
          border: `1px solid ${token("--border-strong")}`,
          boxShadow: "none",
          padding: length("--space-3"),
        },
        ".Input:hover": { borderColor: secondaryText },
        ".Input:focus": { borderColor: accent, outline: focusOutline, outlineOffset: "2px" },
        ".Input--invalid": { borderColor: error, color: text },
        ".Label": { fontSize: caption, fontWeight: "500", color: text, marginBottom: "6px" },
        ".Error": { fontSize: caption, color: error },
        ".Tab": { border: `1px solid ${token("--border-default")}`, boxShadow: "none" },
        ".Tab--selected": { borderColor: accent, backgroundColor: token("--bg-accent-tint") },
      },
    },
    loader: "auto",
    fonts: [
      { cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" },
    ],
  };
}
