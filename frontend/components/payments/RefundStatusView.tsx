"use client";

import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import { BackButton, Breadcrumbs, Eyebrow, Heading } from "@/components/ui";
import { ROUTES } from "@/lib/routes";
import { RefundStatusCard } from "./RefundStatusCard";

export interface RefundStatusViewProps {
  refundId: string;
}

/** PAY-03: refund status page for the refund's owner (ACC-11). */
export function RefundStatusView({ refundId }: RefundStatusViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Refund status">
      {() => (
        <div className="app-container pay-page pay-page-narrow">
          <header className="pay-header">
            <Breadcrumbs
              items={[
                { label: "Dashboard", href: ROUTES.dashboard },
                { label: "Bookings", href: ROUTES.bookings },
                { label: "Refund" },
              ]}
            />
            <Eyebrow>Refund</Eyebrow>
            <Heading as="h1" scale="h2" className="pay-title">
              Refund status
            </Heading>
          </header>
          <RefundStatusCard key={refundId} refundId={refundId} />
          <div className="pay-actions pay-back">
            <BackButton fallbackHref={ROUTES.bookings} variant="ghost" size="sm">
              Back to bookings
            </BackButton>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
