import "@/styles/payments.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PaymentCheckoutView } from "@/components/payments/PaymentCheckoutView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { isObjectId, isPaymentBookingType } from "@/lib/api/payments";

export const metadata: Metadata = {
  title: "Checkout — Trava",
  description: "Review provider policies and pay securely for your booking.",
  robots: { index: false },
};

type CheckoutPageProps = PageProps<"/payments/[type]/[bookingId]">;

async function CheckoutParamsBridge({ params }: Pick<CheckoutPageProps, "params">) {
  await connection();
  const { type, bookingId } = await params;
  if (!isPaymentBookingType(type) || !isObjectId(bookingId)) {
    notFound();
  }
  return <PaymentCheckoutView type={type} bookingId={bookingId} />;
}

export default function PaymentCheckoutPage({ params }: CheckoutPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading checkout" />}>
      <CheckoutParamsBridge params={params} />
    </Suspense>
  );
}
