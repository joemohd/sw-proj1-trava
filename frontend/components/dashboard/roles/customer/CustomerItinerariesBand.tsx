"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  Badge,
  ButtonLink,
  MapIcon,
  MetaText,
  Tag,
  WalletIcon,
} from "@/components/ui";
import type { BudgetSummary, PublicItinerarySummary } from "@/lib/api";
import { formatMoney, formatShortDateUtc } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../../DashboardCard";

interface CustomerItinerariesBandProps {
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  myItineraries: PublicItinerarySummary[];
  featuredBudget: BudgetSummary | null;
  preferredCurrency: string;
}

export function CustomerItinerariesBand({
  loading,
  error,
  onRetry,
  myItineraries,
  featuredBudget,
  preferredCurrency,
}: CustomerItinerariesBandProps) {
  const primaryItinerary = myItineraries[0] ?? null;

  let footer: ReactNode;
  let content: ReactNode;
  if (primaryItinerary) {
    footer = (
      <>
        <Link
          href={ROUTES.myItinerary(primaryItinerary.id)}
          className="dash-card-link"
        >
          Open plan
          <ArrowRightIcon size={14} />
        </Link>
        <Link href={ROUTES.itineraries} className="dash-card-link-quiet">
          Public itineraries
        </Link>
      </>
    );

    let visibilityBadge: ReactNode;
    if (primaryItinerary.visibility === "public") {
      visibilityBadge = <Badge tone="accent">Public</Badge>;
    } else {
      visibilityBadge = <Tag>Private</Tag>;
    }

    let dayLabel = "days";
    if (primaryItinerary.dayCount === 1) {
      dayLabel = "day";
    }

    content = (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {visibilityBadge}
          {myItineraries.length > 1 && (
            <MetaText tabular>+{myItineraries.length - 1} more</MetaText>
          )}
        </div>

        <h2 className="dash-card-title">
          <Link
            href={ROUTES.myItinerary(primaryItinerary.id)}
            className="dash-card-title-link"
          >
            {primaryItinerary.title}
          </Link>
        </h2>

        <MetaText tabular>
          {primaryItinerary.countries.join(", ")} · {primaryItinerary.dayCount}{" "}
          {dayLabel} · Starts {formatShortDateUtc(primaryItinerary.startDate)}
        </MetaText>

        {featuredBudget && (
          <span className="dash-inline-meta">
            <WalletIcon size={14} />
            <strong>
              {formatMoney(featuredBudget.total, featuredBudget.currency)}
            </strong>
            <span>in {featuredBudget.currency}</span>
          </span>
        )}
      </>
    );
  } else {
    footer = (
      <>
        <ButtonLink href={ROUTES.myItineraries} variant="secondary" size="sm">
          Create itinerary
        </ButtonLink>
        <Link href={ROUTES.itineraries} className="dash-card-link-quiet">
          Browse public plans
        </Link>
      </>
    );

    content = (
      <>
        <h2 className="dash-card-title">No itineraries yet</h2>
        <p className="dash-card-copy">
          Build a day-by-day trip plan with automatic {preferredCurrency}{" "}
          budget conversion, or clone a public one.
        </p>
      </>
    );
  }

  return (
    <DashboardCard
      kicker="Itineraries"
      icon={<MapIcon size={15} />}
      headerLink={{ href: ROUTES.myItineraries, label: "My itineraries" }}
      loading={loading}
      error={error}
      onRetry={onRetry}
      footer={footer}
    >
      {content}
    </DashboardCard>
  );
}
