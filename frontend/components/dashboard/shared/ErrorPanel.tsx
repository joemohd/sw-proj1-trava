"use client";

import { Button } from "@/components/ui";

export interface ErrorPanelProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorPanel({
  message,
  onRetry,
  retryLabel = "Try again",
}: ErrorPanelProps) {
  return (
    <div className="role-panel" role="alert">
      <p className="m-0 text-sm text-status-error">{message}</p>
      {onRetry && (
        <div className="mt-3">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
