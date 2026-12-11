"use client";

export interface ProviderDeactivatedBannerProps {
  provider: "airline" | "hotel";
}

interface ProviderDeactivatedCopy {
  heading: string;
  detail: string;
}

const COPY: Record<
  ProviderDeactivatedBannerProps["provider"],
  ProviderDeactivatedCopy
> = {
  airline: {
    heading: "This airline is currently deactivated by an administrator.",
    detail:
      "Listings are hidden from public search and new flight creation is disabled. Existing Confirmed bookings remain valid.",
  },
  hotel: {
    heading: "This hotel is currently deactivated by an administrator.",
    detail:
      "Listings are hidden from public search and new reservations are blocked. Existing Confirmed reservations remain valid.",
  },
};

export function ProviderDeactivatedBanner({
  provider,
}: ProviderDeactivatedBannerProps) {
  const { heading, detail } = COPY[provider];
  return (
    <div className="role-banner" data-tone="warning" role="alert">
      <span>
        <strong>{heading}</strong> {detail}
      </span>
    </div>
  );
}
