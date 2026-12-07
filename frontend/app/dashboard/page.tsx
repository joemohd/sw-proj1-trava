import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/DashboardView";

export const metadata: Metadata = {
  title: "Dashboard — Trava",
  description: "Your Trava dashboard.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
