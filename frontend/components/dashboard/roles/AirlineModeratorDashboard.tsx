"use client";

import type { RoleDashboardProps } from "./types";

export function AirlineModeratorDashboard({ user }: RoleDashboardProps) {
  return (
    <section aria-label={`Airline moderator dashboard for ${user.username}`} />
  );
}
