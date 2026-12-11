import { BackButton, ButtonLink, StatusPageShell } from "@/components/ui";
import { ROUTES } from "@/lib/routes";

export default function HotelNotFound() {
  return (
    <StatusPageShell
      label="Page not found"
      title="Hotel not found"
      description="This hotel may no longer be listed on Trava, or the link may be out of date."
      actions={
        <>
          <ButtonLink href={ROUTES.hotels} variant="primary">
            Browse hotels
          </ButtonLink>
          <BackButton fallbackHref={ROUTES.hotels} variant="secondary" />
        </>
      }
    />
  );
}
