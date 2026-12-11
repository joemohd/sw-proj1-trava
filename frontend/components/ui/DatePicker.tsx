"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { cn } from "@/lib/cn";
import { supportsAnchoredPopover, toAnchorName } from "@/lib/css-features";
import { FormField } from "./FormField";
import { CalendarIcon } from "./Icons";

export interface DatePickerProps {
  id?: string;
  label?: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  rangeStart?: string;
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

interface ParsedIsoDate {
  year: number;
  month: number;
  day: number;
}

interface CalendarDayCell {
  iso: string;
  day: number;
}

function parseIsoDate(
  iso: string | undefined,
): ParsedIsoDate | null {
  if (!iso) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.slice(0, 10));
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function addDaysIso(iso: string, delta: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso;
  }
  const dt = new Date(Date.UTC(parsed.year, parsed.month, parsed.day + delta));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

function formatTriggerValue(iso: string, currentYear: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) {
    return iso;
  }
  const dt = new Date(Date.UTC(parsed.year, parsed.month, parsed.day));
  if (parsed.year === currentYear) {
    return DISPLAY_SAME_YEAR_FMT.format(dt);
  }
  return DISPLAY_OTHER_YEAR_FMT.format(dt);
}

function isOutOfBounds(iso: string, min?: string, max?: string): boolean {
  if (min && iso < min) {
    return true;
  }
  if (max && iso > max) {
    return true;
  }
  return false;
}

function boundDate(iso: string, min?: string, max?: string): string {
  if (min && iso < min) {
    return min;
  }
  if (max && iso > max) {
    return max;
  }
  return iso;
}

