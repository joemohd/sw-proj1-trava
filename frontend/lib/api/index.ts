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
  BOOKING_STATUSES,
  BOOKING_STATUS_OPTIONS,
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

export {
  CABIN_TYPES,
  listAirports,
  listAllAirports,
  searchFlights,
  getFlightDetails,
} from "./flights";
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

export {
  listPosts,
  getPost,
  listPostsByTag,
  getAuthor,
  listMyPosts,
  getMyPost,
  createPost,
  updatePost,
  deletePost,
  uploadPostImage,
  deletePostImage,
  attachPostItinerary,
  likePost,
  unlikePost,
  addComment,
  updateComment,
  deleteComment,
  createReport,
} from "./journal";
export type {
  PostStatus,
  EditablePostStatus,
  AuthorSummary,
  PostImage,
  PostResponse,
  PublicPostSummary,
  PublicPostsPage,
  ListPostsParams,
  PostComment,
  CommentsPage,
  AttachedItinerary,
  PublicPostDetail,
  MyPostSummary,
  MyPostsPage,
  LikeStatus,
  AuthorItinerary,
  AuthorItinerariesPage,
  AuthorPage,
  CreatePostPayload,
  UpdatePostPayload,
  ReportTargetType,
  CreateReportPayload,
} from "./journal";

export {
  uploadImage,
  validateImageFile,
  MAX_IMAGE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
} from "./upload";
export type { UploadImageResponse } from "./upload";

export {
  listAdminAccounts,
  createModerator,
  suspendAccount,
  reactivateAccount,
  resetAccountPassword,
  listAdminProviders,
  createAirline,
  createHotel,
  deactivateProvider,
  reactivateProvider,
  listAdminBookings,
  listAdminReports,
  resolveAdminReport,
  deleteAdminContent,
  listAdminAuditLogs,
  getAdminAnalytics,
} from "./admin";
export type {
  AccountStatus,
  ProviderStatus,
  AdminProviderType,
  AdminBookingType,
  ModeratedContentType,
  ReportStatus,
  ReportResolution,
  AdminAccount,
  AdminAccountsPage,
  ListAdminAccountsParams,
  CreateModeratorPayload,
  AdminProviderModerator,
  AdminProviderItem,
  AdminProvidersPage,
  ListAdminProvidersParams,
  CreateAirlinePayload,
  CreateHotelPayload,
  AdminProviderStatusResponse,
  AdminBookingItem,
  AdminBookingsPage,
  ListAdminBookingsParams,
  AuditActor,
  AdminReportEntry,
  AdminReportsPage,
  ListAdminReportsParams,
  AuditLogEntry,
  AuditLogsPage,
  ListAuditLogsParams,
  ProviderAnalyticsRow,
  AdminAnalyticsResponse,
} from "./admin";

export {
  getMyAirline,
  updateAirlineProfile,
  listMyFlights,
  getMyFlightById,
  createFlight,
  updateFlightSchedule,
  cancelFlight,
  addFlightCabin,
  updateFlightCabin,
  listFlightBookings,
  getFlightPassengersExportUrl,
  getAirlineBaggagePolicy,
  updateAirlineBaggagePolicy,
  getAirlineCancellationPolicy,
  updateAirlineCancellationPolicy,
} from "./airline-moderator";
export type {
  FlightStatus,
  MyAirlineProfile,
  UpdateAirlinePayload,
  ModeratorFlightStop,
  ModeratorCabinSummary,
  ModeratorFlightItem,
  ModeratorFlightsPage,
  CreateCabinPayload,
  CreateFlightPayload,
  UpdateFlightPayload,
  UpdateCabinPayload,
  FlightManifestPassenger,
  FlightManifestBooking,
  FlightBookingsReport,
  AirlineBaggagePolicy,
  AirlineCancellationTier,
  AirlineCancellationPolicy,
} from "./airline-moderator";

export {
  getMyHotel,
  listReferenceCities,
  updateHotelProfile,
  listHotelRooms,
  createHotelRoom,
  updateHotelRoom,
  deleteHotelRoom,
  addRoomAvailability,
  updateRoomBlockedDates,
  getHotelAvailability,
  listHotelReservations,
  replyToHotelReview,
  updateHotelPolicies,
} from "./hotel-moderator";
export type {
  RoomStatus,
  DateRange,
  HotelCancellationTier,
  MyHotelProfile,
  CityOption,
  HotelRoomItem,
  HotelRoomsPage,
  CreateRoomPayload,
  UpdateRoomPayload,
  RoomAvailabilityStatusItem,
  HotelAvailabilityResponse,
  ModeratorHotelReservation,
  ModeratorHotelReservationsPage,
  UpdateHotelProfilePayload,
  UpdateHotelPoliciesPayload,
} from "./hotel-moderator";
