"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Button, Input, Select } from "@/components/ui";
import { centsToDollarsInput, dollarsToCents } from "@/lib/price-input";
import "./refine-filters.css";

interface Refinements {
  minPrice?: number;
  maxPrice?: number;
  sort: string;
}

interface RefineFiltersProps {
  initial: Refinements;
  priceLabel: string;
  sortOptions: { value: string; label: string }[];
  sortActive: boolean;
  extraActive?: boolean;
  extraFields?: ReactNode;
  note?: string;
  initialPriceError?: string;
  clearHref: string;
  getHref: (values: Refinements) => string;
}

export function RefineFilters({
  initial, priceLabel, sortOptions, sortActive, extraActive, extraFields,
  note, initialPriceError, clearHref, getHref,
}: RefineFiltersProps) {
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [min, setMin] = useState(centsToDollarsInput(initial.minPrice));
  const [max, setMax] = useState(centsToDollarsInput(initial.maxPrice));
  const [sort, setSort] = useState(initial.sort);
  const [errors, setErrors] = useState<{ min?: string; max?: string }>({ max: initialPriceError });
  const [expanded, setExpanded] = useState(Boolean(initialPriceError));
  const activeCount = [
    initial.minPrice !== undefined || initial.maxPrice !== undefined,
    sortActive,
    extraActive,
  ].filter(Boolean).length;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minPrice = dollarsToCents(min);
    const maxPrice = dollarsToCents(max);
    const nextErrors = {
      min: minPrice === null ? "Enter an amount like 80 or 79.50." : undefined,
      max: maxPrice === null ? "Enter an amount like 250 or 249.99." : undefined,
    };
    if (typeof minPrice === "number" && typeof maxPrice === "number" && minPrice > maxPrice) {
      nextErrors.max = "The maximum must be at least the minimum.";
    }
    setErrors(nextErrors);
    if (nextErrors.min || nextErrors.max) return;
    startTransition(() => router.push(getHref({
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      sort,
    })));
  };

  return (
    <form className="refine-filters" onSubmit={submit} noValidate aria-label="Refine results">
      <div className="refine-filters-head">
        <h2 className="refine-filters-title">Refine</h2>
        <Button type="button" variant="secondary" size="sm" className="refine-filters-toggle"
          aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Hide filters" : "Filters & sort"}
          {activeCount > 0 && ` (${activeCount})`}
        </Button>
        {activeCount > 0 && <Link href={clearHref} className="refine-clear">Clear filters</Link>}
      </div>
      <div id={id} className="refine-filters-panel" data-expanded={expanded}>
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
        <Button type="submit" variant="secondary" size="sm" status={pending ? "pending" : "idle"} pendingLabel="Applying">
          Apply
        </Button>
      </div>
    </form>
  );
}
