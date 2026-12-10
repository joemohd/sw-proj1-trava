"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Dialog, Textarea, useToast } from "@/components/ui";
import { ApiError, createReport, REPORT_REASON_MAX_LENGTH } from "@/lib/api";
import { loginWithNext } from "@/lib/routes";
import { describeApiError } from "../itinerary-helpers";

export interface ReportItineraryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itineraryId: string;
  currentPath: string;
}

/** GEN-09: report a public itinerary to the moderators (POST /api/reports). */
export function ReportItineraryDialog({
  open,
  onOpenChange,
  itineraryId,
  currentPath,
}: ReportItineraryDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const formId = `report-itinerary-${itineraryId}`;

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting && !nextOpen) return;
    if (!nextOpen) {
      setReason("");
      setError(undefined);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const trimmed = reason.trim();
    if (!trimmed) {
      setError("Tell us why you are reporting this itinerary.");
      return;
    }
    if (trimmed.length > REPORT_REASON_MAX_LENGTH) {
      setError(`Keep the reason to ${REPORT_REASON_MAX_LENGTH.toLocaleString()} characters or fewer.`);
      return;
    }

    setError(undefined);
    setSubmitting(true);
    try {
      await createReport({ targetType: "itinerary", targetId: itineraryId, reason: trimmed });
      toast("Report sent to the moderators");
      setSubmitting(false);
      handleOpenChange(false);
      return;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(loginWithNext(currentPath));
      } else if (err instanceof ApiError && err.status === 409) {
        setError("You have already reported this itinerary.");
      } else {
        setError(describeApiError(err, "Your report could not be sent. Try again."));
      }
    }
    setSubmitting(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Moderation"
      title="Report itinerary"
      lightDismiss={!submitting}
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
            status={submitting ? "pending" : "idle"}
            pendingLabel="Sending…"
          >
            Send report
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="itn-dialog-form">
        <p className="itn-dialog-copy">
          Tell the moderators what is wrong with this itinerary. Reports are reviewed privately.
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
