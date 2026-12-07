"use client";

import { useState } from "react";
import { LinkButton, useToast } from "@/components/ui";

export interface ShareLinkButtonProps {
  /** Relative or absolute path to share (defaults to current window URL). */
  path?: string;
}

/**
 * Quiet copy-link action for the post-article utility dock.
 */
export function ShareLinkButton({ path }: ShareLinkButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const url =
      typeof window !== "undefined"
        ? path
          ? new URL(path, window.location.origin).toString()
          : window.location.href
        : "";

    if (!url || !navigator.clipboard) {
      toast("Copy the link from your browser's address bar.");
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Could not copy link. Copy it from your browser's address bar.");
    }
  };

  return (
    <LinkButton tone="quiet" onClick={() => void handleCopy()}>
      {copied ? "Copied" : "Copy link"}
    </LinkButton>
  );
}
