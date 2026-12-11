"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LinkButton, ReportContentDialog } from "@/components/ui";
import { useCachedAuthUser } from "@/lib/auth/session-store";
import { loginWithNext } from "@/lib/routes";

export interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: "post" | "comment";
  targetId: string;
  currentPath: string;
}

/**
 * Reusable moderation report dialog for posts and comments (GEN-09, GEN-02, ACC-10).
 */
export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  currentPath,
}: ReportDialogProps) {
  return (
    <ReportContentDialog
      open={open}
      onOpenChange={onOpenChange}
      targetType={targetType}
      targetId={targetId}
      currentPath={currentPath}
      formClassName="journal-dialog-form"
      copyClassName="journal-dialog-copy"
    />
  );
}

export interface ReportPostButtonProps {
  postId: string;
  currentPath: string;
}

/**
 * Trigger button + dialog for reporting a published post (GEN-09, ACC-10).
 */
export function ReportPostButton({
  postId,
  currentPath,
}: ReportPostButtonProps) {
  const router = useRouter();
  const user = useCachedAuthUser();
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (!user) {
      router.push(loginWithNext(currentPath));
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <LinkButton tone="quiet" onClick={handleClick}>
        Report post
      </LinkButton>

      <ReportDialog
        open={open}
        onOpenChange={setOpen}
        targetType="post"
        targetId={postId}
        currentPath={currentPath}
      />
    </>
  );
}
