import "@/styles/itineraries.css";
import type { Metadata } from "next";
import { MyItinerariesView } from "@/components/itineraries/mine/MyItinerariesView";

export const metadata: Metadata = {
  title: "My itineraries — Trava",
  description: "Manage your trip plans, budgets and their visibility.",
  robots: { index: false },
};

export default function MyItinerariesPage() {
  return <MyItinerariesView />;
}
