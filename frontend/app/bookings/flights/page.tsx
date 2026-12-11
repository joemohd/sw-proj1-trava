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
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function pageParam(value: string | string[] | undefined): number {
  const n = Number(first(value));
  if (Number.isInteger(n) && n >= 1) {
    return n;
  }
  return 1;
}

async function MyFlightBookingsLoader({ searchParams }: MyFlightBookingsPageProps) {
  const params = await searchParams;
  const tabParam = first(params.tab);
  let tab: FlightBookingGroup = "upcoming";
  if (FLIGHT_BOOKING_GROUPS.includes(tabParam as FlightBookingGroup)) {
    tab = tabParam as FlightBookingGroup;
  }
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
    if (result.kind === "ok") {
      initialData = result.data;
    }
  } catch {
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
