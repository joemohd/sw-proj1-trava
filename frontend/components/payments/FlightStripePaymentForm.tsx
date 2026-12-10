"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { Button } from "@/components/ui";
import { getElementsOptions, getStripe, isStripeTestKey } from "@/lib/stripe";

interface FlightStripePaymentFormProps {
  clientSecret: string;
  paymentId: string;
  disabled?: boolean;
  onPaymentSubmitted: () => Promise<void>;
  onError: (message: string) => void;
}

function FlightPaymentForm({
  paymentId,
  disabled = false,
  onPaymentSubmitted,
  onError,
}: Omit<FlightStripePaymentFormProps, "clientSecret">) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stripe || !elements || disabled || submitting) return;
    setSubmitting(true);
    onError("");
    try {
      const returnUrl = new URL(window.location.href);
      returnUrl.searchParams.set("paymentId", paymentId);
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: returnUrl.toString() },
        redirect: "if_required",
      });

      if (result.error) {
        onError(result.error.message ?? "Stripe could not complete this payment.");
        setSubmitting(false);
        return;
      }

      await onPaymentSubmitted();
      setSubmitting(false);
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : "Payment status could not be verified. Check the booking before retrying.",
      );
      setSubmitting(false);
    }
  };

  return (
    <form className="stripe-payment-form" onSubmit={(event) => void handleSubmit(event)}>
      <PaymentElement />
      <p className="meta-text">
        Your payment details are sent directly to Stripe and are never stored by Trava.
      </p>
      <Button type="submit" disabled={!stripe || !elements || disabled || submitting}>
        {submitting ? "Verifying payment" : "Pay securely"}
      </Button>
    </form>
  );
}

export function FlightStripePaymentForm({
  clientSecret,
  paymentId,
  disabled = false,
  onPaymentSubmitted,
  onError,
}: FlightStripePaymentFormProps) {
  const stripePromise = isStripeTestKey() ? getStripe() : null;
  const elementsOptions = useMemo(
    () => getElementsOptions(clientSecret),
    [clientSecret],
  );
  if (!stripePromise) {
    return (
      <p className="flight-error-inline" role="alert">
        A Stripe test-mode publishable key is required. Set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY to a pk_test_ value.
      </p>
    );
  }

  return (
    <Elements
      key={clientSecret}
      stripe={stripePromise}
      options={elementsOptions}
    >
      <FlightPaymentForm
        paymentId={paymentId}
        disabled={disabled}
        onPaymentSubmitted={onPaymentSubmitted}
        onError={onError}
      />
    </Elements>
  );
}
