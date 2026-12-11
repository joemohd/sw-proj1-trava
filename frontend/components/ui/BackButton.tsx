"use client";

import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { Button, type ButtonSize, type ButtonVariant } from "./Button";
import { useNavigationHistory } from "./NavigationHistory";

export interface BackButtonProps {
  fallbackHref?: string;
  variant?: Exclude<ButtonVariant, "icon">;
  size?: ButtonSize;
  className?: string;
  children?: ReactNode;
}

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
