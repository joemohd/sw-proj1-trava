"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Button,
  DataTable,
  EmptyState,
  Pagination,
  SegmentedControl,
  SkeletonBlock,
  useToast,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  deactivateProvider,
  getCountries,
  listAdminAccounts,
  listAdminProviders,
  listReferenceCities,
  reactivateProvider,
  type AdminAccount,
  type AdminProviderItem,
  type AdminProviderType,
  type CityOption,
  type CountryOption,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  ConfirmActionDialog,
  ErrorPanel,
  readUrlQueryParams,
  RolePageHeader,
  StatusBadge,
  syncUrlQueryParams,
} from "../shared";
import { CreateAirlineDialog } from "./CreateAirlineDialog";
import { CreateHotelDrawer } from "./CreateHotelDrawer";

interface ProviderStatusTarget {
  provider: AdminProviderItem;
  action: "deactivate" | "reactivate";
}

export function AdminProvidersView() {
  const { toast } = useToast();
  const [providerType, setProviderType] = useState<AdminProviderType>("airline");
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<AdminProviderItem[]>([]);
  const [total, setTotal] = useState(0);

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [cities, setCities] = useState<CityOption[]>([]);
  const [airlineModerators, setAirlineModerators] = useState<AdminAccount[]>([]);
  const [hotelModerators, setHotelModerators] = useState<AdminAccount[]>([]);

  const [airlineOpen, setAirlineOpen] = useState(false);
  const [hotelOpen, setHotelOpen] = useState(false);
  const [statusTarget, setStatusTarget] =
    useState<ProviderStatusTarget | null>(null);

  useEffect(() => {
    const params = readUrlQueryParams();
    let initialType: AdminProviderType = "airline";
    if (params.get("type") === "hotel") {
      initialType = "hotel";
    }
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    void Promise.resolve().then(() => {
      setProviderType(initialType);
      setPage(initialPage);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    syncUrlQueryParams({ type: providerType, page });
  }, [hydrated, providerType, page]);

  const loadProviders = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await listAdminProviders(
          { page, type: providerType },
          { signal },
        );
        if (signal?.aborted) {
          return;
        }
        setProviders(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let message = "Could not load providers right now.";
        if (err instanceof ApiError) {
          message = err.message;
        }
        setError(message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setUpdating(false);
        }
      }
    },
    [page, providerType],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const controller = new AbortController();
    void Promise.resolve().then(() => loadProviders(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadProviders]);

  const loadReferences = useCallback(async () => {
    const loadAllModerators = async (
      role: "airline moderator" | "hotel moderator",
    ): Promise<AdminAccount[]> => {
      const first = await listAdminAccounts({ page: 1, role, status: "active" });
      const items = [...first.items];
      const totalPages = Math.min(first.totalPages, 25);
      if (totalPages > 1) {
        const pageNumbers = Array.from({ length: totalPages - 1 }, (_, idx) => idx + 2);
        const settled = await Promise.allSettled(
          pageNumbers.map((pageNum) =>
            listAdminAccounts({ page: pageNum, role, status: "active" }),
          ),
        );
        for (const res of settled) {
          if (res.status === "fulfilled") {
            items.push(...res.value.items);
          }
        }
      }
      return items.filter((m) => !m.providerId);
    };

    const [countriesRes, citiesRes, airModsRes, htlModsRes] =
      await Promise.allSettled([
        getCountries(),
        listReferenceCities(),
        loadAllModerators("airline moderator"),
        loadAllModerators("hotel moderator"),
      ]);
    if (countriesRes.status === "fulfilled") {
      setCountries(countriesRes.value);
    }
    if (citiesRes.status === "fulfilled") {
      setCities(citiesRes.value);
    }
    if (airModsRes.status === "fulfilled") {
      setAirlineModerators(airModsRes.value);
    }
    if (htlModsRes.status === "fulfilled") {
      setHotelModerators(htlModsRes.value);
    }
  }, []);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setUpdating(true);
    void loadProviders();
  };

  const handleConfirmProviderStatus = async (reason: string) => {
    if (!statusTarget) {
      return;
    }
    const { provider, action } = statusTarget;
    if (action === "deactivate") {
      await deactivateProvider(provider.type, provider.id, reason || undefined);
      toast(`${provider.name} deactivated. Assigned moderator notified.`);
    } else {
      await reactivateProvider(provider.type, provider.id, reason || undefined);
      toast(`${provider.name} reactivated`);
    }
    setUpdating(true);
    void loadProviders();
  };

  let nameHeader = "Hotel";
  if (providerType === "airline") {
    nameHeader = "Airline";
  }

  const hotelColumns: DataTableColumn<AdminProviderItem>[] = [];
  if (providerType === "hotel") {
    hotelColumns.push({
      key: "stars",
      header: "Class / Rating",
      tabular: true,
      render: (p: AdminProviderItem) =>
        `${p.starClass ?? "—"}★ · ${(p.averageRating ?? 0).toFixed(1)}`,
    });
  }

  const columns: DataTableColumn<AdminProviderItem>[] = [
    {
      key: "name",
      header: nameHeader,
      isRowHeader: true,
      render: (p) => {
        let subtitle = p.address ?? "—";
        if (p.type === "airline") {
          subtitle = `Code: ${p.iataCode ?? "—"}`;
        }
        return (
          <div className="flex items-center gap-3">
            {p.logoUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={p.logoUrl}
                alt={p.name}
                width={32}
                height={32}
                loading="lazy"
                className="role-table-logo"
              />
            )}
            <div>
              <div className="font-medium text-text-primary">{p.name}</div>
              <div className="text-xs text-text-muted">{subtitle}</div>
            </div>
          </div>
        );
      },
    },
    ...hotelColumns,
    {
      key: "moderator",
      header: "Assigned Moderator",
      render: (p) => {
        if (p.moderator) {
          return (
            <div>
              <div className="text-sm text-text-primary">{p.moderator.fullName}</div>
              <div className="text-xs text-text-muted">{p.moderator.emailAddress}</div>
            </div>
          );
        }
        return <span className="text-xs text-text-muted">Unassigned</span>;
      },
    },
    {
      key: "status",
      header: "Status",
      render: (p) => <StatusBadge status={p.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "actions",
      render: (p) => {
        if (p.status === "active") {
          return (
            <Button
              variant="destructive"
              size="sm"
              aria-label={`Deactivate ${p.name}`}
              onClick={() =>
                setStatusTarget({ provider: p, action: "deactivate" })
              }
            >
              Deactivate
            </Button>
          );
        }
        return (
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Reactivate ${p.name}`}
            onClick={() =>
              setStatusTarget({ provider: p, action: "reactivate" })
            }
          >
            Reactivate
          </Button>
        );
      },
    },
  ];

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
          rows={providers}
          getRowKey={(p) => p.id}
          ariaLabel={`Registered ${providerType}s table`}
          stackOnMobile
          emptyState={
            <EmptyState
              title={`No ${providerType}s registered`}
              description={`Create a new ${providerType} profile to onboard a provider.`}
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
          ariaLabel="Providers pagination"
        />
      </div>
    );
  }

  let confirmTitle = `Reactivate ${statusTarget?.provider.name ?? "provider"}?`;
  let confirmDescription =
    "Reactivating restores this provider's listings in public search and allows new bookings again. The assigned moderator will be notified.";
  let confirmLabel = "Reactivate provider";
  if (statusTarget?.action === "deactivate") {
    confirmTitle = `Deactivate ${statusTarget.provider.name}?`;
    confirmDescription =
      "Deactivating hides this provider's listings from public search and blocks new bookings. Existing Confirmed bookings remain valid, the assigned moderator is notified, and this action is logged.";
    confirmLabel = "Deactivate provider";
  }

  return (
    <AuthenticatedShell allowedRoles={["admin"]} mainLabel="Provider management">
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Administration · Providers"
            title="Airlines & Hotels"
            subtitle="Register airlines and hotels, assign moderators, and deactivate or reactivate provider listings."
            actions={
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void loadReferences();
                    setAirlineOpen(true);
                  }}
                >
                  Create airline
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    void loadReferences();
                    setHotelOpen(true);
                  }}
                >
                  Create hotel
                </Button>
              </>
            }
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <SegmentedControl
                  name="provider-type"
                  label="Provider category"
                  value={providerType}
                  onChange={(val) => {
                    setUpdating(true);
                    setProviderType(val as AdminProviderType);
                    setPage(1);
                  }}
                  options={[
                    { value: "airline", label: "Airlines" },
                    { value: "hotel", label: "Hotels" },
                  ]}
                />
              </div>

              {workspaceContent}
            </div>
          </div>

          <CreateAirlineDialog
            open={airlineOpen}
            onOpenChange={setAirlineOpen}
            moderators={airlineModerators}
            onCreated={() => {
              setUpdating(true);
              setProviderType("airline");
              setPage(1);
              void loadProviders();
            }}
          />

          <CreateHotelDrawer
            open={hotelOpen}
            onOpenChange={setHotelOpen}
            countries={countries}
            cities={cities}
            moderators={hotelModerators}
            onCreated={() => {
              setUpdating(true);
              setProviderType("hotel");
              setPage(1);
              void loadProviders();
            }}
          />

          <ConfirmActionDialog
            open={Boolean(statusTarget)}
            onOpenChange={(open) => {
              if (!open) {
                setStatusTarget(null);
              }
            }}
            label="Provider Status"
            title={confirmTitle}
            description={confirmDescription}
            confirmLabel={confirmLabel}
            destructive={statusTarget?.action === "deactivate"}
            showReasonField
            onConfirm={handleConfirmProviderStatus}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
