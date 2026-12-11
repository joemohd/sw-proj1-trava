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
  listAdminProviders,
  reactivateAccount,
  suspendAccount,
  type AccountStatus,
  type AdminAccount,
  type UserRole,
} from "@/lib/api";
import { cn } from "@/lib/cn";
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
  { value: "inactive", label: "Deactivated" },
];

interface AccountStatusTarget {
  account: AdminAccount;
  action: "suspend" | "reactivate";
}

export function AdminAccountsView() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [providerNames, setProviderNames] = useState<Map<string, string>>(
    () => new Map(),
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [statusTarget, setStatusTarget] =
    useState<AccountStatusTarget | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);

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

  useEffect(() => {
    const controller = new AbortController();
    const loadProviderMap = async () => {
      try {
        const firstPage = await listAdminProviders(
          { page: 1 },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) {
          return;
        }
        const allItems = [...firstPage.items];
        const maxPages = Math.min(firstPage.totalPages, 50);
        if (maxPages > 1) {
          const pageNumbers = Array.from(
            { length: maxPages - 1 },
            (_, idx) => idx + 2,
          );
          const settled = await Promise.allSettled(
            pageNumbers.map((pageNum) =>
              listAdminProviders(
                { page: pageNum },
                { signal: controller.signal },
              ),
            ),
          );
          if (controller.signal.aborted) {
            return;
          }
          for (const res of settled) {
            if (res.status === "fulfilled") {
              allItems.push(...res.value.items);
            }
          }
        }
        const map = new Map<string, string>();
        for (const provider of allItems) {
          let label = provider.name;
          if (provider.iataCode) {
            label = `${provider.name} (${provider.iataCode})`;
          }
          map.set(provider.id, label);
        }
        setProviderNames(map);
      } catch {
        // Provider names fall back to truncated ID if lookup fails
      }
    };
    void loadProviderMap();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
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
        if (signal?.aborted) {
          return;
        }
        setAccounts(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError("Could not load accounts right now.");
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      }
    },
    [page, appliedSearch, roleFilter, statusFilter],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadAccounts(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadAccounts]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadAccounts();
  };

  const handleResetFilters = () => {
    setUpdating(true);
    setSearchInput("");
    setAppliedSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextSearch = searchInput.trim();
    if (nextSearch !== appliedSearch || page !== 1) {
      setUpdating(true);
    }
    setPage(1);
    setAppliedSearch(nextSearch);
  };

  const handleConfirmStatusChange = async (reason: string) => {
    if (!statusTarget) {
      return;
    }
    if (statusTarget.action === "suspend") {
      await suspendAccount(statusTarget.account.id, reason || undefined);
      toast(`Suspended ${statusTarget.account.fullName}`);
    } else {
      await reactivateAccount(statusTarget.account.id, reason || undefined);
      toast(`Reactivated ${statusTarget.account.fullName}`);
    }
    setUpdating(true);
    void loadAccounts();
  };

  const hasActiveFilters = Boolean(appliedSearch || roleFilter || statusFilter);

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
      render: (acc) => {
        if (acc.providerId) {
          const resolvedName = providerNames.get(acc.providerId);
          if (resolvedName) {
            return (
              <span className="text-sm text-text-primary">{resolvedName}</span>
            );
          }
          return <span className="code-mono">{acc.providerId.slice(-8)}</span>;
        }
        return <span className="text-xs text-text-muted">—</span>;
      },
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
                aria-label={`Suspend ${acc.fullName}`}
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
                aria-label={`Reactivate ${acc.fullName}`}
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
              disabled={isAdmin || acc.status === "inactive"}
              aria-label={`Reset password for ${acc.fullName}`}
              onClick={() => setResetTarget(acc)}
            >
              Reset password
            </Button>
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

  let workspaceContent: ReactNode;
  if (loading) {
    workspaceContent = <SkeletonBlock className="role-skeleton-md" />;
  } else if (error) {
    workspaceContent = <ErrorPanel message={error} onRetry={handleRetry} />;
  } else {
    workspaceContent = (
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
          rows={accounts}
          getRowKey={(acc) => acc.id}
          ariaLabel="Platform accounts table"
          stackOnMobile
          emptyState={
            <EmptyState
              title="No matching accounts"
              description="Try broadening your search or clearing the role and status filters."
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
          ariaLabel="Accounts pagination"
        />
      </div>
    );
  }

  let confirmDialogLabel = "Reactivate Account";
  let confirmDialogTitle = `Reactivate ${statusTarget?.account.fullName ?? "account"}?`;
  let confirmDialogDescription =
    "Reactivating restores sign-in access, clears any login lockout, and records the action in the audit log.";
  let confirmDialogConfirmLabel = "Reactivate account";
  if (statusTarget?.action === "suspend") {
    confirmDialogLabel = "Suspend Account";
    confirmDialogTitle = `Suspend ${statusTarget.account.fullName}?`;
    confirmDialogDescription =
      "Suspending this account immediately revokes active sessions and blocks sign-in. Existing Confirmed bookings remain valid, and the action is recorded in the audit log.";
    confirmDialogConfirmLabel = "Suspend account";
  }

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
                    setUpdating(true);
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
                    setUpdating(true);
                    setStatusFilter(val);
                    setPage(1);
                  }}
                  fieldClassName="role-filter-field-sm"
                />
                <Button type="submit" variant="primary" size="sm">
                  Search
                </Button>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Clear
                  </Button>
                )}
              </form>

              {workspaceContent}
            </div>
          </div>

          <CreateModeratorDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            onCreated={() => {
              setUpdating(true);
              setPage(1);
              void loadAccounts();
            }}
          />

          <ConfirmActionDialog
            open={Boolean(statusTarget)}
            onOpenChange={(open) => {
              if (!open) {
                setStatusTarget(null);
              }
            }}
            label={confirmDialogLabel}
            title={confirmDialogTitle}
            description={confirmDialogDescription}
            confirmLabel={confirmDialogConfirmLabel}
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
