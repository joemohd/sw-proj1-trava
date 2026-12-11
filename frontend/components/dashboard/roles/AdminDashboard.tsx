"use client";

import "@/styles/role-workspace.css";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BellIcon,
  BookOpenIcon,
  ButtonLink,
  HotelIcon,
  KpiDeck,
  Tag,
  WalletIcon,
} from "@/components/ui";
import {
  listAdminAccounts,
  listAdminAuditLogs,
  listAdminBookings,
  listAdminProviders,
  listAdminReports,
  type AdminAccount,
  type AdminBookingItem,
  type AdminProviderItem,
  type AdminReportEntry,
  type AuditLogEntry,
} from "@/lib/api";
import {
  formatAuditAction,
  formatCents,
  formatShortDate,
  formatTodayLabel,
} from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { DashboardCard } from "../DashboardCard";
import { RolePageHeader, StatusBadge } from "../shared";
import type { RoleDashboardProps } from "./types";

interface AdminOverviewErrors {
  accounts: boolean;
  reports: boolean;
  bookings: boolean;
  providers: boolean;
  audits: boolean;
}

interface AdminOverviewState {
  accountsTotal: number;
  recentAccounts: AdminAccount[];
  openReportsTotal: number;
  openReports: AdminReportEntry[];
  bookingsTotal: number;
  recentBookings: AdminBookingItem[];
  providersTotal: number;
  recentProviders: AdminProviderItem[];
  auditTotal: number;
  recentAudits: AuditLogEntry[];
  errors: AdminOverviewErrors;
}

const INITIAL_STATE: AdminOverviewState = {
  accountsTotal: 0,
  recentAccounts: [],
  openReportsTotal: 0,
  openReports: [],
  bookingsTotal: 0,
  recentBookings: [],
  providersTotal: 0,
  recentProviders: [],
  auditTotal: 0,
  recentAudits: [],
  errors: {
    accounts: false,
    reports: false,
    bookings: false,
    providers: false,
    audits: false,
  },
};

