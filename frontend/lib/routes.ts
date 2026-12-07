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
  newJournal: "/journal/new",
  // Dynamic Journal (blog) routes — BLG-02, BLG-04, BLG-08, BLG-12, BLG-13
  journalPost: (id: string) => `/journal/${encodeURIComponent(id)}`,
  journalEdit: (id: string) => `/journal/${encodeURIComponent(id)}/edit`,
  journalTag: (tag: string) => `/journal/tags/${encodeURIComponent(tag)}`,
  author: (id: string) => "/authors/" + encodeURIComponent(id),
  itinerary: (id: string) => `/itineraries/${encodeURIComponent(id)}`,
  login: "/login",
  register: "/register",
  verifyEmail: "/verify-email",
  profile: "/profile",
} as const;

/** ACC-10: send guests to login and bring them back to `path` afterwards. */
export const loginWithNext = (path: string) =>
  `${ROUTES.login}?next=${encodeURIComponent(path)}`;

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
