"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Button, FormField } from "@/components/ui";
import { cn } from "@/lib/cn";
import { supportsAnchoredPopover, toAnchorName } from "@/lib/css-features";

interface PartyPopoverProps {
  label: string;
  summary: string;
  error?: string;
  children: ReactNode;
}

export function PartyPopover({ label, summary, error, children }: PartyPopoverProps) {
  const id = useId();
  const panelId = `${id}-panel`;
  const anchorStyle = { "--popover-anchor": toAnchorName("party", id) } as CSSProperties;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wasOpenOnPointerDownRef = useRef(false);
  const [open, setOpen] = useState(false);

  const nativePopover = open && supportsAnchoredPopover();

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) {
      return;
    }
    if (nativePopover) {
      try {
        panel.showPopover();
      } catch {
      }
    }
    panel.focus({ preventScroll: true });
  }, [open, nativePopover]);

  useEffect(() => {
    if (!open || nativePopover) {
      return;
    }
    const dismissOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open, nativePopover]);

  let describedBy: string | undefined;
  if (error) {
    describedBy = `${id}-error`;
  }

  let ariaControls: string | undefined;
  if (open) {
    ariaControls = panelId;
  }

  let popoverMode: "auto" | undefined;
  if (nativePopover) {
    popoverMode = "auto";
  }

  return (
    <FormField label={label} htmlFor={id} error={error} errorId={`${id}-error`} className="trip-search-party">
      <div
        className="trip-party-anchor"
        ref={rootRef}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (nativePopover || event.key !== "Escape" || !open) {
            return;
          }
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
          style={anchorStyle}
          className={cn("input trip-party-trigger", error && "is-invalid")}
          aria-label={`${label}: ${summary}`}
          aria-describedby={describedBy}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={ariaControls}
          onPointerDown={() => {
            wasOpenOnPointerDownRef.current = open;
          }}
          onClick={() => {
            if (wasOpenOnPointerDownRef.current) {
              wasOpenOnPointerDownRef.current = false;
              setOpen(false);
              return;
            }
            setOpen((prev) => !prev);
          }}
        >
          <span className="truncate">{summary}</span>
        </button>

        {open && (
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            popover={popoverMode}
            style={anchorStyle}
            onToggle={(event) => {
              if ((event.nativeEvent as ToggleEvent).newState === "closed") {
                setOpen(false);
              }
            }}
            className="trip-party-popover"
          >
            {children}
            <div className="trip-party-footer">
              <Button variant="primary" size="sm" onClick={() => {
                if (nativePopover && panelRef.current?.matches(":popover-open")) {
                  panelRef.current.hidePopover();
                }
                setOpen(false);
                triggerRef.current?.focus();
              }}>
                Done
              </Button>
            </div>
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
          onClick={() => { if (value > min) {
            onChange(value - 1);
          } }}
        >
          −
        </button>
        <output className="trip-stepper-value tabular-val" aria-label={label}>{value}</output>
        <button
          type="button"
          className="trip-stepper-button"
          aria-label={`Increase ${label.toLowerCase()}`}
          aria-disabled={value >= max}
          onClick={() => { if (value < max) {
            onChange(value + 1);
          } }}
        >
          +
        </button>
      </div>
    </div>
  );
}
