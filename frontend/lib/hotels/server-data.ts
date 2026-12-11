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

const HOTEL_CACHE_TAGS = {
  cities: "hotel-cities",
  hotel: (id: string) => `hotel-${id}`,
};

export async function getCachedCities(): Promise<HotelCity[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(HOTEL_CACHE_TAGS.cities);
  return listCities();
}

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

export async function getHotelLocation(hotel: HotelDetails) {
  if (hotel.city !== undefined || hotel.country !== undefined) {
    return { city: hotel.city ?? null, country: hotel.country ?? null };
  }
  const cities = await getCachedCities().catch(() => [] as HotelCity[]);
  const city = cities.find((item) => item.id === hotel.cityId);
  return { city: city?.name ?? null, country: city?.countryName ?? null };
}

export async function loadReservationForPayment(bookingId: string) {
  const [booking, policies] = await Promise.all([
    getServerHotelBooking(bookingId).catch(() => null),
    getServerHotelBookingPolicies(bookingId).catch(() => null),
  ]);
  let bookingData = null;
  if (booking?.kind === "ok") {
    bookingData = booking.data;
  }
  let policiesData = null;
  if (policies?.kind === "ok") {
    policiesData = policies.data;
  }
  return {
    missing: booking?.kind === "not-found",
    booking: bookingData,
    policies: policiesData,
  };
}
