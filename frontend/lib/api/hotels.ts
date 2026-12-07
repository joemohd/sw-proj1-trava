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
