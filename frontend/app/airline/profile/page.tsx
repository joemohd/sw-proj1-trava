import type { Metadata } from "next";
import { AirlineProfileView } from "@/components/dashboard/airline/AirlineProfileView";

export const metadata: Metadata = {
  title: "Airline Profile — Trava Airline Moderator",
  description: "Edit your assigned airline name, IATA code, and logo.",
};

export default function AirlineProfilePage() {
  return <AirlineProfileView />;
}
