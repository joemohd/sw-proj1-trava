import { Badge, type BadgeTone } from "@/components/ui";
import { REFUND_STATUS_TONE } from "@/components/payments/payment-helpers";
import { formatCents, formatDateTime } from "@/lib/format";

export type RefundPanelStatus = "Pending" | "Refunded" | "Failed" | "none";

export interface RefundStatusPanelProps {
  status: RefundPanelStatus;
  /** Integer cents */
  amount: number;
  percent?: number | null;
  createdAt?: string | null;
}

const STATUS: Record<RefundPanelStatus, { label: string; tone: BadgeTone; copy: string }> = {
  Pending: {
    label: "Pending",
    tone: REFUND_STATUS_TONE.Pending,
    copy: "Your refund is on its way. Card refunds usually arrive within 5–10 business days.",
  },
  Refunded: {
    label: "Refunded",
    tone: REFUND_STATUS_TONE.Refunded,
    copy: "The refund has been sent to your original payment method.",
  },
  Failed: {
    label: "Failed",
    tone: REFUND_STATUS_TONE.Failed,
    copy: "The refund couldn't be processed automatically. Our team has been notified and will follow up.",
  },
  none: {
    label: "No refund",
    tone: "accent",
    copy: "Under the hotel's cancellation policy, no refund applies to this cancellation.",
  },
};

/**
 * Refund status after a cancellation (PAY-03): Pending, Refunded, Failed or none.
 * Payment-provider error text (e.g. Stripe's) is deliberately not shown to the
 * user; the copy says what happens next instead.
 */
export function RefundStatusPanel({ status, amount, percent, createdAt }: RefundStatusPanelProps) {
  const info = STATUS[status];
  return (
    <section className="hotel-refund-panel" aria-labelledby="refund-heading" aria-live="polite">
      <div className="hotel-refund-head">
        <h2 id="refund-heading" className="hotel-section-label">
          Refund
        </h2>
        <Badge tone={info.tone} dot>
          {info.label}
        </Badge>
      </div>
      <p className="hotel-refund-amount">
        {formatCents(amount)}
        {typeof percent === "number" && <span className="hotel-refund-percent"> · {percent}% of the total</span>}
      </p>
      <p className="hotel-refund-copy">{info.copy}</p>
      {createdAt && <p className="hotel-refund-date">Requested {formatDateTime(createdAt)}</p>}
    </section>
  );
}
