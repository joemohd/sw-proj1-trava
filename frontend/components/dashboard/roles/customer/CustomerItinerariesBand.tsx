"use client";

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

  const footer = primaryItinerary ? (
    <>
      <Link
        href={`${ROUTES.itineraries}/${primaryItinerary.id}`}
        className="dash-card-link"
      >
        Open plan
        <ArrowRightIcon size={14} />
      </Link>
      <Link href={ROUTES.itineraries} className="dash-card-link-quiet">
        Public itineraries
      </Link>
    </>
  ) : (
    <>
      <ButtonLink href={ROUTES.myItineraries} variant="secondary" size="sm">
        Create itinerary
      </ButtonLink>
      <Link href={ROUTES.itineraries} className="dash-card-link-quiet">
        Browse public plans
      </Link>
    </>
  );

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
      {primaryItinerary ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {primaryItinerary.visibility === "Public" ? (
              <Badge tone="accent">Public</Badge>
            ) : (
              <Tag>{primaryItinerary.visibility}</Tag>
            )}
            {myItineraries.length > 1 && (
              <MetaText tabular>+{myItineraries.length - 1} more</MetaText>
            )}
          </div>

          <h2 className="dash-card-title">
            <Link
              href={`${ROUTES.itineraries}/${primaryItinerary.id}`}
              className="dash-card-title-link"
            >
              {primaryItinerary.title}
            </Link>
          </h2>

          <MetaText tabular>
            {primaryItinerary.countries.join(", ")} ·{" "}
            {primaryItinerary.dayCount}{" "}
            {primaryItinerary.dayCount === 1 ? "day" : "days"} · Starts{" "}
            {formatShortDateUtc(primaryItinerary.startDate)}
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
      ) : (
        <>
          <h2 className="dash-card-title">No itineraries yet</h2>
          <p className="dash-card-copy">
            Build a day-by-day trip plan with automatic {preferredCurrency}{" "}
            budget conversion, or clone a public one.
          </p>
        </>
      )}
    </DashboardCard>
  );
}
