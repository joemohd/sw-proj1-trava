"use client";

import { useState } from "react";
import { LinkButton, useToast } from "@/components/ui";

export interface ShareLinkButtonProps {
  path?: string;
  title?: string;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  if (err instanceof Error && err.name === "AbortError") {
    return true;
  }
  return false;
}

export function ShareLinkButton({ path, title }: ShareLinkButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    let url = "";
    if (typeof window !== "undefined") {
      if (path) {
        url = new URL(path, window.location.origin).toString();
      } else {
        url = window.location.href;
      }
    }

    if (!url) {
      toast("Copy the link from your browser's address bar");
      return;
    }

    const isCoarsePointer =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;

    if (isCoarsePointer && typeof navigator.share === "function") {
      try {
        let shareTitle: string;
        if (title) {
          shareTitle = title;
        } else {
          shareTitle = document.title;
        }
        await navigator.share({ title: shareTitle, url });
        return;
      } catch (err: unknown) {
        if (isAbortError(err)) {
          return;
        }
      }
    }

    if (!navigator.clipboard) {
      toast("Copy the link from your browser's address bar");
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
    <LinkButton tone="quiet" onClick={() => void handleShare()}>
      {buttonLabel}
    </LinkButton>
  );
}
