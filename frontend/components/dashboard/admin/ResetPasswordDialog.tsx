"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button, Dialog, useToast } from "@/components/ui";
import { ApiError, resetAccountPassword, type AdminAccount } from "@/lib/api";
import { newPasswordError } from "@/lib/auth/validation";
import {
  TemporaryPasswordField,
  TemporaryPasswordHandoff,
} from "./TemporaryPasswordControls";

export interface ResetPasswordDialogProps {
  account: AdminAccount | null;
  onClose: () => void;
}

export function ResetPasswordDialog({
  account,
  onClose,
}: ResetPasswordDialogProps) {
  const { toast } = useToast();
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [completedPassword, setCompletedPassword] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setTemporaryPassword("");
      setCompletedPassword(null);
      setError(undefined);
      onClose();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!account) {
      return;
    }
    const pwdErr = newPasswordError(temporaryPassword);
    if (pwdErr) {
      setError(pwdErr);
      return;
    }

    setError(undefined);
    setSubmitting(true);
    try {
      await resetAccountPassword(account.id, temporaryPassword);
      toast(
        `Temporary password set for ${account.fullName}. Active sessions were revoked.`,
      );
      setCompletedPassword(temporaryPassword);
    } catch (err) {
      let message = "Could not reset password.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  let dialogBody: ReactNode;
  if (completedPassword && account) {
    dialogBody = (
      <TemporaryPasswordHandoff
        summary={
          <>
            A temporary password has been set for{" "}
            <strong className="text-text-primary">{account.fullName}</strong> (
            {account.emailAddress}). All active sessions were revoked and they
            must choose a new password at their next login.
          </>
        }
        temporaryPassword={completedPassword}
        onDone={() => handleOpenChange(false)}
      />
    );
  } else {
    dialogBody = (
      <form
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        <p className="m-0 text-sm text-text-secondary">
          Setting a temporary password revokes all active sessions and requires
          the account holder to choose a new password at their next login.
        </p>
        <TemporaryPasswordField
          value={temporaryPassword}
          hint="Min 8 characters, at least 1 letter and 1 digit."
          disabled={submitting}
          onChange={(val) => {
            setTemporaryPassword(val);
            if (error) {
              setError(undefined);
            }
          }}
          error={error}
        />
        <div className="role-actions-row pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="destructive"
            status={submitStatus}
            pendingLabel="Resetting…"
          >
            Set temporary password
          </Button>
        </div>
      </form>
    );
  }

  return (
    <Dialog
      open={Boolean(account)}
      onOpenChange={handleOpenChange}
      label="Password Reset"
      title={`Reset password for ${account?.fullName ?? ""}`}
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
      {dialogBody}
    </Dialog>
  );
}
