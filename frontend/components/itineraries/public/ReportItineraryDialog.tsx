"use client";

import { ReportContentDialog } from "@/components/ui";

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
  return (
    <ReportContentDialog
      open={open}
      onOpenChange={onOpenChange}
      targetType="itinerary"
      targetId={itineraryId}
      currentPath={currentPath}
      formClassName="itn-dialog-form"
      copyClassName="itn-dialog-copy"
    />
  );
}
