import type { Metadata } from "next";
import { HotelReviewsView } from "@/components/dashboard/hotel/HotelReviewsView";

export const metadata: Metadata = {
  title: "Guest Reviews — Trava Hotel Moderator",
  description: "View guest ratings and publish official hotel replies.",
};

export default function HotelReviewsPage() {
  return <HotelReviewsView />;
}
