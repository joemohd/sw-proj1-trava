import type { Metadata } from "next";
import { AdminAccountsView } from "@/components/dashboard/admin/AdminAccountsView";

export const metadata: Metadata = {
  title: "Accounts & Moderators — Trava Admin",
  description: "Manage platform users, moderators, suspensions, and password resets.",
};

export default function AdminAccountsPage() {
  return <AdminAccountsView />;
}
