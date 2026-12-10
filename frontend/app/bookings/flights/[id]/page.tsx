import type { Metadata } from "next";
import { Suspense } from "react";
import {
  FlightBookingDetailView,
  type FlightBookingNotice,
} from "@/components/flight-bookings/FlightBookingDetailView";
import { FlightBookingsSkeleton } from "@/components/flight-bookings/FlightBookingStates";
import { loadFlightBooking } from "@/components/flight-bookings/load-booking";
import { isObjectId } from "@/lib/api/payments";

export const metadata: Metadata = {
  title: "Flight booking — Trava",
  robots: { index: false },
};

interface FlightBookingPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const NOTICES: readonly Exclude<FlightBookingNotice, null>[] = ["seats-saved", "flight-changed"];

/**
 * Dynamic SSR (milestone-2, ACC-11, FLT-25): the signed-in user's booking.
 * Another user's booking is a 404 from the backend, rendered as not-found.
 */
async function FlightBookingDetail({ params, searchParams }: FlightBookingPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const initialBooking = await loadFlightBooking(id);

  const refundParam = query.refund;
  const refundIds = (Array.isArray(refundParam) ? refundParam : refundParam ? [refundParam] : [])
    .filter(isObjectId)
    .slice(0, 4);
  const noticeParam = Array.isArray(query.notice) ? query.notice[0] : query.notice;
  const notice = NOTICES.find((n) => n === noticeParam) ?? null;

  return (
    <FlightBookingDetailView
      bookingId={id}
      initialBooking={initialBooking}
      refundIds={refundIds}
      notice={notice}
    />
  );
}

export default function FlightBookingPage(props: FlightBookingPageProps) {
  return (
    <Suspense fallback={<FlightBookingsSkeleton rows={2} />}>
      <FlightBookingDetail {...props} />
    </Suspense>
  );
}
