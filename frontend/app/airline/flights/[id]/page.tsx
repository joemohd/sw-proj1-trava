import type { Metadata } from "next";
import { Suspense } from "react";
import { AirlineFlightDetailView } from "@/components/dashboard/airline/AirlineFlightDetailView";

export const instant = false;

export const metadata: Metadata = {
  title: "Flight Details & Manifest — Trava Airline Moderator",
  description: "Edit flight schedule, cabins, and inspect passenger manifest.",
};

interface AirlineFlightRouteParams {
  id: string;
}

interface AirlineFlightDetailPageProps {
  params: Promise<AirlineFlightRouteParams>;
}

async function FlightDetailLoader({ params }: AirlineFlightDetailPageProps) {
  const { id } = await params;
  return <AirlineFlightDetailView flightId={id} />;
}

export default function AirlineFlightDetailPage({
  params,
}: AirlineFlightDetailPageProps) {
  return (
    <Suspense fallback={null}>
      <FlightDetailLoader params={params} />
    </Suspense>
  );
}
