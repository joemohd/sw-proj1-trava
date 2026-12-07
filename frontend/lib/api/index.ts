export { apiFetch, ApiError } from "./client";
export type { ApiFetchOptions } from "./client";

export {
  login,
  register,
  getCountries,
  verifyEmail,
  resendVerification,
  refreshSession,
  logout,
  getAuthMe,
  getMyProfile,
  getCurrentUser,
} from "./auth";
export type {
  UserRole,
  UserProfile,
  MyProfile,
  CountryOption,
  LoginPayload,
  RegisterPayload,
  AuthUserResponse,
  MessageResponse,
} from "./auth";

export {
  listMyFlightBookings,
  listMyHotelBookings,
  getFlightETicketUrl,
} from "./bookings";
export type {
  BookingStatus,
  BookingAirport,
  BookingSegment,
  BookingPassenger,
  PendingFlightChange,
  FlightBookingItem,
  FlightBookingGroupPage,
  FlightBookingListResponse,
  HotelReservationSummary,
  HotelReservationGroupsResponse,
} from "./bookings";

export {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "./notifications";
export type { NotificationItem, NotificationsPage } from "./notifications";

export { listAirports, searchFlights, getFlightDetails } from "./flights";
export type {
  CabinType,
  FlightSortBy,
  SortOrder,
  AirportItem,
  AirportListResponse,
  ListAirportsParams,
  SearchFlightsParams,
  FlightStop,
  FlightCabinSummary,
  FlightSearchItem,
  FlightLegPage,
  SearchFlightsResponse,
} from "./flights";

export { searchHotels, listHotelReviews } from "./hotels";
export type {
  SearchHotelsParams,
  HotelSearchItem,
  SearchHotelsResponse,
  HotelReviewItem,
  HotelReviewsPage,
} from "./hotels";

export {
  searchPublicItineraries,
  getPublicItinerary,
  listMyItineraries,
  getItineraryBudgetSummary,
  cloneItinerary,
} from "./itineraries";
export type {
  PublicItinerarySummary,
  PublicItinerariesPage,
  SearchPublicItinerariesParams,
  BudgetSummary,
  PublicItineraryDetail,
} from "./itineraries";

export { listPosts, getPost, listMyPosts } from "./journal";
export type {
  AuthorSummary,
  PublicPostSummary,
  PublicPostsPage,
  ListPostsParams,
  PublicPostDetail,
  MyPostSummary,
  MyPostsPage,
} from "./journal";
