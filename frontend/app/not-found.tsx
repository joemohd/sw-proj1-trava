import { ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function NotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="This page is not ready yet"
      description="The page you are looking for could not be found or is not available yet. Return to the home page to continue exploring Trava."
      actions={
        <>
          <ButtonLink href={ROUTES.home} variant="primary">
            Back to Trava
          </ButtonLink>
          <ButtonLink href={ROUTES.login} variant="secondary">
            Sign in
          </ButtonLink>
        </>
      }
    />
  );
}
