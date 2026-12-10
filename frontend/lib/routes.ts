import type { NavLinkItem } from "@/components/ui";
import type { PaymentBookingType, UserRole } from "@/lib/api";

/** Stay criteria carried from search to hotel details (HTL-11 → HTL-15). */
export interface HotelStayQuery {
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
}

function toStayQuery(stay?: HotelStayQuery): string {
  if (!stay) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(stay)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const ROUTES = {
  home: "/",
  dashboard: "/dashboard",
  bookings: "/bookings",
  flights: "/flights",
  flightDetails: (id: string) => `/flights/${encodeURIComponent(id)}`,
  flightBook: "/flights/book",
  flightCheckout: (bookingId: string) =>
    `/flights/book/${encodeURIComponent(bookingId)}/checkout`,
  paymentCheckout: (type: PaymentBookingType, bookingId: string) =>
    `/payments/${type}/${encodeURIComponent(bookingId)}`,
  paymentConfirmation: (paymentId: string) =>
    `/payments/confirmation/${encodeURIComponent(paymentId)}`,
  myFlightBookings: "/bookings/flights",
  flightBookingDetails: (bookingId: string) =>
    `/bookings/flights/${encodeURIComponent(bookingId)}`,
  flightBookingSeats: (bookingId: string) =>
    `/bookings/flights/${encodeURIComponent(bookingId)}/seats`,
  // FLT-27: change flight / date
  flightBookingChange: (bookingId: string) =>
    `/bookings/flights/${encodeURIComponent(bookingId)}/change`,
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
  // Itinerary routes — ITN-01, ITN-03, ITN-21
  itinerary: (id: string) => `/itineraries/${encodeURIComponent(id)}`,
  newItinerary: "/itineraries/new",
  myItinerary: (id: string) => `/itineraries/mine/${encodeURIComponent(id)}`,
  editItinerary: (id: string) =>
    `/itineraries/mine/${encodeURIComponent(id)}/edit`,
  // Guest hotels & hotel reservations — HTL-11, HTL-15, HTL-17, HTL-20
  hotel: (id: string, stay?: HotelStayQuery) =>
    `/hotels/${encodeURIComponent(id)}${toStayQuery(stay)}`,
  hotelBookings: "/bookings/hotels",
  hotelBooking: (id: string) => `/bookings/hotels/${encodeURIComponent(id)}`,
  hotelBookingPay: (id: string) =>
    `/bookings/hotels/${encodeURIComponent(id)}/pay`,
  hotelBookingConfirmation: (id: string) =>
    `/bookings/hotels/${encodeURIComponent(id)}/confirmation`,
  // Refund status — PAY-03
  refundDetail: (refundId: string) =>
    `/payments/refunds/${encodeURIComponent(refundId)}`,
  login: "/login",
  register: "/register",
  verifyEmail: "/verify-email",
  profile: "/profile",

  // Administrator routes
  adminAccounts: "/admin/accounts",
  adminProviders: "/admin/providers",
  adminBookings: "/admin/bookings",
  adminModeration: "/admin/moderation",
  adminAuditLogs: "/admin/audit-logs",
  adminAnalytics: "/admin/analytics",

  // Airline Moderator routes
  airlineFlights: "/airline/flights",
  airlineProfile: "/airline/profile",
  airlinePolicies: "/airline/policies",

  // Hotel Moderator routes
  hotelRooms: "/hotel/rooms",
  hotelAvailability: "/hotel/availability",
  hotelReservations: "/hotel/reservations",
  hotelReviews: "/hotel/reviews",
  hotelProfile: "/hotel/profile",
  hotelPolicies: "/hotel/policies",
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

export const ADMIN_NAV_ITEMS = [
  { label: "Accounts", href: ROUTES.adminAccounts },
  { label: "Providers", href: ROUTES.adminProviders },
  { label: "Bookings", href: ROUTES.adminBookings },
  { label: "Moderation", href: ROUTES.adminModeration },
  { label: "Audit Logs", href: ROUTES.adminAuditLogs },
  { label: "Analytics", href: ROUTES.adminAnalytics },
] as const;

export const AIRLINE_MODERATOR_NAV_ITEMS = [
  { label: "Flights", href: ROUTES.airlineFlights },
  { label: "Profile", href: ROUTES.airlineProfile },
  { label: "Policies", href: ROUTES.airlinePolicies },
] as const;

export const HOTEL_MODERATOR_NAV_ITEMS = [
  { label: "Rooms", href: ROUTES.hotelRooms },
  { label: "Availability", href: ROUTES.hotelAvailability },
  { label: "Reservations", href: ROUTES.hotelReservations },
  { label: "Reviews", href: ROUTES.hotelReviews },
  { label: "Profile", href: ROUTES.hotelProfile },
  { label: "Policies", href: ROUTES.hotelPolicies },
] as const;

/**
 * Top-level navigation links per role.
 */
export const ROLE_NAV_ITEMS: Record<
  UserRole,
  readonly Omit<NavLinkItem, "current">[]
> = {
  user: PRIMARY_NAV_ITEMS,
  "airline moderator": AIRLINE_MODERATOR_NAV_ITEMS,
  "hotel moderator": HOTEL_MODERATOR_NAV_ITEMS,
  admin: ADMIN_NAV_ITEMS,
};

export function getNavLinksForRole(
  role: UserRole,
  pathname?: string | null,
): NavLinkItem[] {
  return ROLE_NAV_ITEMS[role].map((item) => ({
    ...item,
    current:
      pathname === item.href ||
      (item.href !== ROUTES.dashboard &&
        (pathname ? pathname.startsWith(`${item.href}/`) : false)),
  }));
}

export const AUTH_ROUTES: ReadonlySet<string> = new Set([
  ROUTES.login,
  ROUTES.register,
  ROUTES.verifyEmail,
]);
