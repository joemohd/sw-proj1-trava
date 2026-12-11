"use client";

import { Button, Dialog } from "@/components/ui";

export interface DeletePostDialogProps {
  open: boolean;
  postTitle: string;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function DeletePostDialog({
  open,
  postTitle,
  deleting,
  onOpenChange,
  onConfirm,
}: DeletePostDialogProps) {
  let deleteStatus: "pending" | "idle";
  if (deleting) {
    deleteStatus = "pending";
  } else {
    deleteStatus = "idle";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (deleting && !nextOpen) {
          return;
        }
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
            status={deleteStatus}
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
