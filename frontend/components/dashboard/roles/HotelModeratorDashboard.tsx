"use client";

import type { RoleDashboardProps } from "./types";

export function HotelModeratorDashboard({ user }: RoleDashboardProps) {
  return (
    <section aria-label={`Hotel moderator dashboard for ${user.username}`} />
  );
}
