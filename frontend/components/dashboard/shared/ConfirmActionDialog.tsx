"use client";

import { useState, type ReactNode } from "react";
import { Button, Dialog, Textarea } from "@/components/ui";
import { ApiError } from "@/lib/api";

export interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label?: string;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  destructive?: boolean;
  showReasonField?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  reasonRequired?: boolean;
  /** Throw an Error / ApiError on failure so the dialog stays open and preserves user input. */
  onConfirm: (reason: string) => Promise<void> | void;
}

/**
 * Canonical confirmation dialog for destructive or high-impact actions (GEN-03).
 * Preserves user input and displays inline recovery errors when an action fails.
 */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  label = "Confirm action",
  title,
  description,
  confirmLabel,
  pendingLabel = "Processing…",
  destructive = true,
  showReasonField = false,
  reasonLabel = "Reason (optional)",
  reasonPlaceholder = "Recorded in the audit log",
  reasonRequired = false,
  onConfirm,
}: ConfirmActionDialogProps) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setReason("");
      setReasonError(undefined);
      setSubmitError(undefined);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    const trimmed = reason.trim();
    if (showReasonField && reasonRequired && !trimmed) {
      setReasonError("Please provide a reason before continuing.");
      return;
    }
    if (trimmed.length > 1000) {
      setReasonError("Reason must be 1000 characters or fewer.");
      return;
    }

    setReasonError(undefined);
    setSubmitError(undefined);
    setSubmitting(true);
    try {
      await onConfirm(trimmed);
      setReason("");
      onOpenChange(false);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "The action could not be completed. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label={label}
      title={title}
      lightDismiss={!submitting}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "primary"}
            status={submitting ? "pending" : "idle"}
            pendingLabel={pendingLabel}
            onClick={() => void handleConfirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="role-form-stack">
        <div className="text-sm leading-relaxed text-text-secondary">
          {description}
        </div>
        {submitError && (
          <div className="role-dialog-error" role="alert">
            {submitError}
          </div>
        )}
        {showReasonField && (
          <Textarea
            label={reasonLabel}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError(undefined);
              if (submitError) setSubmitError(undefined);
            }}
            placeholder={reasonPlaceholder}
            maxLength={1000}
            showCounter
            rows={3}
            error={reasonError}
            disabled={submitting}
          />
        )}
      </div>
    </Dialog>
  );
}
