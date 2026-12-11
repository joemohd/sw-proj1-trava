"use client";

import type { ReactNode } from "react";
import { Badge, Button, CardLabel, SkeletonLine } from "@/components/ui";
import type { BudgetSummary } from "@/lib/api";
import { CurrencySelect } from "./CurrencySelect";
import {
  CATEGORY_TOTAL_ROWS,
  formatAmount,
  formatDateWithYear,
  formatDayCount,
} from "./itinerary-helpers";
import type { ItineraryBudgetState } from "./use-itinerary-budget";

export interface BudgetPanelProps {
  state: ItineraryBudgetState;
  showBookings?: boolean;
  headingId?: string;
}

interface BudgetRowItem {
  key: string;
  label: string;
  value: number;
}

interface BudgetRowsProps {
  rows: BudgetRowItem[];
  totalLabel?: string;
  total?: number;
  currency: string;
}

function BudgetRows({
  rows,
  totalLabel,
  total,
  currency,
}: BudgetRowsProps) {
  return (
    <dl className="itn-budget-rows receipt-ledger">
      {rows.map((row) => (
        <div key={row.key} className="itn-budget-row">
          <dt>{row.label}</dt>
          <dd>{formatAmount(row.value, currency)}</dd>
        </div>
      ))}
      {totalLabel && total !== undefined && (
        <div className="itn-budget-row itn-budget-row-total receipt-total">
          <dt>{totalLabel}</dt>
          <dd>{formatAmount(total, currency)}</dd>
        </div>
      )}
    </dl>
  );
}

interface BudgetDetailsProps {
  budget: BudgetSummary;
  showBookings: boolean;
}

function BudgetDetails({ budget, showBookings }: BudgetDetailsProps) {
  const { bookings } = budget;

  let rateSourceContent: ReactNode;
  if (budget.rateSource === "cached") {
    rateSourceContent = (
      <>
        <Badge tone="warning">Saved rates</Badge>
        <p className="itn-budget-foot">
          The exchange rate service is unavailable, so the last saved rates are used.
        </p>
      </>
    );
  } else {
    rateSourceContent = <Badge tone="success">Live rates</Badge>;
  }

  return (
    <>
      <div className="itn-budget-total">
        <span className="itn-budget-figure receipt-amount">{formatAmount(budget.total, budget.currency)}</span>
        <p className="itn-budget-foot">
          Budget entries, activity costs and transport, converted to {budget.currency}.
        </p>
      </div>

      <section className="itn-budget-section" aria-label="By category">
        <CardLabel>By category</CardLabel>
        <BudgetRows
          currency={budget.currency}
          rows={CATEGORY_TOTAL_ROWS.map((row) => ({
            key: row.key,
            label: row.label,
            value: budget.byCategory[row.key],
          }))}
        />
      </section>

      {budget.byCityGroup.length > 0 && (
        <section className="itn-budget-section" aria-label="By city">
          <CardLabel>By city</CardLabel>
          <BudgetRows
            currency={budget.currency}
            rows={budget.byCityGroup.map((group) => ({
              key: String(group.index),
              label: `${group.city.name} · ${formatDayCount(group.dayCount)}`,
              value: group.subtotal,
            }))}
          />
        </section>
      )}

      {budget.byDay.length > 0 && (
        <details className="itn-budget-section">
          <summary>
            <CardLabel>By day</CardLabel>
          </summary>
          <BudgetRows
            currency={budget.currency}
            rows={budget.byDay.map((day) => ({
              key: day.dayId,
              label: `Day ${day.dayNumber} · ${day.city.name}`,
              value: day.total,
            }))}
          />
        </details>
      )}

      {showBookings && bookings.total > 0 && (
        <section className="itn-budget-section" aria-label="Linked bookings">
          <CardLabel>Linked bookings · {bookings.currency}</CardLabel>
          <BudgetRows
            currency={bookings.currency}
            rows={[
              { key: "flights", label: "Flights", value: bookings.flights },
              { key: "hotels", label: "Hotels", value: bookings.hotels },
            ]}
            totalLabel="Bookings total"
            total={bookings.total}
          />
          <p className="itn-budget-foot">
            Booked prices stay in {bookings.currency} and are not part of the converted total.
          </p>
        </section>
      )}

      <div className="itn-budget-section">
        <p className="itn-budget-foot">
          Rates from {formatDateWithYear(budget.rateDate)}
        </p>
        {rateSourceContent}
      </div>
    </>
  );
}

export function BudgetPanel({ state, showBookings = false, headingId = "itn-budget-heading" }: BudgetPanelProps) {
  const { budget, loading, error, currency, setCurrency, retry } = state;

  let budgetClassName = "grid gap-5";
  if (loading) {
    budgetClassName = "itn-budget-busy grid gap-5";
  }

  let budgetBody: ReactNode = null;
  if (budget) {
    budgetBody = (
      <div className={budgetClassName}>
        <BudgetDetails budget={budget} showBookings={showBookings} />
      </div>
    );
  } else if (loading) {
    budgetBody = (
      <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading budget">
        <SkeletonLine variant="title" />
        <SkeletonLine />
        <SkeletonLine />
        <SkeletonLine variant="short" />
      </div>
    );
  }

  return (
    <section className="itn-budget receipt-paper" aria-labelledby={headingId} aria-busy={loading}>
      <div className="itn-budget-head">
        <h2 id={headingId} className="itn-panel-title">
          Trip budget
        </h2>
        <CurrencySelect
          label="Display currency"
          value={currency ?? ""}
          onChange={setCurrency}
          disabled={loading && !budget}
        />
      </div>

      {error && (
        <div className="itn-notice itn-notice-error" role="alert">
          <p className="m-0">{error}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={retry}>
            Try again
          </Button>
        </div>
      )}

      {budgetBody}
    </section>
  );
}
