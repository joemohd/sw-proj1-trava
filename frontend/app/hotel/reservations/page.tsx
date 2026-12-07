import type { Metadata } from "next";
import { HotelReservationsView } from "@/components/dashboard/hotel/HotelReservationsView";

export const metadata: Metadata = {
  title: "Reservations — Trava Hotel Moderator",
  description: "View and filter guest reservations for your hotel.",
};

export default function HotelReservationsPage() {
  return <HotelReservationsView />;
}
