"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FormField } from "@/components/ui";
import { cn } from "@/lib/cn";

interface PartyPopoverProps {
  label: string;
  summary: string;
  error?: string;
  children: ReactNode;
}

/** Anchored, non-modal controls shared by the flight and hotel search bars. */
export function PartyPopover({ label, summary, error, children }: PartyPopoverProps) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });

    const dismissOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  return (
    <FormField label={label} htmlFor={id} error={error} errorId={`${id}-error`} className="trip-search-party">
      <div
        className="trip-party-anchor"
        ref={rootRef}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          triggerRef.current?.focus();
        }}
      >
        <button
          ref={triggerRef}
          id={id}
          type="button"
          className={cn("input trip-party-trigger", error && "is-invalid")}
          aria-label={`${label}: ${summary}`}
          aria-describedby={error ? `${id}-error` : undefined}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? `${id}-panel` : undefined}
          onClick={() => setOpen(!open)}
        >
          <span className="truncate">{summary}</span>
        </button>

        {open && (
          <div
            ref={panelRef}
            id={`${id}-panel`}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            className="trip-party-popover"
          >
            {children}
          </div>
        )}
      </div>
    </FormField>
  );
}

interface PartyStepperProps {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

export function PartyStepper({ label, hint, value, min, max, onChange }: PartyStepperProps) {
  return (
    <div className="trip-stepper-row" role="group" aria-label={label}>
      <div>
        <div className="trip-stepper-label">{label}</div>
        {hint && <div className="trip-stepper-hint">{hint}</div>}
      </div>
      <div className="trip-stepper-controls">
        <button
          type="button"
          className="trip-stepper-button"
          aria-label={`Decrease ${label.toLowerCase()}`}
          aria-disabled={value <= min}
          onClick={() => { if (value > min) onChange(value - 1); }}
        >
          −
        </button>
        <output className="trip-stepper-value tabular-val" aria-label={label}>{value}</output>
        <button
          type="button"
          className="trip-stepper-button"
          aria-label={`Increase ${label.toLowerCase()}`}
          aria-disabled={value >= max}
          onClick={() => { if (value < max) onChange(value + 1); }}
        >
          +
        </button>
      </div>
    </div>
  );
}
