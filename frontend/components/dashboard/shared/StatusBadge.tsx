"use client";

import { Badge, type BadgeTone } from "@/components/ui";

const STATUS_MAP: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  confirmed: { label: "Confirmed", tone: "success" },
  completed: { label: "Completed", tone: "accent" },
  scheduled: { label: "Scheduled", tone: "success" },
  available: { label: "Available", tone: "success" },
  resolved: { label: "Resolved", tone: "success" },

  "pending payment": { label: "Pending Payment", tone: "warning" },
  pending: { label: "Pending", tone: "warning" },
  open: { label: "Open", tone: "warning" },
  booked: { label: "Booked", tone: "accent" },
  departed: { label: "Departed", tone: "accent" },
  dismissed: { label: "Dismissed", tone: "accent" },

  suspended: { label: "Suspended", tone: "error" },
  deactivated: { label: "Deactivated", tone: "error" },
  cancelled: { label: "Cancelled", tone: "error" },
  expired: { label: "Expired", tone: "error" },
  blocked: { label: "Blocked", tone: "warning" },
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.trim().toLowerCase();
  const mapped = STATUS_MAP[key] ?? { label: status, tone: "accent" as const };
  return <Badge tone={mapped.tone}>{mapped.label}</Badge>;
}
