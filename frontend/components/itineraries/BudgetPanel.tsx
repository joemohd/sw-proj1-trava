"use client";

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
  /** ITN-27: owner views show linked bookings in the platform currency. */
  showBookings?: boolean;
  headingId?: string;
}

function BudgetRows({
  rows,
  totalLabel,
  total,
  currency,
}: {
  rows: { key: string; label: string; value: number }[];
  totalLabel?: string;
  total?: number;
  currency: string;
}) {
  return (
    <dl className="itn-budget-rows">
      {rows.map((row) => (
        <div key={row.key} className="itn-budget-row">
          <dt>{row.label}</dt>
          <dd>{formatAmount(row.value, currency)}</dd>
        </div>
      ))}
      {totalLabel && total !== undefined && (
        <div className="itn-budget-row itn-budget-row-total">
          <dt>{totalLabel}</dt>
          <dd>{formatAmount(total, currency)}</dd>
        </div>
      )}
    </dl>
  );
}

function BudgetDetails({ budget, showBookings }: { budget: BudgetSummary; showBookings: boolean }) {
  const { bookings } = budget;

  return (
    <>
      <div className="itn-budget-total">
        <span className="itn-budget-figure">{formatAmount(budget.total, budget.currency)}</span>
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

      {/* ITN-27, PAY-04: bookings are paid in the platform currency and never converted */}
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
        {budget.rateSource === "cached" ? (
          <>
            <Badge tone="warning">Saved rates</Badge>
            <p className="itn-budget-foot">
              The exchange rate service is unavailable, so the last saved rates are used.
            </p>
          </>
        ) : (
          <Badge tone="success">Live rates</Badge>
        )}
      </div>
    </>
  );
}

/**
 * ITN-14, ITN-18: budget summary with a display-currency selector, breakdowns
 * by category, city group and day, and the rate date and source.
 */
export function BudgetPanel({ state, showBookings = false, headingId = "itn-budget-heading" }: BudgetPanelProps) {
  const { budget, loading, error, currency, setCurrency, retry } = state;

  return (
    <section className="itn-budget" aria-labelledby={headingId} aria-busy={loading}>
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

      {budget ? (
        <div className={loading ? "itn-budget-busy grid gap-5" : "grid gap-5"}>
          <BudgetDetails budget={budget} showBookings={showBookings} />
        </div>
      ) : (
        loading && (
          <div className="itn-skeleton-stack" role="status" aria-busy="true" aria-label="Loading budget">
            <SkeletonLine variant="title" />
            <SkeletonLine />
            <SkeletonLine />
            <SkeletonLine variant="short" />
          </div>
        )
      )}
    </section>
  );
}
