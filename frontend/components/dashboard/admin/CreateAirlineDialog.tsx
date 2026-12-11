"use client";

import { useState, type FormEvent } from "react";
import { Button, Dialog, Input, useToast } from "@/components/ui";
import { ApiError, createAirline, type AdminAccount } from "@/lib/api";
import { validateIataCode } from "@/lib/providers";
import { DropdownSelect, ImageUploader } from "../shared";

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
  const [name, setName] = useState("");
  const [iataCode, setIataCode] = useState("");
  const [logoUrls, setLogoUrls] = useState<string[]>([]);
  const [moderatorId, setModeratorId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setName("");
    setIataCode("");
    setLogoUrls([]);
    setModeratorId("");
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
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await createAirline({
        name: name.trim(),
        iataCode: iataCode.trim().toUpperCase(),
        logoUrl: logoUrls[0],
        moderatorId,
      });
      toast(`Airline ${name.trim()} created.`);
      handleOpenChange(false);
      onCreated();
    } catch (err) {
      let message = "Could not create airline.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      toast(message);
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
    >
      <form
        className="role-form-stack"
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="role-form-grid-2">
          <Input
            label="Airline name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            disableNativeValidation
          />
          <Input
            label="IATA / Airline code"
            required
            placeholder="e.g. MS"
            value={iataCode}
            onChange={(e) => setIataCode(e.target.value.toUpperCase())}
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
          onChange={setModeratorId}
          error={errors.moderatorId}
          hint={moderatorHint}
        />
        <ImageUploader
          label="Airline logo"
          hint="1 logo per airline · JPG or PNG up to 5 MB."
          urls={logoUrls}
          onChange={setLogoUrls}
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
