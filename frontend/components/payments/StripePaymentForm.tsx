"use client";

import "@/styles/payments.css";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Stripe, StripeElementsOptions } from "@stripe/stripe-js";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Button, Spinner } from "@/components/ui";
import { ApiError, retryPayment, type Payment } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { getElementsOptions, getStripe } from "@/lib/stripe";
import { classifyConflict } from "./payment-helpers";

export interface StripePaymentFormProps {
  clientSecret: string;
  paymentId: string;
  amountLabel: string;
  initialError?: string | null;
  disabled?: boolean;
  onStripeSuccess: () => void;
  onPaymentRefreshed?: (payment: Payment) => void;
  onError?: (message: string) => void;
  onHoldExpired: () => void;
}

const GENERIC_DECLINE = "Your payment couldn't be completed. Check the card details and try again.";

interface StripeSession {
  clientSecret: string;
  stripe: Stripe;
  options: StripeElementsOptions;
}

export function StripePaymentForm({ clientSecret, ...fields }: StripePaymentFormProps) {
  const [session, setSession] = useState<StripeSession | null>();

  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const stripe = await getStripe();
        if (active) {
          if (stripe) {
            setSession({ clientSecret, stripe, options: getElementsOptions(clientSecret) });
          } else {
            setSession(null);
          }
        }
      } catch {
        if (active) {
          setSession(null);
        }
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
    if (!stripe || !elements || submitting || disabled) {
      return;
    }

    setSubmitting(true);
    setError(null);

    const { error: fieldError } = await elements.submit();
    if (fieldError) {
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
      onStripeSuccess();
      return;
    }

    let errorText = GENERIC_DECLINE;
    if (result.error.type === "card_error" || result.error.type === "validation_error") {
      errorText = result.error.message ?? GENERIC_DECLINE;
    }
    setError(errorText);
    onError?.(errorText);

    if (onPaymentRefreshed) {
      try {
        onPaymentRefreshed(await retryPayment(paymentId));
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const conflict = classifyConflict(err);
          if (conflict === "hold-expired") {
            onHoldExpired();
          }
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

  let elementAriaBusy: "true" | undefined;
  if (!ready) {
    elementAriaBusy = "true";
  }

  let alertTitle = "Payment not completed";
  if (loadError) {
    alertTitle = "Card form unavailable";
  }

  let submitAriaBusy: "true" | undefined;
  if (submitting) {
    submitAriaBusy = "true";
  }

  let submitContent: ReactNode = `Pay ${amountLabel}`;
  if (submitting) {
    submitContent = (
      <>
        <Spinner /> Processing payment
      </>
    );
  }

  return (
    <form className="pay-form" onSubmit={handleSubmit} noValidate aria-describedby={errorId}>
      <div className="pay-element" aria-busy={elementAriaBusy}>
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
            <p className="pay-alert-title">{alertTitle}</p>
            <p>{loadError ?? error}</p>
            {!loadError && !disabled && <p>Your hold is still active, so you can try again.</p>}
          </div>
        )}
      </div>

      <Button
        type="submit"
        fullWidth
        disabled={!canSubmit}
        aria-busy={submitAriaBusy}
        className="pay-submit"
      >
        {submitContent}
      </Button>
    </form>
  );
}
