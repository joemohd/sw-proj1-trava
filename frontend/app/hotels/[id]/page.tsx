import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import "@/styles/hotels.css";
import { HotelPoliciesPanel } from "@/components/hotels/HotelPoliciesPanel";
import { HotelProfile } from "@/components/hotels/HotelProfile";
import { HotelReviews } from "@/components/hotels/HotelReviews";
import { RoomBooking } from "@/components/hotels/RoomBooking";
import { PublicShell } from "@/components/layout/PublicShell";
import { Breadcrumbs, SkeletonBlock, SkeletonLine } from "@/components/ui";
import {
  ApiError,
  getAvailableRooms,
  listHotelReviews,
  type AvailableRoomsResponse,
  type HotelDetails,
} from "@/lib/api";
import { buildHotelSearchHref, HOTEL_PAGE_SIZE, MAX_GUESTS, MAX_ROOMS, parseHotelSearchParams } from "@/lib/hotels/search-params";
import { getCachedHotel, getHotelLocation } from "@/lib/hotels/server-data";
import { validateStayDates } from "@/lib/hotels/stay";

type RawSearchParams = Record<string, string | string[] | undefined>;

interface HotelPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}

export async function generateMetadata({ params }: Pick<HotelPageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  const hotel = await getCachedHotel(id).catch(() => null);
  if (!hotel) {
    return { title: "Hotel not found — Trava" };
  }
  return {
    title: `${hotel.name} — Hotels — Trava`,
    description: (hotel.description ?? `Rooms, policies and guest reviews for ${hotel.name}.`).slice(0, 160),
  };
}

function first(raw: string | string[] | undefined): string {
  return (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
}

function optionalCount(raw: string | string[] | undefined, max: number): number | undefined {
  const value = first(raw);
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= max ? parsed : undefined;
}

/**
 * Availability is per request (HTL-15): read the stay from the URL, then fetch
 * free rooms uncached. Keyed by dates so the selection resets when they change.
 */
async function HotelRooms({ hotel, searchParams }: { hotel: HotelDetails; searchParams: Promise<RawSearchParams> }) {
  const raw = await searchParams;
  // Validating against "today" must happen at request time (partialPrefetching).
  await connection();

  const checkIn = first(raw.checkIn);
  const checkOut = first(raw.checkOut);
  const requested = { guests: optionalCount(raw.guests, MAX_GUESTS), rooms: optionalCount(raw.rooms, MAX_ROOMS) };
  const hasDates = Boolean(checkIn || checkOut);
  const stayErrors = hasDates ? validateStayDates(checkIn, checkOut) : {};
  const stay = hasDates && !stayErrors.checkIn && !stayErrors.checkOut ? { checkIn, checkOut } : null;

  let availability: AvailableRoomsResponse | null = null;
  let availabilityError: string | null = null;
  if (stay) {
    try {
      availability = await getAvailableRooms(hotel.id, stay);
    } catch (error) {
      availabilityError =
        error instanceof ApiError && error.status < 500
          ? (error.messages[0] ?? "These dates can't be checked.")
          : "Something went wrong on our side. Please try again.";
    }
  }

  return (
    <RoomBooking
      key={`${checkIn}|${checkOut}`}
      hotelId={hotel.id}
      hotelName={hotel.name}
      checkInTime={hotel.checkInTime}
      checkOutTime={hotel.checkOutTime}
      stay={stay}
      initialDates={{ checkIn, checkOut }}
      initialStayErrors={stayErrors}
      requested={requested}
      availability={availability}
      availabilityError={availabilityError}
    />
  );
}

/** Hotel profile, policies, rooms and reviews (HTL-02, HTL-09, HTL-10, HTL-15, HTL-24). */
async function HotelDetail({ params, searchParams }: HotelPageProps) {
  const { id } = await params;
  const hotel = await getCachedHotel(id);
  if (!hotel) notFound();

  const [location, reviews] = await Promise.all([
    getHotelLocation(hotel),
    listHotelReviews(hotel.id, { page: 1, limit: HOTEL_PAGE_SIZE }).catch(() => null),
  ]);
  const raw = await searchParams;
  const originalSearch = first(raw.search);
  const backCriteria = originalSearch
    ? Object.fromEntries(new URLSearchParams(originalSearch))
    : { checkIn: raw.checkIn, checkOut: raw.checkOut, guests: raw.guests, rooms: raw.rooms };
  const backToSearch = buildHotelSearchHref(parseHotelSearchParams(backCriteria));

  return (
    <div className="app-container hotel-detail">
      <Breadcrumbs
        items={[
          { label: "Hotels", href: backToSearch },
          { label: hotel.name },
        ]}
      />

      <HotelProfile
        hotel={hotel}
        city={location.city}
        country={location.country}
        reviewCount={hotel.reviewCount ?? reviews?.total ?? 0}
        aside={
          <HotelPoliciesPanel
            checkInTime={hotel.checkInTime}
            checkOutTime={hotel.checkOutTime}
            tiers={hotel.cancellationTiers}
          />
        }
      />

      <Suspense fallback={<RoomsSkeleton />}>
        <HotelRooms hotel={hotel} searchParams={searchParams} />
      </Suspense>

      <HotelReviews hotelId={hotel.id} initialPage={reviews} averageRating={hotel.averageRating} />
    </div>
  );
}

export default function HotelPage({ params, searchParams }: HotelPageProps) {
  return (
    <PublicShell mainLabel="Hotel details">
      <Suspense fallback={<HotelDetailSkeleton />}>
        <HotelDetail params={params} searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}

function RoomsSkeleton() {
  return (
    <div className="hotel-booking" role="status" aria-busy="true" aria-label="Loading rooms">
      <div className="hotel-booking-main">
        <SkeletonLine variant="title" />
        <SkeletonBlock className="hotel-room-skeleton" />
        <SkeletonBlock className="hotel-room-skeleton" />
      </div>
    </div>
  );
}

function HotelDetailSkeleton() {
  return (
    <div className="app-container hotel-detail" role="status" aria-busy="true" aria-label="Loading hotel">
      <SkeletonLine variant="short" />
      <SkeletonLine variant="title" />
      <SkeletonBlock className="hotel-gallery-skeleton" />
      <SkeletonLine />
      <SkeletonLine variant="short" />
    </div>
  );
}
