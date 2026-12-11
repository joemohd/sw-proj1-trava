import "@/styles/itineraries.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnerItinerarySkeleton } from "@/components/itineraries/mine/ItineraryDossierView";
import { ItineraryEditorView } from "@/components/itineraries/planner/ItineraryEditorView";

export const metadata: Metadata = {
  title: "Plan itinerary — Trava",
  description: "Edit your trip's days, activities, budgets and transport.",
  robots: { index: false },
};

interface EditItineraryRouteParams {
  id: string;
}

interface EditItineraryPageProps {
  params: Promise<EditItineraryRouteParams>;
}

async function EditorParamsBridge({ params }: EditItineraryPageProps) {
  const { id } = await params;
  return <ItineraryEditorView itineraryId={id} />;
}

export default function EditItineraryPage({ params }: EditItineraryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="app-container itn-page">
          <OwnerItinerarySkeleton />
        </div>
      }
    >
      <EditorParamsBridge params={params} />
    </Suspense>
  );
}
