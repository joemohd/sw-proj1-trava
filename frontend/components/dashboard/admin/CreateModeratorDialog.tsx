"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Dialog, Input, useToast } from "@/components/ui";
import { DropdownSelect } from "../shared";
import {
  ApiError,
  createModerator,
  listAdminProviders,
  type AdminProviderItem,
} from "@/lib/api";
import {
  newPasswordError,
  USERNAME_MAX,
  USERNAME_MIN,
  validateEmail,
} from "@/lib/auth/validation";

const USERNAME_PATTERN = /^[a-zA-Z0-9._]+$/;

export interface CreateModeratorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function CreateModeratorDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateModeratorDialogProps) {
  const { toast } = useToast();
  const [providers, setProviders] = useState<AdminProviderItem[]>([]);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [role, setRole] = useState<"hotel moderator" | "airline moderator">(
    "hotel moderator",
  );
  const [providerId, setProviderId] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    (async () => {
      try {
        const firstPage = await listAdminProviders(
          { page: 1 },
          { signal: controller.signal },
        );
        const allItems = [...firstPage.items];
        for (let p = 2; p <= firstPage.totalPages; p += 1) {
          if (controller.signal.aborted) {
            return;
          }
          const nextPage = await listAdminProviders(
            { page: p },
            { signal: controller.signal },
          );
          allItems.push(...nextPage.items);
        }
        if (!controller.signal.aborted) {
          setProviders(allItems);
        }
      } catch {
        // Ignore provider load errors
      }
    })();
    return () => controller.abort();
  }, [open]);

  const resetForm = () => {
    setFullName("");
    setUsername("");
    setEmailAddress("");
    setRole("hotel moderator");
    setProviderId("");
    setTemporaryPassword("");
    setErrors({});
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!fullName.trim()) {
      errs.fullName = "Full name is required.";
    }
    const emailErr = validateEmail(emailAddress);
    if (emailErr) {
      errs.emailAddress = emailErr;
    }

    const trimmedUsername = username.trim();
    if (trimmedUsername) {
      if (
        trimmedUsername.length < USERNAME_MIN ||
        trimmedUsername.length > USERNAME_MAX ||
        !USERNAME_PATTERN.test(trimmedUsername)
      ) {
        errs.username = `Username must be ${USERNAME_MIN}–${USERNAME_MAX} characters (letters, numbers, dots, underscores).`;
      }
    }

    const pwdErr = newPasswordError(temporaryPassword);
    if (pwdErr) {
      errs.temporaryPassword = pwdErr;
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const payload: Parameters<typeof createModerator>[0] = {
        fullName: fullName.trim(),
        emailAddress: emailAddress.trim(),
        role,
        temporaryPassword,
      };
      if (trimmedUsername) {
        payload.username = trimmedUsername;
      }
      if (providerId) {
        payload.providerId = providerId;
      }
      await createModerator(payload);
      toast(
        "Moderator account created. They must change their password at first login.",
      );
      handleOpenChange(false);
      onCreated();
    } catch (err) {
      let message = "Could not create moderator account.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      toast(message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProviders = providers.filter((p) => {
    if (role === "airline moderator") {
      return p.type === "airline";
    }
    return p.type === "hotel";
  });

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="New Moderator"
      title="Create Moderator Account"
      lightDismiss={!submitting}
    >
      <form
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="role-form-grid-2">
          <Input
            label="Full name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={errors.fullName}
            disableNativeValidation
          />
          <Input
            label="Username (optional)"
            placeholder="Derived from email if blank"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={errors.username}
            disableNativeValidation
          />
        </div>
        <Input
          label="Email address"
          type="email"
          required
          value={emailAddress}
          onChange={(e) => setEmailAddress(e.target.value)}
          error={errors.emailAddress}
          disableNativeValidation
        />
        <div className="role-form-grid-2">
          <DropdownSelect
            label="Moderator role"
            value={role}
            options={[
              { value: "hotel moderator", label: "Hotel Moderator" },
              { value: "airline moderator", label: "Airline Moderator" },
            ]}
            onChange={(val) => {
              setRole(val as "hotel moderator" | "airline moderator");
              setProviderId("");
            }}
          />
          <DropdownSelect
            label="Assigned provider (optional)"
            value={providerId}
            options={[
              { value: "", label: "Assign later" },
              ...filteredProviders.map((p) => {
                let label = p.name;
                if (p.iataCode) {
                  label = `${p.name} (${p.iataCode})`;
                }
                return {
                  value: p.id,
                  label,
                };
              }),
            ]}
            onChange={setProviderId}
          />
        </div>
        <Input
          label="Temporary password"
          type="password"
          required
          hint="Min 8 characters, at least 1 letter and 1 digit. Required to change on first login."
          value={temporaryPassword}
          onChange={(e) => setTemporaryPassword(e.target.value)}
          error={errors.temporaryPassword}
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
            variant="primary"
            status={submitStatus}
            pendingLabel="Creating…"
          >
            Create moderator
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
