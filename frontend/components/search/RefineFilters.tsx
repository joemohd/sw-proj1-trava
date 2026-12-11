"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Button, Input, Select } from "@/components/ui";
import { centsToDollarsInput, dollarsToCents } from "@/lib/price-input";
import "./refine-filters.css";

interface Refinements {
  minPrice?: number;
  maxPrice?: number;
  sort: string;
}

interface SortOption {
  value: string;
  label: string;
}

interface PriceFilterErrors {
  min?: string;
  max?: string;
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  removeHref: string;
}

interface RefineFiltersProps {
  initial: Refinements;
  priceLabel: string;
  sortOptions: SortOption[];
  sortActive: boolean;
  extraActive?: boolean;
  extraFields?: ReactNode;
  activeChips?: ActiveFilterChip[];
  note?: string;
  initialPriceError?: string;
  clearHref: string;
  getHref: (values: Refinements) => string;
}

const DESKTOP_MEDIA_QUERY = "(min-width: 64rem)";

function subscribeDesktopMedia(callback: () => void): () => void {
  const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getDesktopSnapshot(): boolean {
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function getDesktopServerSnapshot(): boolean {
  return false;
}

export function RefineFilters({
  initial, priceLabel, sortOptions, sortActive, extraActive, extraFields,
  activeChips, note, initialPriceError, clearHref, getHref,
}: RefineFiltersProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [min, setMin] = useState(centsToDollarsInput(initial.minPrice));
  const [max, setMax] = useState(centsToDollarsInput(initial.maxPrice));
  const [sort, setSort] = useState(initial.sort);
  const [errors, setErrors] = useState<PriceFilterErrors>({ max: initialPriceError });
  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopSnapshot,
    getDesktopServerSnapshot,
  );
  const baseActiveCount = [
    initial.minPrice !== undefined || initial.maxPrice !== undefined,
    sortActive,
    extraActive,
  ].filter(Boolean).length;
  let activeCount = baseActiveCount;
  if (activeChips !== undefined) {
    activeCount = activeChips.length;
  }

  useEffect(() => {
    if (typeof CSS !== "undefined" && CSS.supports("selector(::details-content)")) {
      return;
    }
    const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const sync = () => {
      if (detailsRef.current && mq.matches) {
        detailsRef.current.open = true;
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const handleSummaryClick = (event: MouseEvent<HTMLElement>) => {
    if (isDesktop) {
      event.preventDefault();
    }
  };

  const handleSummaryKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (isDesktop && (event.key === " " || event.key === "Enter")) {
      event.preventDefault();
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minPrice = dollarsToCents(min);
    const maxPrice = dollarsToCents(max);
    const nextErrors: PriceFilterErrors = {};
    if (minPrice === null) {
      nextErrors.min = "Enter an amount like 80 or 79.50.";
    }
    if (maxPrice === null) {
      nextErrors.max = "Enter an amount like 250 or 249.99.";
    }
    if (typeof minPrice === "number" && typeof maxPrice === "number" && minPrice > maxPrice) {
      nextErrors.max = "The maximum must be at least the minimum.";
    }
    setErrors(nextErrors);
    if (nextErrors.min || nextErrors.max) {
      return;
    }
    startTransition(() => router.push(getHref({
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      sort,
    })));
  };

  let applyStatus: "pending" | "idle" = "idle";
  if (pending) {
    applyStatus = "pending";
  }

  let summaryTabIndex: number | undefined;
  if (isDesktop) {
    summaryTabIndex = -1;
  }

  const visibleChips = activeChips ?? [];

  return (
    <form className="refine-filters" onSubmit={submit} noValidate aria-label="Refine results">
      <details
        ref={detailsRef}
        className="refine-filters-disclosure"
        open={Boolean(initialPriceError) || undefined}
      >
        <summary
          className="refine-filters-summary"
          tabIndex={summaryTabIndex}
          onClick={handleSummaryClick}
          onKeyDown={handleSummaryKeyDown}
        >
          <h2 className="refine-filters-title">Refine</h2>
          <span className="btn btn-secondary btn-sm refine-filters-toggle">
            <span className="refine-label-closed">Filters &amp; sort</span>
            <span className="refine-label-open">Hide filters</span>
            {activeCount > 0 && ` (${activeCount})`}
          </span>
        </summary>
        <div className="refine-filters-panel">
          <fieldset className="refine-filters-group">
            <legend className="field-label">{priceLabel}</legend>
            <div className="refine-price-range">
              <Input label="Min" inputMode="decimal" placeholder="0" value={min} error={errors.min}
                onChange={(event) => {
                  setMin(event.target.value);
                  setErrors({});
                }} disableNativeValidation
              />
              <Input label="Max" inputMode="decimal" placeholder="Any" value={max} error={errors.max}
                onChange={(event) => {
                  setMax(event.target.value);
                  setErrors({});
                }} disableNativeValidation
              />
            </div>
            <p className="refine-filters-note">Both ends are included.</p>
          </fieldset>
          {extraFields}
          <Select label="Sort by" options={sortOptions} value={sort} onChange={(event) => setSort(event.target.value)} />
          {note && <p className="refine-filters-note">{note}</p>}
          <Button type="submit" variant="secondary" size="sm" status={applyStatus} pendingLabel="Applying">
            Apply
          </Button>
        </div>
      </details>
      {visibleChips.length > 0 && (
        <ul className="refine-active-chips" aria-label="Active filters">
          {visibleChips.map((chip) => (
            <li key={chip.key}>
              <Link
                href={chip.removeHref}
                className="refine-chip"
                aria-label={`Remove filter: ${chip.label}`}
              >
                <span>{chip.label}</span>
                <span className="refine-chip-remove" aria-hidden="true">×</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {activeCount > 0 && <Link href={clearHref} className="refine-clear">Clear filters</Link>}
    </form>
  );
}
