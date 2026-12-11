import type { Metadata } from "next";
import { AdminAnalyticsView } from "@/components/dashboard/admin/AdminAnalyticsView";

export const metadata: Metadata = {
  title: "Provider Analytics — Trava Admin",
  description: "Bookings volume and revenue analytics per airline and hotel.",
};

export default function AdminAnalyticsPage() {
  return <AdminAnalyticsView />;
}
