import type { Metadata } from "next";
import { AdminModerationView } from "@/components/dashboard/admin/AdminModerationView";

export const metadata: Metadata = {
  title: "Content Moderation — Trava Admin",
  description: "Review user reports and moderate community content.",
};

export default function AdminModerationPage() {
  return <AdminModerationView />;
}
