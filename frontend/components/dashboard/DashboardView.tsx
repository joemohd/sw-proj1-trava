"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import type { UserRole } from "@/lib/api";
import type { RoleDashboardProps } from "./roles/types";

const ROLE_DASHBOARDS: Record<UserRole, ComponentType<RoleDashboardProps>> = {
  user: dynamic(() =>
    import("./roles/CustomerDashboard").then((mod) => mod.CustomerDashboard),
  ),
  "airline moderator": dynamic(() =>
    import("./roles/AirlineModeratorDashboard").then(
      (mod) => mod.AirlineModeratorDashboard,
    ),
  ),
  "hotel moderator": dynamic(() =>
    import("./roles/HotelModeratorDashboard").then(
      (mod) => mod.HotelModeratorDashboard,
    ),
  ),
  admin: dynamic(() =>
    import("./roles/AdminDashboard").then((mod) => mod.AdminDashboard),
  ),
};

export function DashboardView() {
  return (
    <AuthenticatedShell mainLabel="Dashboard">
      {(user) => {
        const RoleDashboard = ROLE_DASHBOARDS[user.role];
        if (!RoleDashboard) {
          return null;
        }
        return <RoleDashboard user={user} />;
      }}
    </AuthenticatedShell>
  );
}
