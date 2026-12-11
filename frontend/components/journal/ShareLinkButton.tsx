"use client";

import { useState } from "react";
import { LinkButton, useToast } from "@/components/ui";

export interface ShareLinkButtonProps {
  path?: string;
}

export function ShareLinkButton({ path }: ShareLinkButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    let url = "";
    if (typeof window !== "undefined") {
      if (path) {
        url = new URL(path, window.location.origin).toString();
      } else {
        url = window.location.href;
      }
    }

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

  let buttonLabel: string;
  if (copied) {
    buttonLabel = "Copied";
  } else {
    buttonLabel = "Copy link";
  }

  return (
    <LinkButton tone="quiet" onClick={() => void handleCopy()}>
      {buttonLabel}
    </LinkButton>
  );
}
