"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Button,
  Dialog,
  Input,
  SegmentedControl,
  useToast,
  type SelectOption,
} from "@/components/ui";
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
import { DropdownSelect, focusFirstInvalidField } from "../shared";
import {
  TemporaryPasswordField,
  TemporaryPasswordHandoff,
} from "./TemporaryPasswordControls";

const USERNAME_PATTERN = /^[a-zA-Z0-9._]+$/;

interface CreatedModeratorHandoff {
  fullName: string;
  emailAddress: string;
  temporaryPassword: string;
}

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
  const formRef = useRef<HTMLFormElement>(null);
  const [providers, setProviders] = useState<AdminProviderItem[]>([]);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [role, setRole] = useState<"hotel moderator" | "airline moderator">(
    "hotel moderator",
  );
  const [providerId, setProviderId] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [createdHandoff, setCreatedHandoff] =
    useState<CreatedModeratorHandoff | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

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
    setCreatedHandoff(null);
    setErrors({});
    setSubmitError(null);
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
      focusFirstInvalidField(formRef.current);
      return;
    }

    setErrors({});
    setSubmitError(null);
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
      setCreatedHandoff({
        fullName: fullName.trim(),
        emailAddress: emailAddress.trim(),
        temporaryPassword,
      });
      onCreated();
    } catch (err) {
      let message = "Could not create moderator account.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProviders = providers
    .filter((p) => {
      if (p.moderatorId || p.moderator) {
        return false;
      }
      if (role === "airline moderator") {
        return p.type === "airline";
      }
      return p.type === "hotel";
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const providerOptions: SelectOption[] = [
    { value: "", label: "Assign later" },
    ...filteredProviders.map((p) => {
      const annotations: string[] = [];
      if (p.iataCode) {
        annotations.push(p.iataCode);
      }
      if (p.status === "deactivated") {
        annotations.push("Deactivated");
      }
      let label = p.name;
      if (annotations.length > 0) {
        label = `${p.name} (${annotations.join(" · ")})`;
      }
      return {
        value: p.id,
        label,
      };
    }),
  ];

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  let dialogBody: ReactNode;
  if (createdHandoff) {
    dialogBody = (
      <TemporaryPasswordHandoff
        summary={
          <>
            Moderator account created for{" "}
            <strong className="text-text-primary">
              {createdHandoff.fullName}
            </strong>{" "}
            ({createdHandoff.emailAddress}). Share this temporary password
            securely—they will be required to change it at first login.
          </>
        }
        temporaryPassword={createdHandoff.temporaryPassword}
        onDone={() => handleOpenChange(false)}
      />
    );
  } else {
    dialogBody = (
      <form
        ref={formRef}
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        {submitError && (
          <div className="role-dialog-error" role="alert">
            {submitError}
          </div>
        )}
        <div className="role-form-grid-2">
          <Input
            label="Full name"
            required
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              clearFieldError("fullName");
            }}
            error={errors.fullName}
            disableNativeValidation
          />
          <Input
            label="Username (optional)"
            placeholder="Derived from email if blank"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              clearFieldError("username");
            }}
            error={errors.username}
            disableNativeValidation
          />
        </div>
        <Input
          label="Email address"
          type="email"
          required
          value={emailAddress}
          onChange={(e) => {
            setEmailAddress(e.target.value);
            clearFieldError("emailAddress");
          }}
          error={errors.emailAddress}
          disableNativeValidation
        />
        <div className="role-form-grid-2">
          <SegmentedControl
            name="moderator-role"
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
            options={providerOptions}
            onChange={setProviderId}
          />
        </div>
        <TemporaryPasswordField
          value={temporaryPassword}
          hint="Min 8 characters, at least 1 letter and 1 digit. Required to change on first login."
          disabled={submitting}
          onChange={(val) => {
            setTemporaryPassword(val);
            clearFieldError("temporaryPassword");
          }}
          error={errors.temporaryPassword}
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
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="New Moderator"
      title="Create Moderator Account"
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
      {dialogBody}
    </Dialog>
  );
}
