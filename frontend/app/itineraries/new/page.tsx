import "@/styles/itineraries.css";
import type { Metadata } from "next";
import { NewItineraryView } from "@/components/itineraries/mine/NewItineraryView";

export const metadata: Metadata = {
  title: "New itinerary — Trava",
  description: "Start planning a new trip day by day.",
  robots: { index: false },
};

export default function NewItineraryPage() {
  return <NewItineraryView />;
}
