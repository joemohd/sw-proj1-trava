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

/** ITN-28: downloads the PDF through the /api rewrite with the session cookie. */
export function PdfExportButton({ itineraryId, title }: { itineraryId: string; title: string }) {
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  const handleExport = async () => {
    if (pending) return;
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

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={handleExport}
      disabled={pending}
      status={pending ? "pending" : "idle"}
      pendingLabel="Preparing PDF…"
    >
      <DownloadIcon size={15} />
      Export PDF
    </Button>
  );
}

/** ITN-20: publish or unpublish; the backend is the source of truth. */
export function VisibilitySwitch({
  itinerary,
  onUpdated,
}: {
  itinerary: ItineraryDetail;
  onUpdated: (detail: ItineraryDetail) => void;
}) {
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const isPublic = itinerary.visibility === "public";

  const handleChange = async (checked: boolean) => {
    if (pending) return;
    const visibility: ItineraryVisibility = checked ? "public" : "private";
    setPending(true);
    try {
      const updated = await updateItinerary(itinerary.id, { visibility });
      onUpdated(updated);
      toast(
        visibility === "public"
          ? "Itinerary published. Anyone can now find and clone it."
          : "Itinerary is private again",
      );
    } catch (err) {
      toast(describeApiError(err, "Visibility could not be changed. Try again."));
    } finally {
      setPending(false);
    }
  };

  return (
    <ToggleSwitch
      title="Public itinerary"
      description={
        isPublic
          ? "Listed in public search. Others can read and clone it; linked bookings stay private."
          : "Only you can see it. Publish it to share it and let others clone it."
      }
      checked={isPublic}
      disabled={pending}
      aria-busy={pending}
      onCheckedChange={(checked) => void handleChange(checked)}
    />
  );
}

/** ITN-01: confirm before deleting; clones other travelers made are not affected. */
export function DeleteItineraryDialog({
  open,
  onOpenChange,
  itinerary,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itinerary: { id: string; title: string } | null;
  onDeleted: (itineraryId: string) => void;
}) {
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
        if (!itinerary) return;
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
