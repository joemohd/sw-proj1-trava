"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Dialog, Textarea, useToast } from "@/components/ui";
import { ApiError, createReport, REPORT_REASON_MAX_LENGTH } from "@/lib/api";
import { loginWithNext } from "@/lib/routes";

export interface ReportReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reviewId: string;
  currentPath: string;
}

/**
 * Report a hotel review to moderators (GEN-09): required reason, 1–1000
 * characters; 409 means this user already reported it. Same flow as the
 * journal's ReportDialog, which only supports posts and comments.
 */
export function ReportReviewDialog({ open, onOpenChange, reviewId, currentPath }: ReportReviewDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const formId = `report-review-${reviewId}`;

  const handleOpenChange = (next: boolean) => {
    if (submitting && !next) return;
    if (!next) {
      setReason("");
      setError(undefined);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setError("Tell us what's wrong with this review.");
      return;
    }
    if (trimmed.length > REPORT_REASON_MAX_LENGTH) {
      setError(`Keep the reason to ${REPORT_REASON_MAX_LENGTH} characters or fewer.`);
      return;
    }
    setSubmitting(true);
    try {
      await createReport({ targetType: "review", targetId: reviewId, reason: trimmed });
      toast("Thanks — our moderators will look at this review.");
      setSubmitting(false);
      handleOpenChange(false);
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError && err.status === 401) {
        onOpenChange(false);
        router.push(loginWithNext(currentPath));
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setError("You've already reported this review.");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.messages.join(" ") || "We couldn't send your report. Please try again."
          : "We couldn't send your report. Please try again.",
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Moderation"
      title="Report review"
      lightDismiss={!submitting}
      footer={
        <>
          <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            disabled={submitting}
            status={submitting ? "pending" : "idle"}
            pendingLabel="Sending…"
          >
            Send report
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="hotel-dialog-form">
        <p className="hotel-dialog-copy">
          Reports go privately to Trava&apos;s moderators. The reviewer isn&apos;t told who reported it.
        </p>
        <Textarea
          label="Reason"
          hint={`Required, up to ${REPORT_REASON_MAX_LENGTH.toLocaleString()} characters.`}
          rows={4}
          maxLength={REPORT_REASON_MAX_LENGTH}
          showCounter
          required
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            if (error) setError(undefined);
          }}
          error={error}
          disabled={submitting}
        />
      </form>
    </Dialog>
  );
}
