import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function NotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="We couldn't find that page"
      description="The link may be outdated, or the page may have moved."
      actions={
        <>
          <BackButton fallbackHref={ROUTES.home} variant="primary">
            Go back
          </BackButton>
          <ButtonLink href={ROUTES.home} variant="secondary">
            Home
          </ButtonLink>
        </>
      }
    />
  );
}
