import type { NavLinkItem } from "@/components/ui";
import type { UserRole } from "@/lib/api";

export const ROUTES = {
  home: "/",
  dashboard: "/dashboard",
  bookings: "/bookings",
  flights: "/flights",
  hotels: "/hotels",
  itineraries: "/itineraries",
  myItineraries: "/itineraries/mine",
  journal: "/journal",
  myJournal: "/journal/mine",
  login: "/login",
  register: "/register",
  verifyEmail: "/verify-email",
  profile: "/profile",
} as const;

export const PRIMARY_NAV_ITEMS = [
  { label: "Flights", href: ROUTES.flights },
  { label: "Hotels", href: ROUTES.hotels },
  { label: "Itineraries", href: ROUTES.itineraries },
  { label: "Journal", href: ROUTES.journal },
] as const;

/**
 * Top-level navigation links per role.
 * Add role-specific sub-routes here as those pages are created.
 */
export const ROLE_NAV_ITEMS: Record<
  UserRole,
  readonly Omit<NavLinkItem, "current">[]
> = {
  user: PRIMARY_NAV_ITEMS,
  "airline moderator": [],
  "hotel moderator": [],
  admin: [],
};

export function getNavLinksForRole(
  role: UserRole,
  pathname?: string | null,
): NavLinkItem[] {
  return ROLE_NAV_ITEMS[role].map((item) => ({
    ...item,
    current:
      pathname === item.href ||
      (pathname ? pathname.startsWith(`${item.href}/`) : false),
  }));
}

export const AUTH_ROUTES: ReadonlySet<string> = new Set([
  ROUTES.login,
  ROUTES.register,
  ROUTES.verifyEmail,
]);
