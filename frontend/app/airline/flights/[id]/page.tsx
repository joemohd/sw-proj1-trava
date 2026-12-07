import type { Metadata } from "next";
import { Suspense } from "react";
import { AirlineFlightDetailView } from "@/components/dashboard/airline/AirlineFlightDetailView";

export const instant = false;

export const metadata: Metadata = {
  title: "Flight Details & Manifest — Trava Airline Moderator",
  description: "Edit flight schedule, cabins, and inspect passenger manifest.",
};

async function FlightDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AirlineFlightDetailView flightId={id} />;
}

export default function AirlineFlightDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <FlightDetailLoader params={params} />
    </Suspense>
  );
}
