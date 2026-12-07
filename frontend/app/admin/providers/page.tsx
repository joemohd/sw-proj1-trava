import type { Metadata } from "next";
import { AdminProvidersView } from "@/components/dashboard/admin/AdminProvidersView";

export const metadata: Metadata = {
  title: "Providers — Trava Admin",
  description: "Manage airlines, hotels, moderator assignments, and provider availability.",
};

export default function AdminProvidersPage() {
  return <AdminProvidersView />;
}
