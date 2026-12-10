/**
 * Cached public hotel data for server components ('use cache', milestone-2).
 * Hotel profiles and the city list change rarely; availability is never
 * cached (fetched per request where it's used).
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  ApiError,
  getHotelDetails,
  listCities,
  type HotelCity,
  type HotelDetails,
} from "@/lib/api";
import { getServerHotelBooking, getServerHotelBookingPolicies } from "@/lib/api/server";

export const HOTEL_CACHE_TAGS = {
  cities: "hotel-cities",
  hotel: (id: string) => `hotel-${id}`,
};

/** All cities with country names. Failures throw and are not cached. */
export async function getCachedCities(): Promise<HotelCity[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(HOTEL_CACHE_TAGS.cities);
  return listCities();
}

/**
 * Public hotel profile (HTL-02). Returns null for missing or deactivated
 * hotels (backend 404) so callers can notFound(); other errors throw.
 */
export async function getCachedHotel(hotelId: string): Promise<HotelDetails | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(HOTEL_CACHE_TAGS.hotel(hotelId));
  try {
    return await getHotelDetails(hotelId);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}

/** "Oia, Santorini, Greece"-style location line from address + cityId. */
export async function getHotelLocation(hotel: HotelDetails) {
  // Newer backends return the names directly (PR #52); older ones need the lookup.
  if (hotel.city !== undefined || hotel.country !== undefined) {
    return { city: hotel.city ?? null, country: hotel.country ?? null };
  }
  const cities = await getCachedCities().catch(() => [] as HotelCity[]);
  const city = cities.find((item) => item.id === hotel.cityId);
  return { city: city?.name ?? null, country: city?.countryName ?? null };
}

/**
 * The signed-in user's reservation and its policies for checkout and
 * confirmation (PAY-02, HTL-17). Never cached. Either part is null when the
 * server couldn't load it (expired session, backend down): the client view
 * then loads it itself.
 */
export async function loadReservationForPayment(bookingId: string) {
  const [booking, policies] = await Promise.all([
    getServerHotelBooking(bookingId).catch(() => null),
    getServerHotelBookingPolicies(bookingId).catch(() => null),
  ]);
  return {
    missing: booking?.kind === "not-found",
    booking: booking?.kind === "ok" ? booking.data : null,
    policies: policies?.kind === "ok" ? policies.data : null,
  };
}
