export const ROUTES = {
  home: "/",
  flights: "/flights",
  hotels: "/hotels",
  itineraries: "/itineraries",
  journal: "/journal",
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

export const AUTH_ROUTES: ReadonlySet<string> = new Set([
  ROUTES.login,
  ROUTES.register,
  ROUTES.verifyEmail,
]);
