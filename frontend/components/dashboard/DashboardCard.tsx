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

export interface DashboardCardHeaderLink {
  href: string;
  label: string;
}

export interface DashboardCardProps {
  kicker: string;
  icon: ReactNode;
  headerLink: DashboardCardHeaderLink;
  surface?: CardSurface;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}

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

  let bodyContent: ReactNode;
  if (loading) {
    bodyContent = (
      <div className="dash-card-body">
        <SkeletonLine variant="short" />
        <SkeletonBlock className="skeleton-block-sm" />
      </div>
    );
  } else if (error) {
    bodyContent = (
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
    );
  } else {
    bodyContent = (
      <>
        <div className="dash-card-body">{children}</div>
        {footer && <div className="dash-card-foot">{footer}</div>}
      </>
    );
  }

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

      {bodyContent}
    </Card>
  );
}
