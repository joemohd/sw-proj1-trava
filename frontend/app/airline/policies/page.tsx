import type { Metadata } from "next";
import { AirlinePoliciesView } from "@/components/dashboard/airline/AirlinePoliciesView";

export const metadata: Metadata = {
  title: "Airline Policies — Trava Airline Moderator",
  description: "Configure extra baggage fees and cancellation refund tiers.",
};

export default function AirlinePoliciesPage() {
  return <AirlinePoliciesView />;
}
