"use client";

import { ReportContentDialog } from "@/components/ui";

export interface ReportReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reviewId: string;
  currentPath: string;
}

/** Report a hotel review to moderators (GEN-09). */
export function ReportReviewDialog({
  open,
  onOpenChange,
  reviewId,
  currentPath,
}: ReportReviewDialogProps) {
  return (
    <ReportContentDialog
      open={open}
      onOpenChange={onOpenChange}
      targetType="review"
      targetId={reviewId}
      currentPath={currentPath}
      formClassName="hotel-dialog-form"
      copyClassName="hotel-dialog-copy"
      description="Reports go privately to Trava's moderators. The reviewer isn't told who reported it."
    />
  );
}
