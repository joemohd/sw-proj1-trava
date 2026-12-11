"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import {
  ArrowRightIcon,
  Button,
  Card,
  SkeletonBlock,
  SkeletonLine,
  type CardSurface,
} from "@/components/ui";
import { cn } from "@/lib/cn";

export interface DashboardCardProps {
  /** Short uppercase domain kicker (e.g. "Bookings", "Itineraries"). */
  kicker: string;
  /** Leading icon rendered next to the kicker. */
  icon: ReactNode;
  /** Top-right navigation link. */
  headerLink: {
    href: string;
    label: string;
  };
  /** Visual surface passed through to the shared `Card` primitive. */
  surface?: CardSurface;
  /** Displays a calm skeleton state while initial data loads. */
  loading?: boolean;
  /** Displays an inline error fallback when the card's data failed to load. */
  error?: boolean;
  /** Optional retry handler shown when `error` is true. */
  onRetry?: () => void;
  /** Bottom footer row (omitted while loading). */
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Shared dashboard summary card built on `@/components/ui`'s `Card` primitive.
 * Standardizes the header kicker, loading skeleton, error retry state, and footer
 * across customer, moderator, and admin dashboards.
 */
export function DashboardCard({
  kicker,
  icon,
  headerLink,
  surface = "elevated",
  loading = false,
  error = false,
  onRetry,
  footer,
  className,
  children,
}: DashboardCardProps) {
  const headingId = useId();

  return (
    <Card
      as="section"
      surface={surface}
      aria-labelledby={headingId}
      className={cn("dash-card", className)}
    >
      <div className="dash-card-head">
        <span className="dash-card-kicker">
          {icon}
          <span id={headingId}>{kicker}</span>
        </span>
        <Link href={headerLink.href} className="dash-card-link">
          {headerLink.label}
          <ArrowRightIcon size={14} />
        </Link>
      </div>

      {loading ? (
        <div className="dash-card-body">
          <SkeletonLine variant="short" />
          <SkeletonBlock className="skeleton-block-sm" />
        </div>
      ) : error ? (
        <>
          <div className="dash-card-body">
            <h2 className="dash-card-title">Unable to load {kicker.toLowerCase()}</h2>
            <p className="dash-card-copy">
              We couldn&apos;t fetch your latest {kicker.toLowerCase()} right now.
            </p>
            {onRetry && (
              <div className="mt-2">
                <Button variant="secondary" size="sm" onClick={onRetry}>
                  Try again
                </Button>
              </div>
            )}
          </div>
          {footer && <div className="dash-card-foot">{footer}</div>}
        </>
      ) : (
        <>
          <div className="dash-card-body">{children}</div>
          {footer && <div className="dash-card-foot">{footer}</div>}
        </>
      )}
    </Card>
  );
}
