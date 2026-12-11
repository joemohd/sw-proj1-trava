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

interface FlightBookingRouteParams {
  id: string;
}

interface FlightBookingPageProps {
  params: Promise<FlightBookingRouteParams>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const NOTICES: readonly Exclude<FlightBookingNotice, null>[] = ["seats-saved", "flight-changed"];

async function FlightBookingDetail({ params, searchParams }: FlightBookingPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const initialBooking = await loadFlightBooking(id);

  const refundParam = query.refund;
  let rawRefunds: string[] = [];
  if (Array.isArray(refundParam)) {
    rawRefunds = refundParam;
  } else if (refundParam) {
    rawRefunds = [refundParam];
  }
  const refundIds = rawRefunds.filter(isObjectId).slice(0, 4);

  let noticeParam: string | undefined;
  if (Array.isArray(query.notice)) {
    noticeParam = query.notice[0];
  } else {
    noticeParam = query.notice;
  }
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
