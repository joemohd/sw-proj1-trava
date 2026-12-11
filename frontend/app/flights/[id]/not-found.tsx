import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function FlightNotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="Flight not found"
      description="This flight may have departed, been cancelled, or the link may be out of date."
      actions={
        <>
          <ButtonLink href={ROUTES.flights} variant="primary">
            Search flights
          </ButtonLink>
          <BackButton fallbackHref={ROUTES.flights} variant="secondary" />
        </>
      }
    />
  );
}
