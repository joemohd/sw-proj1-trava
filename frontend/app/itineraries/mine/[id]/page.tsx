import "@/styles/itineraries.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ItineraryDossierView, OwnerItinerarySkeleton } from "@/components/itineraries/mine/ItineraryDossierView";

export const metadata: Metadata = {
  title: "My itinerary — Trava",
  description: "Your trip plan with days, bookings and budget.",
  robots: { index: false },
};

interface MyItineraryRouteParams {
  id: string;
}

interface MyItineraryPageProps {
  params: Promise<MyItineraryRouteParams>;
}

async function DossierParamsBridge({ params }: MyItineraryPageProps) {
  const { id } = await params;
  return <ItineraryDossierView itineraryId={id} />;
}

export default function MyItineraryPage({ params }: MyItineraryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="app-container itn-page">
          <OwnerItinerarySkeleton />
        </div>
      }
    >
      <DossierParamsBridge params={params} />
    </Suspense>
  );
}
