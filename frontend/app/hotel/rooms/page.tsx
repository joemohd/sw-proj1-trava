import type { Metadata } from "next";
import { HotelRoomsView } from "@/components/dashboard/hotel/HotelRoomsView";

export const metadata: Metadata = {
  title: "Rooms & Windows — Trava Hotel Moderator",
  description: "Manage hotel room inventory, pricing, bookable windows, and blocked dates.",
};

export default function HotelRoomsPage() {
  return <HotelRoomsView />;
}
