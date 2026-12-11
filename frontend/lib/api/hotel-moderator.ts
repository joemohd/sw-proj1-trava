import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { apiFetch, type ApiFetchOptions } from "./client";
import type { ProviderStatus } from "./admin";

export type RoomStatus = "active" | "deactivated";

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface HotelCancellationTier {
  daysBeforeCheckIn: number;
  refundPercentage: number;
}

export interface MyHotelProfile {
  id: string;
  name: string;
  description: string | null;
  address: string;
  cityId: string;
  countryId: string;
  city: string | null;
  country: string | null;
  imageUrls: string[];
  starClass: number;
  amenities: string[];
  checkInTime: string | null;
  checkOutTime: string | null;
  cancellationTiers: HotelCancellationTier[];
  averageRating: number;
  status: ProviderStatus;
}

export interface CityOption {
  id: string;
  name: string;
  countryId: string;
  countryName: string;
}

export interface HotelRoomItem {
  id: string;
  number: number;
  type: string | null;
  bedCount: number;
  maxOccupancy: number;
  pricePerNight: number;
  status: RoomStatus;
  availability: DateRange[];
  blockedDates: DateRange[];
}

export interface HotelRoomsPage {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  items: HotelRoomItem[];
}

export interface CreateRoomPayload {
  number: number;
  type: string;
  bedCount: number;
  maxOccupancy: number;
  pricePerNight: number;
}

export interface UpdateRoomPayload {
  bedCount?: number;
  maxOccupancy?: number;
  pricePerNight?: number;
  status?: RoomStatus;
  availability?: DateRange[];
}

export interface RoomAvailabilityStatusItem extends HotelRoomItem {
  availabilityStatus: "available" | "booked" | "blocked";
  reservationReference: string | null;
  deactivated: boolean;
}

export interface HotelAvailabilityResponse {
  hotelId: string;
  startDate: string;
  endDate: string;
  rooms: RoomAvailabilityStatusItem[];
}

export interface ModeratorHotelReservationGuest {
  _id?: string;
  name?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  emailAddress?: string;
}

export interface ModeratorHotelReservationRoom {
  roomId: string;
  guests: number;
}

export interface ModeratorHotelReservation {
  id: string;
  guest: ModeratorHotelReservationGuest | null;
  rooms: ModeratorHotelReservationRoom[];
  checkIn: string;
  checkOut: string;
  nights: number;
  status: string;
  total: number | null;
}

export interface ModeratorHotelReservationsPage {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  items: ModeratorHotelReservation[];
}

export interface UpdateHotelProfilePayload {
  name?: string;
  address?: string;
  cityId?: string;
  countryId?: string;
  description?: string;
  imageUrls?: string[];
  starClass?: number;
  amenities?: string[];
}

export interface UpdateHotelPoliciesPayload {
  checkInTime: string;
  checkOutTime: string;
  cancellationTiers: HotelCancellationTier[];
}

export function getMyHotel(
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<MyHotelProfile> {
  return apiFetch<MyHotelProfile>("/hotels/mine", {
    signal: options?.signal,
  });
}

export function listReferenceCities(
  countryId?: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<CityOption[]> {
  let params: ApiFetchOptions["params"];
  if (countryId) {
    params = { countryId };
  }
  return apiFetch<CityOption[]>("/hotels/cities", {
    params,
    signal: options?.signal,
  });
}

export function updateHotelProfile(
  hotelId: string,
  payload: UpdateHotelProfilePayload,
) {
  return apiFetch<MyHotelProfile>(`/hotels/${hotelId}`, {
    method: "PATCH",
    body: payload,
  });
}

export function listHotelRooms(
  hotelId: string,
  page = 1,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<HotelRoomsPage> {
  return apiFetch<HotelRoomsPage>(`/hotels/${hotelId}/rooms`, {
    params: { page },
    signal: options?.signal,
  });
}

export function createHotelRoom(
  hotelId: string,
  payload: CreateRoomPayload,
): Promise<HotelRoomItem> {
  return apiFetch<HotelRoomItem>(`/hotels/${hotelId}/rooms`, {
    method: "POST",
    body: payload,
  });
}

export function updateHotelRoom(
  hotelId: string,
  roomId: string,
  payload: UpdateRoomPayload,
): Promise<HotelRoomItem> {
  return apiFetch<HotelRoomItem>(`/hotels/${hotelId}/rooms/${roomId}`, {
    method: "PATCH",
    body: payload,
  });
}

export interface DeleteHotelRoomResponse {
  message: string;
}

export interface UpdateRoomBlockedDatesPayload extends DateRange {
  action: "block" | "unblock";
}

export interface ListHotelReservationsParams {
  page?: number;
  limit?: number;
  status?: string;
}

export interface UpdateHotelPoliciesResponse {
  hotelId: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  cancellationTiers: HotelCancellationTier[];
}

export function deleteHotelRoom(
  hotelId: string,
  roomId: string,
): Promise<DeleteHotelRoomResponse> {
  return apiFetch<DeleteHotelRoomResponse>(`/hotels/${hotelId}/rooms/${roomId}`, {
    method: "DELETE",
  });
}

export function addRoomAvailability(
  hotelId: string,
  roomId: string,
  range: DateRange,
): Promise<HotelRoomItem> {
  return apiFetch<HotelRoomItem>(
    `/hotels/${hotelId}/rooms/${roomId}/availability`,
    {
      method: "POST",
      body: range,
    },
  );
}

export function updateRoomBlockedDates(
  hotelId: string,
  roomId: string,
  payload: UpdateRoomBlockedDatesPayload,
): Promise<HotelRoomItem> {
  return apiFetch<HotelRoomItem>(
    `/hotels/${hotelId}/rooms/${roomId}/availability`,
    {
      method: "PATCH",
      body: payload,
    },
  );
}

export function getHotelAvailability(
  hotelId: string,
  startDate: string,
  endDate: string,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<HotelAvailabilityResponse> {
  return apiFetch<HotelAvailabilityResponse>(`/hotels/${hotelId}/availability`, {
    params: { startDate, endDate },
    signal: options?.signal,
  });
}

export function listHotelReservations(
  hotelId: string,
  params?: ListHotelReservationsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<ModeratorHotelReservationsPage> {
  return apiFetch<ModeratorHotelReservationsPage>(
    `/hotels/${hotelId}/reservations`,
    {
      params: { limit: DESIGN_TOKENS.DEFAULT_PAGE_SIZE, ...params },
      signal: options?.signal,
    },
  );
}

export function replyToHotelReview(reviewId: string, text: string) {
  return apiFetch(`/reviews/${reviewId}/reply`, {
    method: "POST",
    body: { text },
  });
}

export function updateHotelPolicies(
  hotelId: string,
  payload: UpdateHotelPoliciesPayload,
) {
  return apiFetch<UpdateHotelPoliciesResponse>(`/hotels/${hotelId}/policies`, {
    method: "PUT",
    body: payload,
  });
}
