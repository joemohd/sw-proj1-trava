import type { Metadata } from "next";
import { HotelProfileView } from "@/components/dashboard/hotel/HotelProfileView";

export const metadata: Metadata = {
  title: "Hotel Profile — Trava Hotel Moderator",
  description: "Edit your hotel details, amenities, and gallery photos.",
};

export default function HotelProfilePage() {
  return <HotelProfileView />;
}
