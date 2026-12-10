import "@/styles/payments.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PaymentCheckoutView } from "@/components/payments/PaymentCheckoutView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { isObjectId, isPaymentBookingType } from "@/lib/api/payments";

/**
 * Rendering: Dynamic SSR + Client Components (docs/milestone-2.md).
 * Hold timers, policy acceptance and PaymentIntent state are user-private and
 * change by the second, so nothing here is prerendered or cached.
 * PAY-01, PAY-02, PAY-04, FLT-22, HTL-18, ACC-10, ACC-11.
 */
export const metadata: Metadata = {
  title: "Checkout — Trava",
  description: "Review provider policies and pay securely for your booking.",
  robots: { index: false },
};

type CheckoutPageProps = PageProps<"/payments/[type]/[bookingId]">;

async function CheckoutParamsBridge({ params }: Pick<CheckoutPageProps, "params">) {
  await connection();
  const { type, bookingId } = await params;
  if (!isPaymentBookingType(type) || !isObjectId(bookingId)) notFound();
  return <PaymentCheckoutView type={type} bookingId={bookingId} />;
}

export default function PaymentCheckoutPage({ params }: CheckoutPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading checkout" />}>
      <CheckoutParamsBridge params={params} />
    </Suspense>
  );
}
