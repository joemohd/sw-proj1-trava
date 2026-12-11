"use client";

import "@/styles/role-workspace.css";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  DatePicker,
  EmptyState,
  FieldError,
  Pagination,
  SkeletonBlock,
  Tag,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  listAdminAuditLogs,
  type AuditLogEntry,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatAuditAction } from "@/lib/format";
import {
  DropdownSelect,
  ErrorPanel,
  readUrlQueryParams,
  RolePageHeader,
  syncUrlQueryParams,
} from "../shared";

const ACTION_OPTIONS = [
  { value: "", label: "All actions" },
  { value: "create_moderator", label: "Create Moderator" },
  { value: "suspend_user", label: "Suspend Account" },
  { value: "reactivate_user", label: "Reactivate Account" },
  { value: "reset_password", label: "Reset Password" },
  { value: "deactivate_provider", label: "Deactivate Provider" },
  { value: "reactivate_provider", label: "Reactivate Provider" },
  { value: "dismiss_report", label: "Dismiss Report" },
  { value: "hide_content", label: "Hide Content" },
  { value: "delete_content", label: "Delete Content" },
];

const TARGET_TYPE_OPTIONS = [
  { value: "", label: "All target types" },
  { value: "user", label: "User" },
  { value: "airline", label: "Airline" },
  { value: "hotel", label: "Hotel" },
  { value: "post", label: "Blog Post" },
  { value: "comment", label: "Comment" },
  { value: "review", label: "Review" },
  { value: "itinerary", label: "Itinerary" },
  { value: "report", label: "Report" },
];

