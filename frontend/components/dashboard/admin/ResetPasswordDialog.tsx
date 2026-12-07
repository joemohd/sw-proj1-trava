"use client";

import { useState, type FormEvent } from "react";
import { Button, Dialog, Input, useToast } from "@/components/ui";
import { ApiError, resetAccountPassword, type AdminAccount } from "@/lib/api";
import { newPasswordError } from "@/lib/auth/validation";

export interface ResetPasswordDialogProps {
  account: AdminAccount | null;
  onClose: () => void;
}

/**
 * Admin Temporary Password Reset Dialog (ACC-07a).
 * Consumes canonical password rules from `@/lib/auth/validation`.
 */
export function ResetPasswordDialog({
  account,
  onClose,
}: ResetPasswordDialogProps) {
  const { toast } = useToast();
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setTemporaryPassword("");
      setError(undefined);
      onClose();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!account) return;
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
      handleOpenChange(false);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reset password.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(account)}
      onOpenChange={handleOpenChange}
      label="Password Reset"
      title={`Reset password for ${account?.fullName ?? ""}`}
      lightDismiss={!submitting}
    >
      <form
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        <p className="m-0 text-sm text-text-secondary">
          Setting a temporary password revokes all active sessions and requires
          the account holder to choose a new password at their next login.
        </p>
        <Input
          label="Temporary password"
          type="password"
          required
          hint="Min 8 characters, at least 1 letter and 1 digit."
          value={temporaryPassword}
          onChange={(e) => {
            setTemporaryPassword(e.target.value);
            if (error) setError(undefined);
          }}
          error={error}
          disableNativeValidation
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
            status={submitting ? "pending" : "idle"}
            pendingLabel="Resetting…"
          >
            Set temporary password
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
