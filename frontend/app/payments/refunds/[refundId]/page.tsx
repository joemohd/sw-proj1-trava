import "@/styles/payments.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PaymentPageFallback } from "@/components/payments/PaymentPageFallback";
import { RefundStatusView } from "@/components/payments/RefundStatusView";
import { isObjectId } from "@/lib/api/payments";

/**
 * Rendering: Dynamic SSR + Client Components (docs/milestone-2.md).
 * Refund status is user-private and refreshed from Stripe on each visit.
 * PAY-03, PAY-04, ACC-11.
 */
export const metadata: Metadata = {
  title: "Refund status — Trava",
  description: "Track the status of your booking refund.",
  robots: { index: false },
};

type RefundPageProps = PageProps<"/payments/refunds/[refundId]">;

async function RefundParamsBridge({ params }: Pick<RefundPageProps, "params">) {
  await connection();
  const { refundId } = await params;
  if (!isObjectId(refundId)) notFound();
  return <RefundStatusView refundId={refundId} />;
}

export default function RefundStatusPage({ params }: RefundPageProps) {
  return (
    <Suspense fallback={<PaymentPageFallback label="Loading refund" narrow />}>
      <RefundParamsBridge params={params} />
    </Suspense>
  );
}
