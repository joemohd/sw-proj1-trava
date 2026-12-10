import { apiFetch, type ApiFetchOptions } from "./client";

export interface SearchHotelsParams {
  city?: string;
  country?: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms?: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sortBy?: "price" | "rating";
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface HotelSearchItem {
  id: string;
  name: string;
  cityId: string;
  city: string | null;
  country: string | null;
  starClass: number;
  averageRating: number;
  imageUrls: string[];
  cheapestRoomPrice: number;
  totalStayPrice: number;
  freeRoomsCount: number;
  nights: number;
}

export interface SearchHotelsResponse {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  items: HotelSearchItem[];
}

export interface HotelReviewItem {
  id: string | null;
  rating: number;
  comment: string;
  reply: { text: string; repliedAt: string } | null;
  createdAt?: string | null;
  user?: unknown;
}

export interface HotelReviewsPage {
  items: HotelReviewItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  averageRating?: number;
  ratingsCount?: number;
}

/** GET /api/hotels/search (HTL-11, HTL-12) */
export function searchHotels(
  params: SearchHotelsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<SearchHotelsResponse>("/hotels/search", {
    ...options,
    params: { ...params },
  });
}

/** GET /api/hotels/:id/reviews (HTL-24) */
export function listHotelReviews(
  hotelId: string,
  params?: { page?: number; limit?: number },
  options?: ApiFetchOptions,
) {
  return apiFetch<HotelReviewsPage>(
    `/hotels/${encodeURIComponent(hotelId)}/reviews`,
    {
      ...options,
      params: params ? { ...params } : undefined,
    },
  );
}

/* ---------------------------------------------------------------------------
 * Guest hotel details, availability and cities (HTL-02, HTL-09, HTL-10, HTL-15)
 * Shapes mirror backend/src/hotels/hotels.service.ts (hotelDetails, roomResponse,
 * availableRooms, listCities). All prices are integer cents (PAY-04).
 * ------------------------------------------------------------------------- */

/** Cancellation tier as returned by GET /api/hotels/:id (HTL-10). */
export interface HotelDetailsCancellationTier {
  /** Inclusive lower bound: days before check-in this tier starts applying. */
  daysBeforeCheckIn: number;
  refundPercentage: number;
}

/** A free room for the requested stay (HTL-15). */
export interface AvailableHotelRoom {
  id: string;
  number: number;
  /** Room type name, e.g. "Deluxe King"; null when the type was removed. */
  type: string | null;
  bedCount: number;
  maxOccupancy: number;
  /** Integer cents per night (PAY-04). */
  pricePerNight: number;
}

export interface AvailableHotelRoomWithTotal extends AvailableHotelRoom {
  /** pricePerNight × nights, integer cents. */
  totalStayPrice: number;
}

export interface HotelDetails {
  id: string;
  name: string;
  description: string | null;
  address: string;
  cityId: string;
  imageUrls: string[];
  starClass: number;
  amenities: string[];
  /** "HH:mm" (HTL-09) */
  checkInTime: string | null;
  checkOutTime: string | null;
  cancellationTiers: HotelDetailsCancellationTier[];
  /** 0 when the hotel has no ratings yet. */
  averageRating: number;
  /** Present only when checkIn/checkOut were supplied (ISO datetimes). */
  checkIn?: string;
  checkOut?: string;
  availableRooms?: AvailableHotelRoom[];
  /** Location names and visible review count (optional: backend PR #52). */
  city?: string | null;
  country?: string | null;
  reviewCount?: number;
}

export interface AvailableRoomsParams {
  /** YYYY-MM-DD */
  checkIn: string;
  /** YYYY-MM-DD */
  checkOut: string;
  guests?: number;
}

export interface AvailableRoomsResponse {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: AvailableHotelRoomWithTotal[];
}

export interface HotelCity {
  id: string;
  name: string;
  countryId: string;
  countryName: string;
}

/** GET /api/hotels/:id — 404 for missing or deactivated hotels (HTL-02) */
export function getHotelDetails(
  hotelId: string,
  stay?: { checkIn: string; checkOut: string },
  options?: ApiFetchOptions,
) {
  return apiFetch<HotelDetails>(`/hotels/${encodeURIComponent(hotelId)}`, {
    ...options,
    params: stay ? { checkIn: stay.checkIn, checkOut: stay.checkOut } : undefined,
  });
}

/** GET /api/hotels/:id/rooms/available (HTL-15) — `rooms: []` for deactivated hotels */
export function getAvailableRooms(
  hotelId: string,
  params: AvailableRoomsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<AvailableRoomsResponse>(
    `/hotels/${encodeURIComponent(hotelId)}/rooms/available`,
    { ...options, params: { ...params } },
  );
}

/** GET /api/hotels/cities (HTL-11) — unpaginated, sorted by name */
export function listCities(
  params?: { countryId?: string },
  options?: ApiFetchOptions,
) {
  return apiFetch<HotelCity[]>("/hotels/cities", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}
