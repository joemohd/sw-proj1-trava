import type { Metadata } from "next";
import { HotelAvailabilityView } from "@/components/dashboard/hotel/HotelAvailabilityView";

export const metadata: Metadata = {
  title: "Availability Overview — Trava Hotel Moderator",
  description: "Inspect room availability, bookings, and blocked dates across a range.",
};

export default function HotelAvailabilityPage() {
  return <HotelAvailabilityView />;
}
