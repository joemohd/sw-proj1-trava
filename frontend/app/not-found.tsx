import Link from "next/link";
import {
  ButtonLink,
  Card,
  CardLabel,
  Heading,
  Prose,
  Wordmark,
} from "@/components/ui";

export default function NotFound() {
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
          <CardLabel>Page not found</CardLabel>
          <Heading as="h1" scale="h2" className="mt-2 mb-3">
            This page is not ready yet
          </Heading>
          <Prose className="mb-6 text-text-secondary">
            The page you are looking for could not be found or is not available
            yet. Return to the home page to continue exploring Trava.
          </Prose>
          <div className="flex flex-wrap items-center gap-3">
            <ButtonLink href="/" variant="primary">
              Back to Trava
            </ButtonLink>
            <ButtonLink href="/login" variant="secondary">
              Sign in
            </ButtonLink>
          </div>
        </Card>
      </main>
    </div>
  );
}
