import type { NavLinkItem } from "@/components/ui";
import type { PaymentBookingType, UserRole } from "@/lib/api";
import { buildQueryHref } from "./query";

export interface HotelStayQuery {
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  rooms?: number;
  search?: string;
}

const AUTHORS_PATH = "/authors";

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
  flightBookingChange: (bookingId: string) =>
    `/bookings/flights/${encodeURIComponent(bookingId)}/change`,
  hotels: "/hotels",
  favourites: "/favourites",
  itineraries: "/itineraries",
  myItineraries: "/itineraries/mine",
  journal: "/journal",
  myJournal: "/journal/mine",
  newJournal: "/journal/new",
  journalPost: (id: string) => `/journal/${encodeURIComponent(id)}`,
  journalEdit: (id: string) => `/journal/${encodeURIComponent(id)}/edit`,
  journalTag: (tag: string) => `/journal/tags/${encodeURIComponent(tag)}`,
  author: (id: string, from?: "journal" | "itineraries") =>
    buildQueryHref(`${AUTHORS_PATH}/${encodeURIComponent(id)}`, { from }),
  itinerary: (id: string) => `/itineraries/${encodeURIComponent(id)}`,
  newItinerary: "/itineraries/new",
  myItinerary: (id: string) => `/itineraries/mine/${encodeURIComponent(id)}`,
  editItinerary: (id: string) =>
    `/itineraries/mine/${encodeURIComponent(id)}/edit`,
  hotel: (id: string, stay?: HotelStayQuery) =>
    buildQueryHref(`/hotels/${encodeURIComponent(id)}`, { ...stay }),
  hotelBookings: "/bookings/hotels",
  hotelBooking: (id: string) => `/bookings/hotels/${encodeURIComponent(id)}`,
  hotelBookingPay: (id: string) =>
    `/bookings/hotels/${encodeURIComponent(id)}/pay`,
  hotelBookingConfirmation: (id: string) =>
    `/bookings/hotels/${encodeURIComponent(id)}/confirmation`,
  refundDetail: (refundId: string) =>
    `/payments/refunds/${encodeURIComponent(refundId)}`,
  login: "/login",
  register: "/register",
  verifyEmail: "/verify-email",
  resetPassword: "/reset-password",
  profile: "/profile",

  adminAccounts: "/admin/accounts",
  adminProviders: "/admin/providers",
  adminBookings: "/admin/bookings",
  adminModeration: "/admin/moderation",
  adminAuditLogs: "/admin/audit-logs",
  adminAnalytics: "/admin/analytics",

  airlineFlights: "/airline/flights",
  airlineProfile: "/airline/profile",
  airlinePolicies: "/airline/policies",

  hotelRooms: "/hotel/rooms",
  hotelAvailability: "/hotel/availability",
  hotelReservations: "/hotel/reservations",
  hotelReviews: "/hotel/reviews",
  hotelProfile: "/hotel/profile",
  hotelPolicies: "/hotel/policies",
} as const;

/** ACC-10: send guests to login and bring them back to `path` afterwards. */
export function authHref(path: string, next?: string, registered = false) {
  const query = new URLSearchParams();
  if (next) query.set("next", next);
  if (registered) query.set("registered", "1");
  return query.size ? `${path}?${query.toString()}` : path;
}

export const loginWithNext = (path: string) => authHref(ROUTES.login, path);

export const GUEST_NAV_ITEMS = [
  { label: "Flights", href: ROUTES.flights },
  { label: "Hotels", href: ROUTES.hotels },
  { label: "Itineraries", href: ROUTES.itineraries },
  { label: "Journal", href: ROUTES.journal },
] as const;

export const PRIMARY_NAV_ITEMS = [
  { label: "Bookings", href: ROUTES.bookings },
  { label: "Flights", href: ROUTES.flights },
  { label: "Hotels", href: ROUTES.hotels },
  { label: "Itineraries", href: ROUTES.itineraries },
  { label: "Journal", href: ROUTES.journal },
  { label: "Favourites", href: ROUTES.favourites },
] as const;

const ADMIN_NAV_ITEMS = [
  { label: "Overview", href: ROUTES.dashboard },
  { label: "Accounts", href: ROUTES.adminAccounts },
  { label: "Providers", href: ROUTES.adminProviders },
  { label: "Bookings", href: ROUTES.adminBookings },
  { label: "Moderation", href: ROUTES.adminModeration },
  { label: "Audit Logs", href: ROUTES.adminAuditLogs },
  { label: "Analytics", href: ROUTES.adminAnalytics },
] as const;

const AIRLINE_MODERATOR_NAV_ITEMS = [
  { label: "Overview", href: ROUTES.dashboard },
  { label: "Flights", href: ROUTES.airlineFlights },
  { label: "Profile", href: ROUTES.airlineProfile },
  { label: "Policies", href: ROUTES.airlinePolicies },
] as const;

const HOTEL_MODERATOR_NAV_ITEMS = [
  { label: "Overview", href: ROUTES.dashboard },
  { label: "Rooms", href: ROUTES.hotelRooms },
  { label: "Availability", href: ROUTES.hotelAvailability },
  { label: "Reservations", href: ROUTES.hotelReservations },
  { label: "Reviews", href: ROUTES.hotelReviews },
  { label: "Profile", href: ROUTES.hotelProfile },
  { label: "Policies", href: ROUTES.hotelPolicies },
] as const;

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
  role: UserRole | null,
  pathname?: string | null,
): NavLinkItem[] {
  let section = pathname;
  if (pathname?.startsWith(`${AUTHORS_PATH}/`)) {
    section = ROUTES.journal;
  }
  let items: readonly Omit<NavLinkItem, "current">[];
  if (role === null) {
    items = GUEST_NAV_ITEMS;
  } else {
    items = ROLE_NAV_ITEMS[role];
  }
  return items.map((item) => ({
    ...item,
    current: section === item.href || Boolean(section?.startsWith(`${item.href}/`)),
  }));
}

export const AUTH_ROUTES: ReadonlySet<string> = new Set([
  ROUTES.login,
  ROUTES.register,
  ROUTES.verifyEmail,
  ROUTES.resetPassword,
]);
