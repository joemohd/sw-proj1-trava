"use client";

import { Button, Dialog } from "@/components/ui";

export interface DeletePostDialogProps {
  open: boolean;
  postTitle: string;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/**
 * Confirmation dialog for irreversible post deletion (BLG-04, GEN-03).
 * Shared by /journal/mine and /journal/[id]/edit.
 */
export function DeletePostDialog({
  open,
  postTitle,
  deleting,
  onOpenChange,
  onConfirm,
}: DeletePostDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (deleting && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
      label="Confirm deletion"
      title="Delete post"
      lightDismiss={!deleting}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={deleting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            status={deleting ? "pending" : "idle"}
            pendingLabel="Deleting…"
            disabled={deleting}
            onClick={onConfirm}
          >
            Delete post
          </Button>
        </>
      }
    >
      <p className="prose-body">
        Delete &ldquo;{postTitle}&rdquo;? Its likes and comments will be removed
        too. This can&rsquo;t be undone.
      </p>
    </Dialog>
  );
}
