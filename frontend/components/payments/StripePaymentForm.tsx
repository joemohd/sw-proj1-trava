"use client";

import "@/styles/payments.css";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Stripe, StripeElementsOptions } from "@stripe/stripe-js";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Button, Spinner } from "@/components/ui";
import { ApiError, retryPayment, type Payment } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { getElementsOptions, getStripe } from "@/lib/stripe";
import { classifyConflict } from "./payment-helpers";

export interface StripePaymentFormProps {
  clientSecret: string;
  paymentId: string;
  amountLabel: string;
  /** Last decline reported by the backend (e.g. after a refresh mid-hold). */
  initialError?: string | null;
  /** Hold expired: the form stays visible but cannot be submitted (FLT-22, HTL-18). */
  disabled?: boolean;
  /** Stripe accepted the payment; the parent must verify it with the backend (PAY-01). */
  onStripeSuccess: () => void;
  /** The backend refreshed the intent after a failure (optional for fare-diff intents). */
  onPaymentRefreshed?: (payment: Payment) => void;
  /** Optional callback when Stripe reports a client/card error. */
  onError?: (message: string) => void;
  onHoldExpired: () => void;
}

const GENERIC_DECLINE = "Your payment couldn't be completed. Check the card details and try again.";

type StripeSession = {
  clientSecret: string;
  stripe: Stripe;
  options: StripeElementsOptions;
};

/**
 * PAY-01: Stripe Elements card form. Card numbers and CVC stay inside Stripe's
 * iframe — they never enter React state, logs, or the Trava backend.
 */
export function StripePaymentForm({ clientSecret, ...fields }: StripePaymentFormProps) {
  const [session, setSession] = useState<StripeSession | null>();

  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const stripe = await getStripe();
        if (active) {
          setSession(stripe ? { clientSecret, stripe, options: getElementsOptions(clientSecret) } : null);
        }
      } catch {
        if (active) setSession(null);
      }
    }
    void loadSession();
    return () => { active = false; };
  }, [clientSecret]);

  if (session === null) {
    return (
      <div className="pay-alert is-error" role="alert">
        <p className="pay-alert-title">Card form unavailable</p>
        <p>Reload this page to try again.</p>
      </div>
    );
  }

  if (session?.clientSecret !== clientSecret) {
    return (
      <p className="pay-element-loading meta-text" role="status">
        <Spinner /> Loading secure card form
      </p>
    );
  }

  return (
    <Elements key={clientSecret} stripe={session.stripe} options={session.options}>
      <StripePaymentFields {...fields} />
    </Elements>
  );
}

function StripePaymentFields({
  paymentId,
  amountLabel,
  initialError = null,
  disabled = false,
  onStripeSuccess,
  onPaymentRefreshed,
  onError,
  onHoldExpired,
}: Omit<StripePaymentFormProps, "clientSecret">) {
  const stripe = useStripe();
  const elements = useElements();
  const errorId = useId();
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [loadError, setLoadError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // GEN-16: double-submit protection (the backend also uses idempotency keys)
    if (!stripe || !elements || submitting || disabled) return;

    setSubmitting(true);
    setError(null);

    const { error: fieldError } = await elements.submit();
    if (fieldError) {
      // Stripe shows the field-level message inside the element (GEN-02)
      setError(fieldError.message ?? "Check the highlighted payment details.");
      setSubmitting(false);
      return;
    }

    const result = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: {
        return_url: `${window.location.origin}${ROUTES.paymentConfirmation(paymentId)}`,
      },
    });

    if (!result.error) {
      // Never trust client-only success: the parent verifies via GET /api/payments/:id
      onStripeSuccess();
      return;
    }

    const errorText =
      result.error.type === "card_error" || result.error.type === "validation_error"
        ? (result.error.message ?? GENERIC_DECLINE)
        : GENERIC_DECLINE;
    setError(errorText);
    onError?.(errorText);

    // PAY-01: refresh the retryable intent state while the hold lasts
    if (onPaymentRefreshed) {
      try {
        onPaymentRefreshed(await retryPayment(paymentId));
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const conflict = classifyConflict(err);
          if (conflict === "hold-expired") onHoldExpired();
          else if (conflict === "already-paid") {
            onStripeSuccess();
            return;
          }
        }
      }
    }
    setSubmitting(false);
  };

  const canSubmit = ready && !submitting && !disabled && Boolean(stripe && elements);

  return (
    <form className="pay-form" onSubmit={handleSubmit} noValidate aria-describedby={errorId}>
      <div className="pay-element" aria-busy={!ready ? "true" : undefined}>
        {!ready && !loadError && (
          <p className="pay-element-loading meta-text">
            <Spinner /> Loading secure card form
          </p>
        )}
        <PaymentElement
          options={{ layout: "tabs", readOnly: disabled }}
          onReady={() => setReady(true)}
          onLoadError={(event) =>
            setLoadError(event.error.message ?? "The secure card form failed to load.")
          }
        />
      </div>

      <div id={errorId} aria-live="assertive">
        {(error || loadError) && (
          <div className="pay-alert is-error" role="alert">
            <p className="pay-alert-title">{loadError ? "Card form unavailable" : "Payment not completed"}</p>
            <p>{loadError ?? error}</p>
            {!loadError && !disabled && <p>Your hold is still active, so you can try again.</p>}
          </div>
        )}
      </div>

      <Button
        type="submit"
        fullWidth
        disabled={!canSubmit}
        aria-busy={submitting ? "true" : undefined}
        className="pay-submit"
      >
        {submitting ? (
          <>
            <Spinner /> Processing payment
          </>
        ) : (
          `Pay ${amountLabel}`
        )}
      </Button>
    </form>
  );
}