const AUDIT_DATE_UTC = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatAuditTimestampUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const dateLabel = AUDIT_DATE_UTC.format(date);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${dateLabel} · ${hours}:${minutes} UTC`;
}

export function AdminAuditLogsView() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    const initialAction = params.get("action") ?? "";
    const initialTargetType = params.get("targetType") ?? "";
    const initialFrom = params.get("from") ?? "";
    const initialTo = params.get("to") ?? "";
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setActionFilter(initialAction);
      setTargetTypeFilter(initialTargetType);
      setFromInput(initialFrom);
      setToInput(initialTo);
      setAppliedFrom(initialFrom);
      setAppliedTo(initialTo);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    syncUrlQueryParams({
      page,
      action: actionFilter,
      targetType: targetTypeFilter,
      from: appliedFrom,
      to: appliedTo,
    });
  }, [hydrated, page, actionFilter, targetTypeFilter, appliedFrom, appliedTo]);

  const loadLogs = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await listAdminAuditLogs(
          {
            page,
            action: actionFilter || undefined,
            targetType: targetTypeFilter || undefined,
            from: appliedFrom || undefined,
            to: appliedTo || undefined,
          },
          { signal },
        );
        if (signal?.aborted) {
          return;
        }
        setEntries(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let errorMessage = "Could not load audit log entries.";
        if (err instanceof ApiError) {
          errorMessage = err.message;
        }
        setError(errorMessage);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      }
    },
    [page, actionFilter, targetTypeFilter, appliedFrom, appliedTo],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadLogs(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadLogs]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadLogs();
  };

  const handleResetFilters = () => {
    setUpdating(true);
    setActionFilter("");
    setTargetTypeFilter("");
    setFromInput("");
    setToInput("");
    setAppliedFrom("");
    setAppliedTo("");
    setDateError(undefined);
    setPage(1);
  };

  const handleApplyDates = (e: FormEvent) => {
    e.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setDateError("Start date must be on or before end date.");
      return;
    }
    setDateError(undefined);
    if (fromInput !== appliedFrom || toInput !== appliedTo || page !== 1) {
      setUpdating(true);
    }
    setPage(1);
    setAppliedFrom(fromInput);
    setAppliedTo(toInput);
  };

  const hasActiveFilters = Boolean(
    actionFilter || targetTypeFilter || appliedFrom || appliedTo,
  );

  const columns: DataTableColumn<AuditLogEntry>[] = [
    {
      key: "createdAt",
      header: "Timestamp (UTC)",
      tabular: true,
      isRowHeader: true,
      render: (e) => formatAuditTimestampUtc(e.createdAt),
    },
    {
      key: "actor",
      header: "Administrator",
      render: (e) => {
        if (e.admin) {
          return (
            <div>
              <div className="text-sm text-text-primary">{e.admin.fullName}</div>
              <div className="text-xs text-text-muted">{e.admin.email}</div>
            </div>
          );
        }
        return <span className="code-mono">{e.adminId.slice(-8)}</span>;
      },
    },
    {
      key: "action",
      header: "Action",
      render: (e) => (
        <span className="font-medium text-text-primary">
          {formatAuditAction(e.action)}
        </span>
      ),
    },
    {
      key: "target",
      header: "Target",
      render: (e) => (
        <div className="flex items-center gap-2">
          <Tag>{e.targetType}</Tag>
          <span className="text-text-secondary">
            {e.targetLabel || `#${e.targetId.slice(-8)}`}
          </span>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason / Note",
      render: (e) => {
        const metadataKeys = Object.keys(e.metadata ?? {});
        let reasonNode: ReactNode = (
          <span className="text-xs text-text-muted">—</span>
        );
        if (e.reason) {
          reasonNode = (
            <span className="text-sm text-text-secondary">{e.reason}</span>
          );
        }
        if (metadataKeys.length === 0) {
          return reasonNode;
        }
        return (
          <div>
            {reasonNode}
            <details className="role-audit-details">
              <summary>Metadata ({metadataKeys.length})</summary>
              <pre className="role-audit-metadata">
                {JSON.stringify(e.metadata, null, 2)}
              </pre>
            </details>
          </div>
        );
      },
    },
  ];

  let emptyAction: ReactNode = null;
  if (hasActiveFilters) {
    emptyAction = (
      <Button variant="secondary" size="sm" onClick={handleResetFilters}>
        Reset filters
      </Button>
    );
  }

  let logsContent: ReactNode;
  if (loading) {
    logsContent = <SkeletonBlock className="role-skeleton-md" />;
  } else if (error) {
    logsContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else {
    logsContent = (
      <div
        className={cn("role-stack", updating && "role-table-updating")}
        aria-busy={updating}
      >
        {updating && (
          <div
            className="role-updating-indicator"
            role="status"
            aria-live="polite"
          >
            Updating…
          </div>
        )}
        <DataTable
          columns={columns}
          rows={entries}
          getRowKey={(e) => e.id}
          ariaLabel="Administrator audit log table"
          stackOnMobile
          emptyState={
            <EmptyState
              title="No audit entries found"
              description="Administrative actions matching your filters will appear here."
              action={emptyAction}
            />
          }
        />
        <Pagination
          page={page}
          totalItems={total}
          onPageChange={(nextPage) => {
            setUpdating(true);
            setPage(nextPage);
          }}
          ariaLabel="Audit logs pagination"
        />
      </div>
    );
  }

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Audit logs">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Audit Trail"
            title="Audit Logs"
            subtitle="Chronological, newest-first record of administrative account, provider, and moderation actions."
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <form className="role-filter-bar" onSubmit={handleApplyDates}>
                <DropdownSelect
                  label="Action type"
                  options={ACTION_OPTIONS}
                  value={actionFilter}
                  onChange={(val) => {
                    setUpdating(true);
                    setActionFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <DropdownSelect
                  label="Target type"
                  options={TARGET_TYPE_OPTIONS}
                  value={targetTypeFilter}
                  onChange={(val) => {
                    setUpdating(true);
                    setTargetTypeFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <DatePicker
                  label="From"
                  value={fromInput}
                  rangeStart={fromInput}
                  rangeEnd={toInput}
                  clearable
                  placeholder="Start date"
                  onChange={(val) => {
                    setFromInput(val);
                    if (dateError) {
                      setDateError(undefined);
                    }
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <DatePicker
                  label="To"
                  value={toInput}
                  min={fromInput || undefined}
                  rangeStart={fromInput}
                  rangeEnd={toInput}
                  clearable
                  placeholder="End date"
                  onChange={(val) => {
                    setToInput(val);
                    if (dateError) {
                      setDateError(undefined);
                    }
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <Button type="submit" variant="primary" size="sm">
                  Apply dates
                </Button>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Reset
                  </Button>
                )}
              </form>
              <FieldError message={dateError} />

              {logsContent}
            </div>
          </div>
        </div>
      )}
    </AuthenticatedShell>
  );
}
