"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { cn } from "@/lib/cn";
import { FormField } from "./FormField";
import { CalendarIcon } from "./Icons";

export interface DatePickerProps {
  id?: string;
  label?: string;
  hint?: string;
  error?: string;
  /** Selected date in ISO `YYYY-MM-DD` format (or empty string). */
  value: string;
  onChange: (value: string) => void;
  /** Earliest selectable ISO date (`YYYY-MM-DD`). */
  min?: string;
  /** Latest selectable ISO date (`YYYY-MM-DD`). */
  max?: string;
  /** Optional range start (`YYYY-MM-DD`) to visually tint in-range days. */
  rangeStart?: string;
  /** Optional range end (`YYYY-MM-DD`) to visually tint in-range days. */
  rangeEnd?: string;
  placeholder?: string;
  align?: "start" | "end";
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  fieldClassName?: string;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

const MONTH_YEAR_FMT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const DISPLAY_SAME_YEAR_FMT = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const DISPLAY_OTHER_YEAR_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function parseIsoDate(
  iso: string | undefined,
): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.slice(0, 10));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDaysIso(iso: string, delta: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month, parsed.day + delta));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

function formatTriggerValue(iso: string, currentYear: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month, parsed.day));
  return parsed.year === currentYear
    ? DISPLAY_SAME_YEAR_FMT.format(dt)
    : DISPLAY_OTHER_YEAR_FMT.format(dt);
}

function isOutOfBounds(iso: string, min?: string, max?: string): boolean {
  if (min && iso < min) return true;
  if (max && iso > max) return true;
  return false;
}

function getInitialViewMonth(
  value: string,
  min: string | undefined,
  todayIso: string,
): { year: number; month: number } {
  const anchor =
    parseIsoDate(value) ?? parseIsoDate(min) ?? parseIsoDate(todayIso)!;
  return { year: anchor.year, month: anchor.month };
}

/**
 * Reusable editorial date picker styled with Trava's canonical design tokens.
 * Accepts and emits standard `YYYY-MM-DD` strings as a drop-in replacement for
 * native `<input type="date">`, with keyboard grid navigation and range tinting.
 */
