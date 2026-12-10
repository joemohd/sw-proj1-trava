import "@/styles/payments.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PaymentConfirmationView } from "@/components/payments/PaymentConfirmationView";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { isPaymentIntentId } from "@/lib/api/payments";

/**
 * Rendering: Dynamic SSR + Client Components (docs/milestone-2.md).
 * Payment verification state is user-private and real-time, never cached.
 * PAY-01, PAY-04, FLT-23, HTL-17, GEN-11, ACC-11.
 */
export const metadata: Metadata = {
  title: "Payment status — Trava",
  description: "Your verified payment and booking confirmation.",
  robots: { index: false },
};

type ConfirmationPageProps = PageProps<"/payments/confirmation/[paymentId]">;

async function ConfirmationParamsBridge({ params }: Pick<ConfirmationPageProps, "params">) {
  await connection();
  const { paymentId } = await params;
  if (!isPaymentIntentId(paymentId)) notFound();
  return <PaymentConfirmationView paymentId={paymentId} />;
}

export default function PaymentConfirmationPage({ params }: ConfirmationPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading payment status" narrow />}>
      <ConfirmationParamsBridge params={params} />
    </Suspense>
  );
}
