import type { Metadata } from "next";
import { Suspense } from "react";
import { SkeletonBlock, SkeletonLine } from "@/components/ui";
import "@/styles/role-workspace.css";
import { AirlineFlightDetailView } from "@/components/dashboard/airline/AirlineFlightDetailView";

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
    <Suspense fallback={
      <div className="app-container role-stack py-10" role="status" aria-busy="true" aria-label="Loading flight details">
        <SkeletonLine variant="title" />
        <SkeletonBlock className="role-skeleton-lg" />
      </div>
    }>
      <FlightDetailLoader params={params} />
    </Suspense>
  );
}
