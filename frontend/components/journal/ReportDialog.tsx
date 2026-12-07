"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ApiError,
  createReport,
  REPORT_REASON_MAX_LENGTH,
} from "@/lib/api";
import {
  Button,
  Dialog,
  LinkButton,
  Textarea,
  useToast,
} from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext } from "@/lib/routes";

export interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: "post" | "comment";
  targetId: string;
  currentPath: string;
}

/**
 * Reusable moderation report dialog for posts and comments (GEN-09, GEN-02, ACC-10).
 */
export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  currentPath,
}: ReportDialogProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const entityLabel = targetType === "post" ? "post" : "comment";
  const formId = `report-form-${targetType}-${targetId}`;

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
      setError("Please describe why you are reporting this item.");
      return;
    }
    if (trimmed.length > REPORT_REASON_MAX_LENGTH) {
      setError(
        `Reason must be ${REPORT_REASON_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }

    setError(undefined);
    setSubmitting(true);
    try {
      await createReport({
        targetType,
        targetId,
        reason: trimmed,
      });
      toast(`Report submitted for this ${entityLabel}.`);
      handleOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleOpenChange(false);
          router.push(loginWithNext(currentPath));
          return;
        }
        if (err.status === 409) {
          setError(`You have already reported this ${entityLabel}.`);
          return;
        }
        setError(
          err.messages.join(" ") ||
            "Could not submit report. Please try again.",
        );
      } else {
        setError("Could not submit report. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="Moderation"
      title={`Report ${entityLabel}`}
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
            pendingLabel="Submitting…"
          >
            Submit report
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={handleSubmit}
        noValidate
        className="journal-dialog-form"
      >
        <p className="journal-dialog-copy">
          Tell our moderation team what is wrong with this {entityLabel}. Reports
          are reviewed privately.
        </p>

        <Textarea
          label="Reason"
          hint={`Required — between 1 and ${REPORT_REASON_MAX_LENGTH.toLocaleString()} characters.`}
          placeholder="Explain why this content violates community guidelines"
          rows={4}
          maxLength={REPORT_REASON_MAX_LENGTH}
          showCounter
          required
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(undefined);
          }}
          error={error}
          disabled={submitting}
        />
      </form>
    </Dialog>
  );
}

export interface ReportPostButtonProps {
  postId: string;
  currentPath: string;
}

/**
 * Trigger button + dialog for reporting a published post (GEN-09, ACC-10).
 */
export function ReportPostButton({
  postId,
  currentPath,
}: ReportPostButtonProps) {
  const router = useRouter();
  const user = useCachedAuthUser();
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (!user) {
      router.push(loginWithNext(currentPath));
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <LinkButton tone="quiet" onClick={handleClick}>
        Report post
      </LinkButton>

      <ReportDialog
        open={open}
        onOpenChange={setOpen}
        targetType="post"
        targetId={postId}
        currentPath={currentPath}
      />
    </>
  );
}
