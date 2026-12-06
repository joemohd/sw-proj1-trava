"use client";

import Link from "next/link";
import {
  Button,
  ButtonLink,
  Card,
  CardLabel,
  Heading,
  Prose,
  Wordmark,
} from "@/components/ui";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <header className="border-b border-border-subtle bg-bg-primary">
        <div className="app-container flex min-h-16 items-center justify-between gap-4">
          <Link href="/" className="no-underline" aria-label="Trava home">
            <Wordmark showMark markSize={24} />
          </Link>
        </div>
      </header>

      <main className="app-container flex flex-1 items-center justify-center py-16">
        <Card surface="elevated" className="w-full max-w-[30rem] p-8">
          <CardLabel>Something went wrong</CardLabel>
          <Heading as="h1" scale="h2" className="mt-2 mb-3">
            We could not load this page
          </Heading>
          <Prose className="mb-6 text-text-secondary">
            Something interrupted this page. Try loading it again, or return to
            the home page.
          </Prose>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={reset}>
              Try again
            </Button>
            <ButtonLink href="/" variant="secondary">
              Back to Trava
            </ButtonLink>
          </div>
        </Card>
      </main>
    </div>
  );
}
