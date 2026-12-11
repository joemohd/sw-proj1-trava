"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  EmptyState,
  Input,
  Pagination,
  SkeletonBlock,
  Tag,
  useToast,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  listAdminAccounts,
  reactivateAccount,
  suspendAccount,
  type AccountStatus,
  type AdminAccount,
  type UserRole,
} from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import {
  ConfirmActionDialog,
  DropdownSelect,
  ErrorPanel,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";
import { CreateModeratorDialog } from "./CreateModeratorDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";

const ROLE_OPTIONS = [
  { value: "", label: "All roles" },
  { value: "user", label: "Customer" },
  { value: "airline moderator", label: "Airline Moderator" },
  { value: "hotel moderator", label: "Hotel Moderator" },
  { value: "admin", label: "Administrator" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deactivated" },
];

/**
 * Administrator Accounts & Moderators Management (ACC-13, ACC-14, ACC-15, ACC-16, ACC-07a).
 */
export function AdminAccountsView() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [total, setTotal] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    account: AdminAccount;
    action: "suspend" | "reactivate";
  } | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);

  // Hydrate filters from URL once on client mount
  useEffect(() => {
    const params = readUrlQueryParams();
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    const initialSearch = params.get("search") ?? "";
    const initialRole = params.get("role") ?? "";
    const initialStatus = params.get("status") ?? "";
    void Promise.resolve().then(() => {
      setPage(initialPage);
      setSearchInput(initialSearch);
      setAppliedSearch(initialSearch);
      setRoleFilter(initialRole);
      setStatusFilter(initialStatus);
      setHydrated(true);
    });
  }, []);

  // Keep URL synced with active filters
  useEffect(() => {
    if (!hydrated) return;
    syncUrlQueryParams({
      page,
      search: appliedSearch,
      role: roleFilter,
      status: statusFilter,
    });
  }, [hydrated, page, appliedSearch, roleFilter, statusFilter]);

  const loadAccounts = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await listAdminAccounts(
          {
            page,
            search: appliedSearch || undefined,
            role: (roleFilter || undefined) as UserRole | undefined,
            status: (statusFilter || undefined) as AccountStatus | undefined,
          },
          { signal },
        );
        if (signal?.aborted) return;
        setAccounts(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load accounts right now.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, appliedSearch, roleFilter, statusFilter],
  );

  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAccounts(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadAccounts]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadAccounts();
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleConfirmStatusChange = async (reason: string) => {
    if (!statusTarget) return;
    if (statusTarget.action === "suspend") {
      await suspendAccount(statusTarget.account.id, reason || undefined);
      toast(`Suspended ${statusTarget.account.fullName}.`);
    } else {
      await reactivateAccount(statusTarget.account.id, reason || undefined);
      toast(`Reactivated ${statusTarget.account.fullName}.`);
    }
    void loadAccounts();
  };

  const columns: DataTableColumn<AdminAccount>[] = [
    {
      key: "name",
      header: "Account",
      isRowHeader: true,
      render: (acc) => (
        <div>
          <div className="font-medium text-text-primary">{acc.fullName}</div>
          <div className="text-xs text-text-muted">{acc.emailAddress}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (acc) => <Tag>{acc.role}</Tag>,
    },
    {
      key: "status",
      header: "Status",
      render: (acc) => <StatusBadge status={acc.status} />,
    },
    {
      key: "provider",
      header: "Assigned Provider",
      render: (acc) =>
        acc.providerId ? (
          <span className="code-mono">{acc.providerId.slice(-8)}</span>
        ) : (
          <span className="text-xs text-text-muted">—</span>
        ),
    },
    {
      key: "createdAt",
      header: "Registered",
      tabular: true,
      render: (acc) => formatShortDate(acc.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      align: "actions",
      render: (acc) => {
        const isAdmin = acc.role === "admin";
        return (
          <div className="role-actions-row">
            {acc.status === "active" && (
              <Button
                variant="destructive"
                size="sm"
                disabled={isAdmin}
                onClick={() =>
                  setStatusTarget({ account: acc, action: "suspend" })
                }
              >
                Suspend
              </Button>
            )}
            {acc.status === "suspended" && (
              <Button
                variant="secondary"
                size="sm"
                disabled={isAdmin}
                onClick={() =>
                  setStatusTarget({ account: acc, action: "reactivate" })
                }
              >
                Reactivate
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={isAdmin}
              onClick={() => setResetTarget(acc)}
            >
              Reset password
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Account management">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Accounts"
            title="Accounts & Moderators"
            subtitle="Search registered users, create airline or hotel moderators, suspend or reactivate accounts, and issue temporary password resets."
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                Create moderator
              </Button>
            }
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <form className="role-filter-bar" onSubmit={handleSearchSubmit}>
                <Input
                  label="Search name or email"
                  placeholder="e.g. Karim or karim@trava.com"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  fieldClassName="role-filter-field"
                />
                <DropdownSelect
                  label="Role"
                  options={ROLE_OPTIONS}
                  value={roleFilter}
                  onChange={(val) => {
                    setLoading(true);
                    setRoleFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <DropdownSelect
                  label="Status"
                  options={STATUS_OPTIONS}
                  value={statusFilter}
                  onChange={(val) => {
                    setLoading(true);
                    setStatusFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <Button type="submit" variant="primary" size="sm">
                  Search
                </Button>
                {(appliedSearch || roleFilter || statusFilter) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setLoading(true);
                      setSearchInput("");
                      setAppliedSearch("");
                      setRoleFilter("");
                      setStatusFilter("");
                      setPage(1);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </form>

              {loading ? (
                <SkeletonBlock className="role-skeleton-md" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : (
                <>
                  <DataTable
                    columns={columns}
                    rows={accounts}
                    getRowKey={(acc) => acc.id}
                    ariaLabel="Platform accounts table"
                    stackOnMobile
                    emptyState={
                      <EmptyState
                        title="No matching accounts"
                        description="Try broadening your search or clearing the role and status filters."
                      />
                    }
                  />
                  <Pagination
                    page={page}
                    totalItems={total}
                    onPageChange={(nextPage) => {
                      setLoading(true);
                      setPage(nextPage);
                    }}
                    ariaLabel="Accounts pagination"
                  />
                </>
              )}
            </div>
          </div>

          <CreateModeratorDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            onCreated={() => {
              setPage(1);
              void loadAccounts();
            }}
          />

          <ConfirmActionDialog
            open={Boolean(statusTarget)}
            onOpenChange={(open) => {
              if (!open) setStatusTarget(null);
            }}
            label={
              statusTarget?.action === "suspend"
                ? "Suspend Account"
                : "Reactivate Account"
            }
            title={
              statusTarget?.action === "suspend"
                ? `Suspend ${statusTarget.account.fullName}?`
                : `Reactivate ${statusTarget?.account.fullName ?? "account"}?`
            }
            description={
              statusTarget?.action === "suspend"
                ? "Suspending this account immediately revokes active sessions and blocks sign-in. Existing Confirmed bookings remain valid, and the action is recorded in the audit log."
                : "Reactivating restores sign-in access, clears any login lockout, and records the action in the audit log."
            }
            confirmLabel={
              statusTarget?.action === "suspend"
                ? "Suspend account"
                : "Reactivate account"
            }
            destructive={statusTarget?.action === "suspend"}
            showReasonField
            onConfirm={handleConfirmStatusChange}
          />

          <ResetPasswordDialog
            account={resetTarget}
            onClose={() => setResetTarget(null)}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
