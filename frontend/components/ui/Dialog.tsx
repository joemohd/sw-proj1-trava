"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";

export type DialogVariant = "modal" | "drawer";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant?: DialogVariant;
  /** Optional eyebrow/category label above the dialog title. */
  label?: ReactNode;
  title: ReactNode;
  /** Optional footer slot (e.g. Cancel / Confirm buttons). */
  footer?: ReactNode;
  /** Allow light-dismiss by clicking the backdrop (default true). */
  lightDismiss?: boolean;
  closeLabel?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Native `<dialog>` primitive supporting both centred modals (`variant="modal"`)
 * and right-anchored slide-over drawers (`variant="drawer"`).
 * Uses `closedby="any"` with a pointerdown/pointerup backdrop-click fallback.
 */
export function Dialog({
  open,
  onOpenChange,
  variant = "modal",
  label,
  title,
  footer,
  lightDismiss = true,
  closeLabel,
  className,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const downOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onOpenChange(false);
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  // Fallback for browsers that do not yet implement `closedby="any"`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !lightDismiss) return;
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
  }, [lightDismiss]);

  const resolvedCloseLabel =
    closeLabel ?? (variant === "drawer" ? "Close drawer" : "Close modal");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...(lightDismiss ? ({ closedby: "any" } as Record<string, string>) : {})}
      className={cn(
        "ui-dialog",
        variant === "drawer" && "ui-drawer",
        className,
      )}
    >
      <div className="dialog-header">
        <div>
          {label && <span className="card-label">{label}</span>}
          <h3 id={titleId} className="dialog-title">
            {title}
          </h3>
        </div>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={resolvedCloseLabel}
          onClick={() => dialogRef.current?.close()}
        >
          ✕
        </button>
      </div>

      <div className="dialog-body">{children}</div>

      {footer && <div className="dialog-footer">{footer}</div>}
    </dialog>
  );
}
