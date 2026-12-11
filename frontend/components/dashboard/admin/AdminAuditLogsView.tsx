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
import { formatAuditAction, formatShortDate } from "@/lib/format";
import { DropdownSelect, ErrorPanel, RolePageHeader } from "../shared";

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

export function AdminAuditLogsView() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [dateError, setDateError] = useState<string | undefined>(undefined);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);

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
        }
      }
    },
    [page, actionFilter, targetTypeFilter, appliedFrom, appliedTo],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadLogs(controller.signal));
    return () => controller.abort();
  }, [loadLogs]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadLogs();
  };

  const handleApplyDates = (e: FormEvent) => {
    e.preventDefault();
    if (fromInput && toInput && fromInput > toInput) {
      setDateError("Start date must be on or before end date.");
      return;
    }
    setDateError(undefined);
    setPage(1);
    setAppliedFrom(fromInput);
    setAppliedTo(toInput);
  };

  const columns: DataTableColumn<AuditLogEntry>[] = [
    {
      key: "createdAt",
      header: "Date",
      tabular: true,
      isRowHeader: true,
      render: (e) => formatShortDate(e.createdAt),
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
          <span className="code-mono text-text-muted">
            {e.targetId.slice(-8)}
          </span>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason / Note",
      render: (e) => {
        if (e.reason) {
          return <span className="text-sm text-text-secondary">{e.reason}</span>;
        }
        return <span className="text-xs text-text-muted">—</span>;
      },
    },
  ];

  let logsContent: ReactNode;
  if (loading) {
    logsContent = <SkeletonBlock className="role-skeleton-md" />;
  } else if (error) {
    logsContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else {
    logsContent = (
      <>
        <DataTable
          columns={columns}
          rows={entries}
          getRowKey={(e) => e.id}
          ariaLabel="Administrator audit log table"
          emptyState={
            <EmptyState
              title="No audit entries found"
              description="Administrative actions matching your filters will appear here."
            />
          }
        />
        <Pagination
          page={page}
          totalItems={total}
          onPageChange={setPage}
          ariaLabel="Audit logs pagination"
        />
      </>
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
                {(actionFilter || targetTypeFilter || appliedFrom || appliedTo) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setActionFilter("");
                      setTargetTypeFilter("");
                      setFromInput("");
                      setToInput("");
                      setAppliedFrom("");
                      setAppliedTo("");
                      setDateError(undefined);
                      setPage(1);
                    }}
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