function shiftMonth(iso: string, delta: number): string {
  const { year, month, day } = parseIsoDate(iso)!;
  const target = new Date(Date.UTC(year, month + delta, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return toIsoDate(targetYear, targetMonth, Math.min(day, lastDay));
}

export function DatePicker({
  id: providedId,
  label,
  hint,
  error,
  value,
  onChange,
  min: earliest,
  max: latest,
  rangeStart,
  rangeEnd,
  placeholder = "Select date",
  align = "start",
  clearable = true,
  disabled = false,
  className,
  fieldClassName,
}: DatePickerProps) {
  let min: string | undefined;
  if (parseIsoDate(earliest)) {
    min = earliest?.slice(0, 10);
  }
  let max: string | undefined;
  if (parseIsoDate(latest)) {
    max = latest?.slice(0, 10);
  }
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const dialogId = `${id}-calendar`;
  const anchorStyle = { "--popover-anchor": toAnchorName("dp", id) } as CSSProperties;
  let hintId: string | undefined;
  if (hint) {
    hintId = `${id}-hint`;
  }
  const errorId = `${id}-error`;

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const focusGridOnChangeRef = useRef(true);
  const wasOpenOnPointerDownRef = useRef(false);

  const [todayIso] = useState(getTodayIso);
  const currentYear = Number(todayIso.slice(0, 4));
  const [open, setOpen] = useState(false);
  const [cursor, setFocusedIso] = useState(() => {
    let initialIso = todayIso;
    if (parseIsoDate(value)) {
      initialIso = value.slice(0, 10);
    }
    return boundDate(initialIso, min, max);
  });
  const focusedIso = boundDate(cursor, min, max);
  const view = parseIsoDate(focusedIso)!;

  const closeCalendar = (restoreFocus = false) => {
    try {
      popoverRef.current?.hidePopover();
    } catch {
    }
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const openCalendar = () => {
    if (disabled) {
      return;
    }
    let targetIso = todayIso;
    if (parseIsoDate(value)) {
      targetIso = value.slice(0, 10);
    }
    const nextFocus = boundDate(targetIso, min, max);
    focusGridOnChangeRef.current = true;
    setFocusedIso(nextFocus);
    setOpen(true);
  };

  const nativePopover = open && supportsAnchoredPopover();

  useLayoutEffect(() => {
    const popover = popoverRef.current;
    if (!open || !popover || !nativePopover) {
      return;
    }
    try {
      popover.showPopover();
    } catch {
    }
  }, [open, nativePopover]);

  useEffect(() => {
    if (!open || nativePopover) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && rootRef.current?.contains(event.target as Node)) {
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
  }, [open, nativePopover]);

  useLayoutEffect(() => {
    if (open && focusGridOnChangeRef.current) {
      gridRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
    }
  }, [open, focusedIso]);

  useLayoutEffect(() => {
    const popover = popoverRef.current;
    if (!open || !popover || nativePopover) {
      return;
    }
    const fitViewport = () => {
      popover.style.removeProperty("--datepicker-shift");
      const { left, right } = popover.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const shift = Math.max(0, -left) - Math.max(0, right - viewportWidth);
      popover.style.setProperty("--datepicker-shift", `${shift}px`);
    };
    fitViewport();
    window.addEventListener("resize", fitViewport);
    return () => window.removeEventListener("resize", fitViewport);
  }, [open, nativePopover]);

  const stepMonth = (delta: number) => {
    focusGridOnChangeRef.current = false;
    setFocusedIso(boundDate(shiftMonth(focusedIso, delta), min, max));
  };

  const selectDate = (iso: string) => {
    if (isOutOfBounds(iso, min, max)) {
      return;
    }
    onChange(iso);
    closeCalendar(true);
  };

  const handleGridKeyDown = (event: KeyboardEvent<HTMLButtonElement>, iso: string) => {
    focusGridOnChangeRef.current = true;
    let nextIso: string | null = null;
    if (event.key === "ArrowRight") {
      nextIso = addDaysIso(iso, 1);
    }
    else if (event.key === "ArrowLeft") {
      nextIso = addDaysIso(iso, -1);
    }
    else if (event.key === "ArrowDown") {
      nextIso = addDaysIso(iso, 7);
    }
    else if (event.key === "ArrowUp") {
      nextIso = addDaysIso(iso, -7);
    }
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
    } else if (event.key === "PageDown" || event.key === "PageUp") {
      let direction = -1;
      if (event.key === "PageDown") {
        direction = 1;
      }
      let monthStep = 1;
      if (event.shiftKey) {
        monthStep = 12;
      }
      nextIso = shiftMonth(iso, direction * monthStep);
    }

    if (nextIso) {
      event.preventDefault();
      setFocusedIso(boundDate(nextIso, min, max));
    }
  };

  const firstDayOfMonth = new Date(Date.UTC(view.year, view.month, 1));
  const startOffset = firstDayOfMonth.getUTCDay();
  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const monthLabel = MONTH_YEAR_FMT.format(firstDayOfMonth);

  const cells: Array<CalendarDayCell | null> = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ iso: toIsoDate(view.year, view.month, day), day });
  }

  let effectiveRangeStart: string | undefined;
  let effectiveRangeEnd: string | undefined;
  if (rangeStart && rangeEnd && rangeStart <= rangeEnd) {
    effectiveRangeStart = rangeStart;
    effectiveRangeEnd = rangeEnd;
  }

  const isInvalid = Boolean(error);
  let errorDescribedBy: string | undefined;
  if (isInvalid) {
    errorDescribedBy = errorId;
  }
  const describedBy = cn(hintId, errorDescribedBy) || undefined;
  const todayDisabled = isOutOfBounds(todayIso, min, max);

  let triggerAriaControls: string | undefined;
  if (open) {
    triggerAriaControls = dialogId;
  }

  let triggerDisplayText = placeholder;
  if (value) {
    triggerDisplayText = formatTriggerValue(value, currentYear);
  }

  let popoverAriaLabel = "Choose date";
  if (label) {
    popoverAriaLabel = `Choose ${label.toLowerCase()}`;
  }

  let popoverAttr: "auto" | undefined;
  if (nativePopover) {
    popoverAttr = "auto";
  }

  const control = (
    <div
      ref={rootRef}
      className="datepicker-root"
      onBlur={(event) => {
        if (nativePopover) {
          return;
        }
        if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          closeCalendar();
        }
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        style={anchorStyle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={triggerAriaControls}
        aria-describedby={describedBy}
        onPointerDown={() => {
          wasOpenOnPointerDownRef.current = open;
        }}
        onClick={() => {
          if (wasOpenOnPointerDownRef.current) {
            wasOpenOnPointerDownRef.current = false;
            closeCalendar(false);
            return;
          }
          if (open) {
            closeCalendar(false);
          }
          else {
            openCalendar();
          }
        }}
        className={cn(
          "input datepicker-trigger",
          !value && "is-placeholder",
          isInvalid && "is-invalid",
          className,
        )}
      >
        <span className="datepicker-trigger-text tabular-val">
          {triggerDisplayText}
        </span>
        <CalendarIcon size={15} className="datepicker-trigger-icon" />
      </button>

      {open && (
        <div
          ref={popoverRef}
          id={dialogId}
          role="dialog"
          aria-label={popoverAriaLabel}
          popover={popoverAttr}
          style={anchorStyle}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closeCalendar(true);
            }
          }}
          onToggle={(event) => {
            if ((event.nativeEvent as ToggleEvent).newState === "closed") {
              setOpen(false);
              if (
                document.activeElement === document.body ||
                popoverRef.current?.contains(document.activeElement)
              ) {
                triggerRef.current?.focus();
              }
            }
          }}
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
              disabled={min?.slice(0, 7) === focusedIso.slice(0, 7)}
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
              disabled={max?.slice(0, 7) === focusedIso.slice(0, 7)}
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

          <div ref={gridRef} role="group" aria-label={monthLabel} className="datepicker-grid">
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
              let tabIndex = -1;
              if (isFocusable) {
                tabIndex = 0;
              }
              let ariaCurrent: "date" | undefined;
              if (isToday) {
                ariaCurrent = "date";
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  data-iso={cell.iso}
                  disabled={isDisabled}
                  tabIndex={tabIndex}
                  aria-pressed={isSelected}
                  aria-current={ariaCurrent}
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

  if (!label) {
    return control;
  }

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