export function AdminDashboard({ user }: RoleDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<AdminOverviewState>(INITIAL_STATE);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    const [accountsRes, reportsRes, bookingsRes, providersRes, auditsRes] =
      await Promise.allSettled([
        listAdminAccounts({ page: 1 }, { signal }),
        listAdminReports({ page: 1, status: "open" }, { signal }),
        listAdminBookings({ page: 1 }, { signal }),
        listAdminProviders({ page: 1 }, { signal }),
        listAdminAuditLogs({ page: 1 }, { signal }),
      ]);

    if (signal?.aborted) {
      return;
    }

    let accountsTotal = 0;
    let recentAccounts: AdminAccount[] = [];
    if (accountsRes.status === "fulfilled") {
      accountsTotal = accountsRes.value.total;
      recentAccounts = accountsRes.value.items.slice(0, 4);
    }

    let openReportsTotal = 0;
    let openReports: AdminReportEntry[] = [];
    if (reportsRes.status === "fulfilled") {
      openReportsTotal = reportsRes.value.total;
      openReports = reportsRes.value.items.slice(0, 4);
    }

    let bookingsTotal = 0;
    let recentBookings: AdminBookingItem[] = [];
    if (bookingsRes.status === "fulfilled") {
      bookingsTotal = bookingsRes.value.total;
      recentBookings = bookingsRes.value.items.slice(0, 4);
    }

    let providersTotal = 0;
    let recentProviders: AdminProviderItem[] = [];
    if (providersRes.status === "fulfilled") {
      providersTotal = providersRes.value.total;
      recentProviders = providersRes.value.items.slice(0, 4);
    }

    let auditTotal = 0;
    let recentAudits: AuditLogEntry[] = [];
    if (auditsRes.status === "fulfilled") {
      auditTotal = auditsRes.value.total;
      recentAudits = auditsRes.value.items.slice(0, 4);
    }

    setState({
      accountsTotal,
      recentAccounts,
      openReportsTotal,
      openReports,
      bookingsTotal,
      recentBookings,
      providersTotal,
      recentProviders,
      auditTotal,
      recentAudits,
      errors: {
        accounts: accountsRes.status === "rejected",
        reports: reportsRes.status === "rejected",
        bookings: bookingsRes.status === "rejected",
        providers: providersRes.status === "rejected",
        audits: auditsRes.status === "rejected",
      },
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadOverview(controller.signal));
    return () => controller.abort();
  }, [loadOverview]);

  const handleRetry = () => {
    setLoading(true);
    void loadOverview();
  };

  let accountsValue = state.accountsTotal.toLocaleString();
  let openReportsValue = state.openReportsTotal.toLocaleString();
  let bookingsValue = state.bookingsTotal.toLocaleString();
  let auditValue = state.auditTotal.toLocaleString();
  if (loading) {
    accountsValue = "—";
    openReportsValue = "—";
    bookingsValue = "—";
    auditValue = "—";
  }

  let openReportsDelta: string | undefined;
  if (!loading && !state.errors.reports) {
    openReportsDelta = "Queue clear";
  }
  let openReportsDeltaTone: "positive" | "negative" = "positive";
  if (!loading && !state.errors.reports && state.openReportsTotal > 0) {
    openReportsDelta = "Requires moderation review";
    openReportsDeltaTone = "negative";
  }

  let openReportsPluralSuffix = "s";
  if (state.openReportsTotal === 1) {
    openReportsPluralSuffix = "";
  }

  let openReportsContent: ReactNode;
  if (state.openReports.length === 0) {
    openReportsContent = (
      <p className="dash-card-copy">
        No open content reports right now. Community posts, comments,
        reviews, and itineraries are all clear.
      </p>
    );
  } else {
    openReportsContent = (
      <ul className="role-mini-list">
        {state.openReports.map((report) => (
          <li key={report.id} className="role-mini-item">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Tag>{report.targetType}</Tag>
                <span className="role-mini-primary truncate">
                  {report.target.summary || report.targetId}
                </span>
              </div>
              <p className="m-0 mt-1 text-xs text-text-secondary">
                {report.reason}
              </p>
            </div>
            <span className="role-mini-meta shrink-0">
              {formatShortDate(report.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  let recentAccountsContent: ReactNode;
  if (state.recentAccounts.length === 0) {
    recentAccountsContent = <p className="dash-card-copy">No accounts found.</p>;
  } else {
    recentAccountsContent = (
      <ul className="role-mini-list">
        {state.recentAccounts.map((acc) => (
          <li key={acc.id} className="role-mini-item">
            <div className="min-w-0 flex-1">
              <div className="role-mini-primary truncate">
                {acc.fullName}
              </div>
              <div className="role-mini-meta truncate">
                {acc.emailAddress} · {acc.role}
              </div>
            </div>
            <StatusBadge status={acc.status} />
          </li>
        ))}
      </ul>
    );
  }

  let recentBookingsContent: ReactNode;
  if (state.recentBookings.length === 0) {
    recentBookingsContent = (
      <p className="dash-card-copy">No bookings recorded yet.</p>
    );
  } else {
    recentBookingsContent = (
      <ul className="role-mini-list">
        {state.recentBookings.map((b) => (
          <li key={b.id} className="role-mini-item">
            <div className="min-w-0 flex-1">
              <div className="role-mini-primary truncate">
                {b.provider?.name ?? b.type}
              </div>
              <div className="role-mini-meta">
                {b.reference ?? b.id.slice(-6)} · {formatCents(b.amount)}
              </div>
            </div>
            <StatusBadge status={b.status} />
          </li>
        ))}
      </ul>
    );
  }

  let recentProvidersContent: ReactNode;
  if (state.recentProviders.length === 0) {
    recentProvidersContent = (
      <p className="dash-card-copy">No providers registered yet.</p>
    );
  } else {
    recentProvidersContent = (
      <ul className="role-mini-list">
        {state.recentProviders.map((p) => {
          let iataLabel = "";
          if (p.iataCode) {
            iataLabel = `(${p.iataCode})`;
          }
          return (
            <li key={p.id} className="role-mini-item">
              <div className="min-w-0 flex-1">
                <div className="role-mini-primary truncate">
                  {p.name} {iataLabel}
                </div>
                <div className="role-mini-meta">
                  {p.type} · {p.moderator?.fullName ?? "Unassigned"}
                </div>
              </div>
              <StatusBadge status={p.status} />
            </li>
          );
        })}
      </ul>
    );
  }

  let recentAuditsContent: ReactNode;
  if (state.recentAudits.length === 0) {
    recentAuditsContent = (
      <p className="dash-card-copy">No administrative actions logged.</p>
    );
  } else {
    recentAuditsContent = (
      <ul className="role-mini-list">
        {state.recentAudits.map((entry) => (
          <li key={entry.id} className="role-mini-item">
            <div className="min-w-0 flex-1">
              <div className="role-mini-primary">
                {formatAuditAction(entry.action)}
              </div>
              <div className="role-mini-meta truncate">
                {entry.targetType} · {entry.admin?.fullName ?? "Admin"}
              </div>
            </div>
            <span className="role-mini-meta shrink-0">
              {formatShortDate(entry.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div
      className="role-shell"
      role="region"
      aria-label={`Administrator dashboard for ${user.username}`}
    >
      <RolePageHeader
        kicker="Administration"
        title="Platform Operations"
        subtitle={`Signed in as ${user.fullName} (${user.emailAddress})`}
        meta={
          <>
            <span>{formatTodayLabel()}</span>
            {!loading && !state.errors.providers && (
              <>
                <span>·</span>
                <span>{state.providersTotal} registered providers</span>
              </>
            )}
          </>
        }
        actions={
          <>
            <ButtonLink href={ROUTES.adminAnalytics} variant="secondary" size="sm">
              View analytics
            </ButtonLink>
            <ButtonLink href={ROUTES.adminAccounts} variant="primary" size="sm">
              Manage accounts
            </ButtonLink>
          </>
        }
      />

      <div className="role-workspace">
        <div className="app-container role-stack">
          <KpiDeck
            ariaLabel="Platform overview metrics"
            items={[
              {
                label: "Total Accounts",
                value: accountsValue,
                delta: "Users, moderators & admins",
              },
              {
                label: "Open Reports",
                value: openReportsValue,
                delta: openReportsDelta,
                deltaTone: openReportsDeltaTone,
              },
              {
                label: "Platform Bookings",
                value: bookingsValue,
                delta: "Flights & hotel stays",
              },
              {
                label: "Audit Entries",
                value: auditValue,
                delta: "Recorded admin actions",
              },
            ]}
          />

          <div className="role-grid-2">
            <DashboardCard
              kicker="Open Reports"
              icon={<BellIcon size={15} />}
              headerLink={{
                href: ROUTES.adminModeration,
                label: "Moderation queue",
              }}
              loading={loading}
              error={state.errors.reports}
              onRetry={handleRetry}
              footer={
                <span className="role-mini-meta">
                  {state.openReportsTotal} open report
                  {openReportsPluralSuffix}
                </span>
              }
            >
              {openReportsContent}
            </DashboardCard>

            <DashboardCard
              kicker="Recent Accounts"
              icon={<BookOpenIcon size={15} />}
              headerLink={{
                href: ROUTES.adminAccounts,
                label: "All accounts",
              }}
              loading={loading}
              error={state.errors.accounts}
              onRetry={handleRetry}
              footer={
                <Link href={ROUTES.adminAccounts} className="dash-card-link-quiet">
                  Create moderator or reset passwords
                </Link>
              }
            >
              {recentAccountsContent}
            </DashboardCard>
          </div>

          <div className="role-grid-3">
            <DashboardCard
              kicker="Platform Bookings"
              icon={<WalletIcon size={15} />}
              headerLink={{
                href: ROUTES.adminBookings,
                label: "Inspect ledger",
              }}
              loading={loading}
              error={state.errors.bookings}
              onRetry={handleRetry}
            >
              {recentBookingsContent}
            </DashboardCard>

            <DashboardCard
              kicker="Providers"
              icon={<HotelIcon size={15} />}
              headerLink={{
                href: ROUTES.adminProviders,
                label: "Airlines & hotels",
              }}
              loading={loading}
              error={state.errors.providers}
              onRetry={handleRetry}
            >
              {recentProvidersContent}
            </DashboardCard>

            <DashboardCard
              kicker="Audit Log"
              icon={<BookOpenIcon size={15} />}
              headerLink={{
                href: ROUTES.adminAuditLogs,
                label: "Full trail",
              }}
              loading={loading}
              error={state.errors.audits}
              onRetry={handleRetry}
            >
              {recentAuditsContent}
            </DashboardCard>
          </div>
        </div>
      </div>
    </div>
  );
}
