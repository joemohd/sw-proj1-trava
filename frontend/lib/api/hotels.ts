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

export interface HotelReviewReply {
  text: string;
  repliedAt: string;
}

export interface HotelReviewItem {
  id: string | null;
  rating: number;
  comment: string;
  reply: HotelReviewReply | null;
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

export function searchHotels(
  params: SearchHotelsParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<SearchHotelsResponse>("/hotels/search", {
    ...options,
    params: { ...params },
  });
}

export interface ListHotelReviewsParams {
  page?: number;
  limit?: number;
}

export function listHotelReviews(
  hotelId: string,
  params?: ListHotelReviewsParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<HotelReviewsPage>(
    `/hotels/${encodeURIComponent(hotelId)}/reviews`,
    {
      ...options,
      params: queryParams,
    },
  );
}

export interface HotelDetailsCancellationTier {
  daysBeforeCheckIn: number;
  refundPercentage: number;
}

interface AvailableHotelRoom {
  id: string;
  number: number;
  type: string | null;
  bedCount: number;
  maxOccupancy: number;
  pricePerNight: number;
}

export interface AvailableHotelRoomWithTotal extends AvailableHotelRoom {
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
  checkInTime: string | null;
  checkOutTime: string | null;
  cancellationTiers: HotelDetailsCancellationTier[];
  averageRating: number;
  checkIn?: string;
  checkOut?: string;
  availableRooms?: AvailableHotelRoom[];
  city?: string | null;
  country?: string | null;
  reviewCount?: number;
}

export interface AvailableRoomsParams {
  checkIn: string;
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

export interface HotelDetailsStayParams {
  checkIn: string;
  checkOut: string;
}

export interface ListCitiesParams {
  countryId?: string;
}

export function getHotelDetails(
  hotelId: string,
  stay?: HotelDetailsStayParams,
  options?: ApiFetchOptions,
) {
  let params: ApiFetchOptions["params"];
  if (stay) {
    params = { checkIn: stay.checkIn, checkOut: stay.checkOut };
  }
  return apiFetch<HotelDetails>(`/hotels/${encodeURIComponent(hotelId)}`, {
    ...options,
    params,
  });
}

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

export function listCities(
  params?: ListCitiesParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<HotelCity[]>("/hotels/cities", {
    ...options,
    params: queryParams,
  });
}
