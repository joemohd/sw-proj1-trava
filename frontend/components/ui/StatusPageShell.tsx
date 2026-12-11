import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { Card } from "./Card";
import { Wordmark } from "./Logo";
import { CardLabel, Heading, Prose } from "./Typography";

export interface StatusPageShellProps {
  label: string;
  title: string;
  description: string;
  actions: ReactNode;
}

/**
 * Minimal brand header + centered elevated card layout shared by
 * standalone status pages (e.g. `not-found.tsx` and `error.tsx`).
 */
export function StatusPageShell({
  label,
  title,
  description,
  actions,
}: StatusPageShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <header className="border-b border-border-subtle bg-bg-primary">
        <div className="app-container flex min-h-16 items-center justify-between gap-4">
          <Link href={ROUTES.home} className="no-underline" aria-label="Trava home">
            <Wordmark showMark markSize={24} />
          </Link>
        </div>
      </header>

      <main className="app-container flex flex-1 items-center justify-center py-16">
        <Card surface="elevated" className="w-full measure-compact p-8">
          <CardLabel>{label}</CardLabel>
          <Heading as="h1" scale="h2" className="mt-2 mb-3">
            {title}
          </Heading>
          <Prose className="mb-6 text-text-secondary">{description}</Prose>
          <div className="flex flex-wrap items-center gap-3">{actions}</div>
        </Card>
      </main>
    </div>
  );
}
