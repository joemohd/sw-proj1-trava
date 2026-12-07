import type { Metadata } from "next";
import { AdminBookingsView } from "@/components/dashboard/admin/AdminBookingsView";

export const metadata: Metadata = {
  title: "Platform Bookings — Trava Admin",
  description: "Read-only ledger of all flight and hotel bookings on Trava.",
};

export default function AdminBookingsPage() {
  return <AdminBookingsView />;
}
