import type { Metadata } from "next";
import { AdminAuditLogsView } from "@/components/dashboard/admin/AdminAuditLogsView";

export const metadata: Metadata = {
  title: "Audit Logs — Trava Admin",
  description: "Chronological audit trail of administrative actions on Trava.",
};

export default function AdminAuditLogsPage() {
  return <AdminAuditLogsView />;
}
