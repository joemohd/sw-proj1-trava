"use client";

import { BackButton, Button, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

interface GlobalErrorWithDigest extends Error {
  digest?: string;
}

interface GlobalErrorProps {
  error: GlobalErrorWithDigest;
  reset: () => void;
}

export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <StatusPageShell
      label="Something went wrong"
      title="We could not load this page"
      description="Something interrupted this page. Try loading it again, or return to the home page."
      actions={
        <>
          <Button variant="primary" onClick={reset}>
            Try again
          </Button>
          <BackButton fallbackHref={ROUTES.home} variant="secondary">
            Go back
          </BackButton>
        </>
      }
    />
  );
}
