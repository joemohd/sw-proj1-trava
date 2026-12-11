"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button, Dialog, Input, useToast } from "@/components/ui";
import { ApiError, createAirline, type AdminAccount } from "@/lib/api";
import { validateIataCode } from "@/lib/providers";
import { DropdownSelect, focusFirstInvalidField, ImageUploader } from "../shared";

export interface CreateAirlineDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moderators: AdminAccount[];
  onCreated: () => void;
}

export function CreateAirlineDialog({
  open,
  onOpenChange,
  moderators,
  onCreated,
}: CreateAirlineDialogProps) {
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [iataCode, setIataCode] = useState("");
  const [logoUrls, setLogoUrls] = useState<string[]>([]);
  const [moderatorId, setModeratorId] = useState("");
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

  const resetForm = () => {
    setName("");
    setIataCode("");
    setLogoUrls([]);
    setModeratorId("");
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
    if (!name.trim()) {
      errs.name = "Airline name is required.";
    }
    const codeErr = validateIataCode(iataCode);
    if (codeErr) {
      errs.iataCode = codeErr;
    }
    if (!logoUrls[0]) {
      errs.logoUrl = "Upload an airline logo (JPG or PNG, <= 5 MB).";
    }
    if (!moderatorId) {
      errs.moderatorId = "Select an unassigned airline moderator.";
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
      await createAirline({
        name: name.trim(),
        iataCode: iataCode.trim().toUpperCase(),
        logoUrl: logoUrls[0],
        moderatorId,
      });
      toast(`Airline ${name.trim()} created`);
      handleOpenChange(false);
      onCreated();
    } catch (err) {
      let message = "Could not create airline.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  let moderatorHint: string | undefined;
  if (moderators.length === 0) {
    moderatorHint = "Create an unassigned airline moderator in Accounts first.";
  }

  let submitStatus: "pending" | "idle" = "idle";
  if (submitting) {
    submitStatus = "pending";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      label="New Airline"
      title="Create Airline Profile"
      lightDismiss={!submitting}
      dismissDisabled={submitting}
    >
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
            label="Airline name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearFieldError("name");
            }}
            error={errors.name}
            disableNativeValidation
          />
          <Input
            label="IATA / Airline code"
            required
            placeholder="e.g. MS"
            value={iataCode}
            onChange={(e) => {
              setIataCode(e.target.value.toUpperCase());
              clearFieldError("iataCode");
            }}
            error={errors.iataCode}
            disableNativeValidation
          />
        </div>
        <DropdownSelect
          label="Assigned airline moderator"
          placeholder="Select an unassigned airline moderator"
          value={moderatorId}
          options={moderators.map((m) => ({
            value: m.id,
            label: `${m.fullName} (${m.emailAddress})`,
          }))}
          onChange={(val) => {
            setModeratorId(val);
            clearFieldError("moderatorId");
          }}
          error={errors.moderatorId}
          hint={moderatorHint}
        />
        <ImageUploader
          label="Airline logo"
          hint="1 logo per airline · JPG or PNG up to 5 MB."
          urls={logoUrls}
          onChange={(nextUrls) => {
            setLogoUrls(nextUrls);
            clearFieldError("logoUrl");
          }}
          maxImages={1}
          containPreview
          error={errors.logoUrl}
          disabled={submitting}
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
            Create airline
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
