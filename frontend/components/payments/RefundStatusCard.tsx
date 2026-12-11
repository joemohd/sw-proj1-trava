"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  LedgerList,
  SkeletonBlock,
  SkeletonLine,
  Spinner,
} from "@/components/ui";
import { ApiError, getRefund, type Refund } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  BOOKING_TYPE_LABEL,
  REFUND_STATUS_TONE,
  errorMessage,
  formatPaymentAmount,
  formatTimestamp,
  isAbortError,
} from "./payment-helpers";

type RefundStatusCardProps =
  | {
      /** Render a refund you already loaded (e.g. from booking details). */
      refund: Refund;
      refundId?: never;
      /** Shows "Refresh status" for Pending refunds when provided. */
      onRefresh?: () => void | Promise<unknown>;
      refreshing?: boolean;
      className?: string;
    }
  | {
      /** Load the refund via GET /api/refunds/:id. */
      refundId: string;
      refund?: never;
      onRefresh?: never;
      refreshing?: never;
      className?: string;
    };

/**
 * PAY-03: refund status (Pending / Refunded / Failed), amount in the platform
 * currency (PAY-04), Stripe status and failure reason. Pass a `refund` to
 * render it, or a `refundId` to have the card load and refresh it itself.
 */
export function RefundStatusCard(props: RefundStatusCardProps) {
  if (props.refundId !== undefined) {
    return <RefundStatusLoader refundId={props.refundId} className={props.className} />;
  }
  return (
    <RefundDetails
      refund={props.refund}
      onRefresh={props.onRefresh}
      refreshing={props.refreshing}
      className={props.className}
    />
  );
}

type LoadError = { kind: "not-found" } | { kind: "other"; message: string };

function RefundStatusLoader({ refundId, className }: { refundId: string; className?: string }) {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${refundId}:${reloadKey}`;
  const [state, setState] = useState<{
    key: string | null;
    refund: Refund | null;
    error: LoadError | null;
  }>({ key: null, refund: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    getRefund(refundId, { signal: controller.signal })
      .then((refund) => {
        if (!controller.signal.aborted) setState({ key: requestKey, refund, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        // ACC-11: someone else's refund is a plain 404 — never leak details
        const error: LoadError =
          err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)
            ? { kind: "not-found" }
            : { kind: "other", message: errorMessage(err, "We couldn't load this refund right now.") };
        setState((prev) => ({ key: requestKey, refund: prev.refund, error }));
      });
    return () => controller.abort();
  }, [refundId, requestKey]);

  const loading = state.key !== requestKey;
  const refresh = () => setReloadKey((key) => key + 1);

  if (!state.refund) {
    if (loading) return <RefundSkeleton className={className} />;
    if (state.error?.kind === "not-found") {
      return (
        <div className={cn("pay-panel", className)}>
          <EmptyState
            title="Refund not found"
            description="This refund doesn't exist or isn't linked to your account."
          />
        </div>
      );
    }
    return (
      <div className={cn("pay-panel", className)} role="alert">
        <EmptyState
          mark="!"
          title="Couldn't load this refund"
          description={state.error?.kind === "other" ? state.error.message : undefined}
          action={
            <Button variant="secondary" onClick={refresh}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <RefundDetails
      refund={state.refund}
      onRefresh={refresh}
      refreshing={loading}
      refreshError={!loading && state.error?.kind === "other" ? state.error.message : undefined}
      className={className}
    />
  );
}

function RefundSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("pay-panel pay-refund", className)} role="status" aria-busy="true" aria-label="Loading refund">
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <SkeletonBlock className="pay-skeleton-ledger" />
    </div>
  );
}

const STATUS_COPY: Record<Refund["status"], string> = {
  Pending:
    "Stripe is processing this refund. Card refunds usually reach your statement within 5–10 business days.",
  Refunded: "The money has been returned to the card you paid with.",
  Failed: "Stripe couldn't return this money to your card.",
};

function RefundDetails({
  refund,
  onRefresh,
  refreshing = false,
  refreshError,
  className,
}: {
  refund: Refund;
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  refreshError?: string;
  className?: string;
}) {
  return (
    <article className={cn("pay-panel pay-refund", className)} aria-labelledby={`refund-${refund.id}`}>
      <header className="pay-refund-head">
        <div>
          <span className="card-label" id={`refund-${refund.id}`}>
            Refund for your {BOOKING_TYPE_LABEL[refund.bookingType].toLowerCase()} booking
          </span>
          <p className="pay-amount">{formatPaymentAmount(refund.amount, refund.currency)}</p>
        </div>
        <Badge tone={REFUND_STATUS_TONE[refund.status]}>{refund.status}</Badge>
      </header>

      <p className="pay-refund-copy" aria-live="polite">
        {STATUS_COPY[refund.status]}
      </p>

      {refund.status === "Failed" && (
        <div className="pay-alert is-error" role="alert">
          <p className="pay-alert-title">
            {refund.failureReason ? humanizeReason(refund.failureReason) : "No reason was given"}
          </p>
          <p>
            Check that the card on your booking is still open, then contact Trava
            support with the refund ID below so we can return the money another way.
          </p>
        </div>
      )}

      <LedgerList
        className="pay-ledger"
        rows={[
          { label: "Refund ID", value: <span className="pay-mono">{refund.id}</span> },
          { label: "Booking", value: BOOKING_TYPE_LABEL[refund.bookingType] },
          { label: "Booking ID", value: <span className="pay-mono">{refund.bookingId}</span> },
          {
            label: "Requested",
            value: <time dateTime={refund.createdAt}>{formatTimestamp(refund.createdAt)}</time>,
          },
          { label: "Stripe status", value: refund.stripeStatus ?? "Not reported yet" },
        ]}
      />

      {refund.status === "Pending" && onRefresh && (
        <footer className="pay-refund-foot">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onRefresh()}
            disabled={refreshing}
            aria-busy={refreshing ? "true" : undefined}
          >
            {refreshing ? (
              <>
                <Spinner /> Checking
              </>
            ) : (
              "Refresh status"
            )}
          </Button>
          {refreshError && (
            <span className="meta-text" role="alert">
              {refreshError}
            </span>
          )}
        </footer>
      )}
    </article>
  );
}

/** Stripe failure reasons arrive as snake_case codes ("expired_or_canceled_card"). */
function humanizeReason(reason: string): string {
  const text = reason.replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
