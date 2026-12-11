import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function AuthorNotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="Author not found"
      description="This traveller profile may no longer be active, or the link may be out of date."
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
