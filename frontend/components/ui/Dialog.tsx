"use client";

import { CloseIcon } from "./Icons";
import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

type DialogVariant = "modal" | "drawer";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant?: DialogVariant;
  label?: ReactNode;
  title: ReactNode;
  titleAs?: "h2" | "h3";
  footer?: ReactNode;
  lightDismiss?: boolean;
  closeLabel?: string;
  /** Keep focus in an in-flight confirmation until the request finishes. */
  dismissDisabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  variant = "modal",
  label,
  title,
  titleAs = "h2",
  footer,
  lightDismiss = true,
  closeLabel,
  dismissDisabled = false,
  className,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const downOutsideRef = useRef(false);
  const closedByStateRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      closedByStateRef.current = true;
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleClose = () => {
      if (closedByStateRef.current) {
        closedByStateRef.current = false;
      } else if (!dialog.open) {
        onOpenChange(false);
      }
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !lightDismiss || dismissDisabled) return;
    if (typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype) {
      return;
    }

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      downOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (downOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      downOutsideRef.current = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dismissDisabled, lightDismiss]);

  let defaultCloseLabel = "Close modal";
  if (variant === "drawer") {
    defaultCloseLabel = "Close drawer";
  }
  const resolvedCloseLabel = closeLabel ?? defaultCloseLabel;

  let closedByValue = "closerequest";
  if (dismissDisabled) {
    closedByValue = "none";
  } else if (lightDismiss) {
    closedByValue = "any";
  }

  const TitleTag = titleAs;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: closedByValue } as Record<string, string>)}
      onCancel={(event) => {
        event.preventDefault();
        if (!dismissDisabled) {
          onOpenChange(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          if (!dismissDisabled) {
            onOpenChange(false);
          }
        }
      }}
      className={cn(
        "ui-dialog",
        variant === "drawer" && "ui-drawer",
        className,
      )}
    >
      <div className="dialog-header">
        <div>
          {label && <span className="card-label">{label}</span>}
          <TitleTag id={titleId} className="dialog-title">
            {title}
          </TitleTag>
        </div>
        <Button
          variant="icon"
          aria-label={resolvedCloseLabel}
          disabled={dismissDisabled}
          onClick={() => onOpenChange(false)}
        >
          <CloseIcon />
        </Button>
      </div>

      <div className="dialog-body">{children}</div>

      {footer && <div className="dialog-footer">{footer}</div>}
    </dialog>
  );
}
