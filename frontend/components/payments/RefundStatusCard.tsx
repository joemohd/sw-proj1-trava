"use client";

import { useEffect, useState, type ReactNode } from "react";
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

interface LoadedRefundStatusCardProps {
  refund: Refund;
  refundId?: never;
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  className?: string;
}

interface AsyncRefundStatusCardProps {
  refundId: string;
  refund?: never;
  onRefresh?: never;
  refreshing?: never;
  className?: string;
}

type RefundStatusCardProps = LoadedRefundStatusCardProps | AsyncRefundStatusCardProps;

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

interface NotFoundLoadError {
  kind: "not-found";
}

interface OtherLoadError {
  kind: "other";
  message: string;
}

type LoadError = NotFoundLoadError | OtherLoadError;

interface RefundStatusLoaderProps {
  refundId: string;
  className?: string;
}

interface RefundLoaderState {
  key: string | null;
  refund: Refund | null;
  error: LoadError | null;
}

function RefundStatusLoader({ refundId, className }: RefundStatusLoaderProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${refundId}:${reloadKey}`;
  const [state, setState] = useState<RefundLoaderState>({ key: null, refund: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    getRefund(refundId, { signal: controller.signal })
      .then((refund) => {
        if (!controller.signal.aborted) {
          setState({ key: requestKey, refund, error: null });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        let error: LoadError;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400 || err.status === 403)) {
          error = { kind: "not-found" };
        } else {
          error = { kind: "other", message: errorMessage(err, "We couldn't load this refund right now.") };
        }
        setState((prev) => ({ key: requestKey, refund: prev.refund, error }));
      });
    return () => controller.abort();
  }, [refundId, requestKey]);

  const loading = state.key !== requestKey;
  const refresh = () => setReloadKey((key) => key + 1);

  if (!state.refund) {
    if (loading) {
      return <RefundSkeleton className={className} />;
    }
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
    let errorDescription: string | undefined;
    if (state.error?.kind === "other") {
      errorDescription = state.error.message;
    }
    return (
      <div className={cn("pay-panel", className)} role="alert">
        <EmptyState
          mark="!"
          title="Couldn't load this refund"
          description={errorDescription}
          action={
            <Button variant="secondary" onClick={refresh}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  let refreshError: string | undefined;
  if (!loading && state.error?.kind === "other") {
    refreshError = state.error.message;
  }

  return (
    <RefundDetails
      refund={state.refund}
      onRefresh={refresh}
      refreshing={loading}
      refreshError={refreshError}
      className={className}
    />
  );
}

interface RefundSkeletonProps {
  className?: string;
}

function RefundSkeleton({ className }: RefundSkeletonProps) {
  return (
    <div className={cn("pay-panel pay-refund receipt-paper", className)} role="status" aria-busy="true" aria-label="Loading refund">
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

interface RefundDetailsProps {
  refund: Refund;
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  refreshError?: string;
  className?: string;
}

function RefundDetails({
  refund,
  onRefresh,
  refreshing = false,
  refreshError,
  className,
}: RefundDetailsProps) {
  let failureTitle = "No reason was given";
  if (refund.failureReason) {
    failureTitle = humanizeReason(refund.failureReason);
  }
  let refreshAriaBusy: "true" | undefined;
  let refreshButtonContent: ReactNode = "Refresh status";
  if (refreshing) {
    refreshAriaBusy = "true";
    refreshButtonContent = (
      <>
        <Spinner /> Checking
      </>
    );
  }

  return (
    <article className={cn("pay-panel pay-refund receipt-paper", className)} aria-labelledby={`refund-${refund.id}`}>
      <header className="pay-refund-head">
        <div>
          <span className="card-label" id={`refund-${refund.id}`}>
            Refund for your {BOOKING_TYPE_LABEL[refund.bookingType].toLowerCase()} booking
          </span>
          <p className="pay-amount receipt-amount">{formatPaymentAmount(refund.amount, refund.currency)}</p>
        </div>
        <Badge tone={REFUND_STATUS_TONE[refund.status]}>{refund.status}</Badge>
      </header>

      <p className="pay-refund-copy" aria-live="polite">
        {STATUS_COPY[refund.status]}
      </p>

      {refund.status === "Failed" && (
        <div className="pay-alert is-error" role="alert">
          <p className="pay-alert-title">
            {failureTitle}
          </p>
          <p>
            Check that the card on your booking is still open, then contact Trava
            support with the refund ID below so we can return the money another way.
          </p>
        </div>
      )}

      <LedgerList
        className="pay-ledger receipt-ledger"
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
            aria-busy={refreshAriaBusy}
          >
            {refreshButtonContent}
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

function humanizeReason(reason: string): string {
  const text = reason.replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
