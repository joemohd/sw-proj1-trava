import type { Metadata } from "next";
import { HotelPoliciesView } from "@/components/dashboard/hotel/HotelPoliciesView";

export const metadata: Metadata = {
  title: "Hotel Policies — Trava Hotel Moderator",
  description: "Configure standard check-in/check-out times and cancellation tiers.",
};

export default function HotelPoliciesPage() {
  return <HotelPoliciesView />;
}