export function DatePicker({
  id: providedId,
  label,
  hint,
  error,
  value,
  onChange,
  min,
  max,
  rangeStart,
  rangeEnd,
  placeholder = "Select date",
  align = "start",
  clearable = true,
  disabled = false,
  className,
  fieldClassName,
}: DatePickerProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const dialogId = `${id}-calendar`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = `${id}-error`;

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const [todayIso] = useState(getTodayIso);
  const currentYear = Number(todayIso.slice(0, 4));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() =>
    getInitialViewMonth(value, min, todayIso),
  );
  const [focusedIso, setFocusedIso] = useState<string>(() => value || min || todayIso);

  const closeCalendar = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const openCalendar = () => {
    if (disabled) return;
    const nextView = getInitialViewMonth(value, min, todayIso);
    const nextFocus =
      (value && !isOutOfBounds(value, min, max) ? value : null) ??
      (min && !isOutOfBounds(min, min, max) ? min : null) ??
      todayIso;
    setView(nextView);
    setFocusedIso(nextFocus);
    setOpen(true);
  };

  // Outside click and Escape dismissal
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Move focus to the active day cell when navigating with keyboard
  const focusDayCell = (iso: string) => {
    window.requestAnimationFrame(() => {
      const btn = gridRef.current?.querySelector<HTMLButtonElement>(
        `button[data-iso="${iso}"]`,
      );
      btn?.focus();
    });
  };

  const stepMonth = (delta: number) => {
    setView((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() };
    });
  };

  const selectDate = (iso: string) => {
    if (isOutOfBounds(iso, min, max)) return;
    onChange(iso);
    closeCalendar(true);
  };

  const handleGridKeyDown = (event: KeyboardEvent<HTMLButtonElement>, iso: string) => {
    let nextIso: string | null = null;
    if (event.key === "ArrowRight") nextIso = addDaysIso(iso, 1);
    else if (event.key === "ArrowLeft") nextIso = addDaysIso(iso, -1);
    else if (event.key === "ArrowDown") nextIso = addDaysIso(iso, 7);
    else if (event.key === "ArrowUp") nextIso = addDaysIso(iso, -7);
    else if (event.key === "Home") {
      const parsed = parseIsoDate(iso);
      if (parsed) {
        const dow = new Date(Date.UTC(parsed.year, parsed.month, parsed.day)).getUTCDay();
        nextIso = addDaysIso(iso, -dow);
      }
    } else if (event.key === "End") {
      const parsed = parseIsoDate(iso);
      if (parsed) {
        const dow = new Date(Date.UTC(parsed.year, parsed.month, parsed.day)).getUTCDay();
        nextIso = addDaysIso(iso, 6 - dow);
      }
    } else if (event.key === "PageDown") {
      const parsed = parseIsoDate(iso);
      if (parsed) {
        const dt = new Date(Date.UTC(parsed.year, parsed.month + 1, parsed.day));
        nextIso = toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
      }
    } else if (event.key === "PageUp") {
      const parsed = parseIsoDate(iso);
      if (parsed) {
        const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
        nextIso = toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
      }
    }

    if (nextIso) {
      event.preventDefault();
      const parsed = parseIsoDate(nextIso);
      if (parsed) {
        setView({ year: parsed.year, month: parsed.month });
      }
      setFocusedIso(nextIso);
      focusDayCell(nextIso);
    }
  };

  // Build calendar cells for the current month
  const firstDayOfMonth = new Date(Date.UTC(view.year, view.month, 1));
  const startOffset = firstDayOfMonth.getUTCDay();
  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const monthLabel = MONTH_YEAR_FMT.format(firstDayOfMonth);

  const cells: Array<{ iso: string; day: number } | null> = [];
  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ iso: toIsoDate(view.year, view.month, day), day });
  }

  const effectiveRangeStart =
    rangeStart && rangeEnd && rangeStart <= rangeEnd ? rangeStart : undefined;
  const effectiveRangeEnd =
    rangeStart && rangeEnd && rangeStart <= rangeEnd ? rangeEnd : undefined;

  const isInvalid = Boolean(error);
  const describedBy = cn(hintId, isInvalid ? errorId : undefined) || undefined;
  const todayDisabled = isOutOfBounds(todayIso, min, max);

  const control = (
    <div ref={rootRef} className="datepicker-root">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? closeCalendar(false) : openCalendar())}
        className={cn(
          "input datepicker-trigger",
          !value && "is-placeholder",
          isInvalid && "is-invalid",
          className,
        )}
      >
        <span className="datepicker-trigger-text tabular-val">
          {value ? formatTriggerValue(value, currentYear) : placeholder}
        </span>
        <CalendarIcon size={15} className="datepicker-trigger-icon" />
      </button>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label={label ? `Choose ${label.toLowerCase()}` : "Choose date"}
          className={cn(
            "datepicker-popover",
            align === "end" && "is-align-end",
          )}
        >
          <div className="datepicker-header">
            <button
              type="button"
              className="datepicker-nav-btn"
              aria-label="Previous month"
              onClick={() => stepMonth(-1)}
            >
              ‹
            </button>
            <span className="datepicker-month" aria-live="polite">
              {monthLabel}
            </span>
            <button
              type="button"
              className="datepicker-nav-btn"
              aria-label="Next month"
              onClick={() => stepMonth(1)}
            >
              ›
            </button>
          </div>

          <div className="datepicker-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day} className="datepicker-weekday">
                {day}
              </span>
            ))}
          </div>

          <div ref={gridRef} role="grid" className="datepicker-grid">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <span key={`empty-${idx}`} aria-hidden="true" />;
              }

              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              const isDisabled = isOutOfBounds(cell.iso, min, max);
              const isInRange = Boolean(
                effectiveRangeStart &&
                  effectiveRangeEnd &&
                  cell.iso > effectiveRangeStart &&
                  cell.iso < effectiveRangeEnd,
              );
              const isRangeEndpoint =
                cell.iso === effectiveRangeStart ||
                cell.iso === effectiveRangeEnd;
              const isFocusable = cell.iso === focusedIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  data-iso={cell.iso}
                  disabled={isDisabled}
                  tabIndex={isFocusable ? 0 : -1}
                  aria-pressed={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={formatTriggerValue(cell.iso, currentYear)}
                  onClick={() => selectDate(cell.iso)}
                  onKeyDown={(e) => handleGridKeyDown(e, cell.iso)}
                  className={cn(
                    "datepicker-day tabular-val",
                    isToday && "is-today",
                    isInRange && "is-in-range",
                    isRangeEndpoint && "is-range-endpoint",
                    isSelected && "is-selected",
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="datepicker-footer">
            <button
              type="button"
              className="datepicker-foot-btn"
              disabled={todayDisabled}
              onClick={() => selectDate(todayIso)}
            >
              Today
            </button>

            {clearable && value && (
              <button
                type="button"
                className="datepicker-foot-btn is-quiet"
                onClick={() => {
                  onChange("");
                  closeCalendar(true);
                }}
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (!label) return control;

  return (
    <FormField
      label={label}
      htmlFor={id}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      className={fieldClassName}
    >
      {control}
    </FormField>
  );
}
