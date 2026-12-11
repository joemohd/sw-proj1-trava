"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import {
  ApiError,
  createReport,
  REPORT_REASON_MAX_LENGTH,
  type ReportTargetType,
} from "@/lib/api";
import { loginWithNext } from "@/lib/routes";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Textarea } from "./FormField";
import { useToast } from "./Toast";

export interface ReportContentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetId: string;
  currentPath: string;
  formClassName?: string;
  copyClassName?: string;
  description?: string;
}

const ENTITY_LABEL: Record<ReportTargetType, string> = {
  post: "post",
  comment: "comment",
  review: "review",
  itinerary: "itinerary",
};

export function ReportContentDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  currentPath,
  formClassName = "grid gap-4",
  copyClassName = "text-sm text-text-secondary m-0",
  description,
}: ReportContentDialogProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const entityLabel = ENTITY_LABEL[targetType];
  const formId = useId();

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting && !nextOpen) {
      return;
    }
    if (!nextOpen) {
      setReason("");
      setError(undefined);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const trimmed = reason.trim();
    if (!trimmed) {
      setError(`Tell us what is wrong with this ${entityLabel}.`);
      return;
    }
    if (trimmed.length > REPORT_REASON_MAX_LENGTH) {
      setError(
        `Keep the reason to ${REPORT_REASON_MAX_LENGTH.toLocaleString()} characters or fewer.`,
      );
      return;
    }

    setError(undefined);
    setSubmitting(true);
    try {
      await createReport({ targetType, targetId, reason: trimmed });
      toast(`Report sent to our moderators for this ${entityLabel}`);
      setSubmitting(false);
      setReason("");
      onOpenChange(false);
      return;
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError && err.status === 401) {
        onOpenChange(false);
        router.push(loginWithNext(currentPath));
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setError(`You have already reported this ${entityLabel}.`);
        return;
      }
      let errorMessage = "We couldn't send your report. Please try again.";
      if (err instanceof ApiError) {
        errorMessage = err.messages.join(" ") || "We couldn't send your report. Please try again.";
      }
      setError(errorMessage);
    }
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Moderation"
      title={`Report ${entityLabel}`}
      lightDismiss={!submitting}
      dismissDisabled={submitting}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="sm"
            disabled={submitting}
            status={submitStatus}
            pendingLabel="Sending…"
          >
            Send report
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className={formClassName}>
        <p className={copyClassName}>
          {description ??
            `Tell our moderation team what is wrong with this ${entityLabel}. Reports are reviewed privately.`}
        </p>
        <Textarea
          label="Reason"
          hint={`Required, up to ${REPORT_REASON_MAX_LENGTH.toLocaleString()} characters.`}
          placeholder="Explain why this content violates community guidelines"
          rows={4}
          maxLength={REPORT_REASON_MAX_LENGTH}
          showCounter
          required
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) {
              setError(undefined);
            }
          }}
          error={error}
          disabled={submitting}
        />
      </form>
    </Dialog>
  );
}
