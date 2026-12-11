import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function JournalPostNotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="Story not found"
      description="This journal story may have been removed, returned to draft, or the link may be out of date."
      actions={
        <>
          <ButtonLink href={ROUTES.journal} variant="primary">
            Browse journal
          </ButtonLink>
          <BackButton fallbackHref={ROUTES.journal} variant="secondary" />
        </>
      }
    />
  );
}
