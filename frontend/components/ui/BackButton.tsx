"use client";

import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { Button, type ButtonSize, type ButtonVariant } from "./Button";
import { useNavigationHistory } from "./NavigationHistory";

export interface BackButtonProps {
  /** Destination used when the user opened the page directly with no in-app history. */
  fallbackHref?: string;
  variant?: Exclude<ButtonVariant, "icon">;
  size?: ButtonSize;
  className?: string;
  children?: ReactNode;
}

/**
 * Reusable history-aware Back button.
 * Returns to the user's previous in-app page (preserving browser history and
 * scroll position), or falls back safely to `fallbackHref`.
 */
export function BackButton({
  fallbackHref = ROUTES.home,
  variant = "primary",
  size = "md",
  className,
  children = "Go back",
}: BackButtonProps) {
  const { goBack } = useNavigationHistory();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={() => goBack(fallbackHref)}
    >
      {children}
    </Button>
  );
}
