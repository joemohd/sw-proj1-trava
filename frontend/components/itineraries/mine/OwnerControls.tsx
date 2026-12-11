"use client";

import { useState } from "react";
import { ConfirmActionDialog } from "@/components/dashboard/shared/ConfirmActionDialog";
import { Button, DownloadIcon, ToggleSwitch, useToast } from "@/components/ui";
import {
  deleteItinerary,
  downloadItineraryPdf,
  updateItinerary,
  type ItineraryDetail,
  type ItineraryVisibility,
} from "@/lib/api";
import { describeApiError, pdfFileName, saveBlob } from "../itinerary-helpers";
import { expirePublicItinerary } from "../expire-cache";

export interface PdfExportButtonProps {
  itineraryId: string;
  title: string;
}

export function PdfExportButton({ itineraryId, title }: PdfExportButtonProps) {
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  const handleExport = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    try {
      const blob = await downloadItineraryPdf(itineraryId);
      saveBlob(blob, pdfFileName(title));
      toast("PDF downloaded");
    } catch (err) {
      toast(describeApiError(err, "The PDF could not be created. Try again."));
    } finally {
      setPending(false);
    }
  };

  let exportStatus: "pending" | "idle" = "idle";
  if (pending) {
    exportStatus = "pending";
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={handleExport}
      disabled={pending}
      status={exportStatus}
      pendingLabel="Preparing PDF…"
    >
      <DownloadIcon size={15} />
      Export PDF
    </Button>
  );
}

export interface VisibilitySwitchProps {
  itinerary: ItineraryDetail;
  onUpdated: (detail: ItineraryDetail) => void;
}

export function VisibilitySwitch({ itinerary, onUpdated }: VisibilitySwitchProps) {
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const isPublic = itinerary.visibility === "public";

  const handleChange = async (checked: boolean) => {
    if (pending) {
      return;
    }
    let visibility: ItineraryVisibility = "private";
    if (checked) {
      visibility = "public";
    }
    setPending(true);
    try {
      const updated = await updateItinerary(itinerary.id, { visibility });
      expirePublicItinerary(itinerary.id);
      onUpdated(updated);
      if (visibility === "public") {
        toast("Itinerary published. Anyone can now find and clone it.");
      } else {
        toast("Itinerary is private again");
      }
    } catch (err) {
      toast(describeApiError(err, "Visibility could not be changed. Try again."));
    } finally {
      setPending(false);
    }
  };

  let description = "Only you can see it. Publish it to share it and let others clone it.";
  if (isPublic) {
    description = "Listed in public search. Others can read and clone it; linked bookings stay private.";
  }

  return (
    <ToggleSwitch
      title="Public itinerary"
      description={description}
      checked={isPublic}
      disabled={pending}
      aria-busy={pending}
      onCheckedChange={(checked) => void handleChange(checked)}
    />
  );
}

export interface DeleteItineraryTarget {
  id: string;
  title: string;
}

export interface DeleteItineraryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: DeleteItineraryTarget | null;
  onDeleted: (itineraryId: string) => void;
}

export function DeleteItineraryDialog({
  open,
  onOpenChange,
  itinerary,
  onDeleted,
}: DeleteItineraryDialogProps) {
  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      label="Delete itinerary"
      title="Delete this itinerary?"
      description={
        <>
          “{itinerary?.title}” and all of its days, activities, photos, budget entries and
          transport costs will be deleted. This cannot be undone. Copies other travelers already
          cloned are not affected, and your bookings stay in My bookings.
        </>
      }
      confirmLabel="Delete itinerary"
      pendingLabel="Deleting…"
      destructive
      onConfirm={async () => {
        if (!itinerary) {
          return;
        }
        try {
          await deleteItinerary(itinerary.id);
        } catch (err) {
          throw new Error(describeApiError(err, "The itinerary could not be deleted. Try again."));
        }
        expirePublicItinerary(itinerary.id);
        onDeleted(itinerary.id);
      }}
    />
  );
}
