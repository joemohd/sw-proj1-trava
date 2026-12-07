"use client";

import type { RoleDashboardProps } from "./types";

export function AdminDashboard({ user }: RoleDashboardProps) {
  return <section aria-label={`Administrator dashboard for ${user.username}`} />;
}
