import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function NotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="This page is not ready yet"
      description="The page you are looking for could not be found or is not available yet. Return to where you were to continue exploring Trava."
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
