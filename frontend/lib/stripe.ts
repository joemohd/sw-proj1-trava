import { loadStripe, type Appearance, type Stripe, type StripeElementsOptions } from "@stripe/stripe-js";

/**
 * Stripe.js loader for test-mode payments (PAY-01).
 * Only the publishable key lives in the browser; secret keys stay in the NestJS backend.
 */
export const STRIPE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

let stripePromise: Promise<Stripe | null> | null = null;

/** Lazily loads Stripe.js once per page session. Returns null when no key is configured. */
export function getStripe(): Promise<Stripe | null> | null {
  if (!STRIPE_PUBLISHABLE_KEY) return null;
  stripePromise ??= loadStripe(STRIPE_PUBLISHABLE_KEY);
  return stripePromise;
}

export function isStripeTestKey(key: string = STRIPE_PUBLISHABLE_KEY): boolean {
  return key.startsWith("pk_test_");
}

/**
 * Stripe Elements render inside an iframe and cannot read our CSS custom
 * properties, so these literals mirror `styles/tokens.css` (paper, ink, fjord
 * accent, status-error, sharp 0px editorial radius).
 */
const STRIPE_APPEARANCE: Appearance = {
  theme: "flat",
  variables: {
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSizeBase: "15px",
    fontLineHeight: "1.35",
    colorPrimary: "#425159",
    colorBackground: "#ffffff",
    colorText: "#1c1e22",
    colorTextSecondary: "#52565d",
    colorTextPlaceholder: "#666a71",
    colorDanger: "#8f342e",
    colorSuccess: "#315a45",
    colorWarning: "#875818",
    borderRadius: "0px",
    spacingUnit: "4px",
    gridRowSpacing: "16px",
    gridColumnSpacing: "16px",
    focusBoxShadow: "none",
    focusOutline: "2px solid #425159",
  },
  rules: {
    ".Input": {
      border: "1px solid #878983",
      boxShadow: "none",
      padding: "12px",
    },
    ".Input:hover": {
      borderColor: "#52565d",
    },
    ".Input:focus": {
      borderColor: "#425159",
      outline: "2px solid #425159",
      outlineOffset: "2px",
    },
    ".Input--invalid": {
      borderColor: "#8f342e",
      color: "#1c1e22",
    },
    ".Label": {
      fontSize: "13px",
      fontWeight: "500",
      color: "#1c1e22",
      marginBottom: "6px",
    },
    ".Error": {
      fontSize: "13px",
      color: "#8f342e",
    },
    ".Tab": {
      border: "1px solid #cdc9be",
      boxShadow: "none",
    },
    ".Tab--selected": {
      borderColor: "#425159",
      backgroundColor: "#eef1f3",
    },
  },
};

export function getElementsOptions(clientSecret: string): StripeElementsOptions {
  return {
    clientSecret,
    appearance: STRIPE_APPEARANCE,
    loader: "auto",
    fonts: [
      { cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" },
    ],
  };
}
