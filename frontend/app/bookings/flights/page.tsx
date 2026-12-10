import type { Metadata } from "next";
import { Suspense } from "react";
import { FlightBookingsSkeleton } from "@/components/flight-bookings/FlightBookingStates";
import {
  MyFlightBookingsView,
  type FlightBookingPages,
} from "@/components/flight-bookings/MyFlightBookingsView";
import {
  FLIGHT_BOOKING_GROUPS,
  FLIGHT_BOOKING_PAGE_PARAM,
  type FlightBookingGroup,
  type FlightBookingListResponse,
} from "@/lib/api/flight-bookings";
import { getServerFlightBookings } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "My flights — Trava",
  robots: { index: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

interface MyFlightBookingsPageProps {
  searchParams: Promise<SearchParams>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pageParam(value: string | string[] | undefined): number {
  const n = Number(first(value));
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/**
 * Dynamic SSR with the signed-in user's cookie (milestone-2, ACC-11, FLT-25).
 * If the server can't authenticate, the client view loads the list itself
 * once AuthenticatedShell has refreshed the session (ACC-10).
 */
async function MyFlightBookingsLoader({ searchParams }: MyFlightBookingsPageProps) {
  const params = await searchParams;
  const tabParam = first(params.tab);
  const tab: FlightBookingGroup = FLIGHT_BOOKING_GROUPS.includes(tabParam as FlightBookingGroup)
    ? (tabParam as FlightBookingGroup)
    : "upcoming";
  const pages = Object.fromEntries(
    FLIGHT_BOOKING_GROUPS.map((group) => [group, pageParam(params[FLIGHT_BOOKING_PAGE_PARAM[group]])]),
  ) as FlightBookingPages;

  let initialData: FlightBookingListResponse | null = null;
  try {
    const result = await getServerFlightBookings({
      upcomingPage: pages.upcoming,
      pastPage: pages.past,
      cancelledPage: pages.cancelled,
    });
    if (result.kind === "ok") initialData = result.data;
  } catch {
    // Backend unreachable: the client view retries and shows an error state.
  }

  return <MyFlightBookingsView initialData={initialData} initialTab={tab} initialPages={pages} />;
}

export default function MyFlightBookingsPage(props: MyFlightBookingsPageProps) {
  return (
    <Suspense fallback={<FlightBookingsSkeleton />}>
      <MyFlightBookingsLoader {...props} />
    </Suspense>
  );
}
