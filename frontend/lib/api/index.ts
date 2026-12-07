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
