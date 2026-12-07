import type { Metadata } from "next";
import { AirlineFlightsView } from "@/components/dashboard/airline/AirlineFlightsView";

export const metadata: Metadata = {
  title: "Flights — Trava Airline Moderator",
  description: "Manage scheduled flights, routes, cabins, and airport-local schedules.",
};

export default function AirlineFlightsPage() {
  return <AirlineFlightsView />;
}
