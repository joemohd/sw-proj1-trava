"use client";

import "@/styles/role-workspace.css";
import { useCallback, useEffect, useState } from "react";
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

/**
 * Administrator Providers Management (FLT-01, HTL-01, ACC-15, GEN-08).
 */
export function AdminProvidersView() {
  const { toast } = useToast();
  const [providerType, setProviderType] = useState<AdminProviderType>("airline");
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<AdminProviderItem[]>([]);
  const [total, setTotal] = useState(0);

  // Reference data for Create dialogs
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [cities, setCities] = useState<CityOption[]>([]);
  const [airlineModerators, setAirlineModerators] = useState<AdminAccount[]>([]);
  const [hotelModerators, setHotelModerators] = useState<AdminAccount[]>([]);

  const [airlineOpen, setAirlineOpen] = useState(false);
  const [hotelOpen, setHotelOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<{
    provider: AdminProviderItem;
    action: "deactivate" | "reactivate";
  } | null>(null);

  useEffect(() => {
    const params = readUrlQueryParams();
    const initialType =
      params.get("type") === "hotel" ? "hotel" : "airline";
    const initialPage = Math.max(1, Number(params.get("page") ?? 1) || 1);
    void Promise.resolve().then(() => {
      setProviderType(initialType);
      setPage(initialPage);
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    syncUrlQueryParams({ type: providerType, page });
  }, [hydrated, providerType, page]);

  const loadProviders = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await listAdminProviders(
          { page, type: providerType },
          { signal },
        );
        if (signal?.aborted) return;
        setProviders(res.items);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load providers right now.",
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, providerType],
  );

  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadProviders(controller.signal));
    return () => controller.abort();
  }, [hydrated, loadProviders]);

  const loadReferences = useCallback(async () => {
    const [countriesRes, citiesRes, airModsRes, htlModsRes] =
      await Promise.allSettled([
        getCountries(),
        listReferenceCities(),
        listAdminAccounts({ page: 1, role: "airline moderator", status: "active" }),
        listAdminAccounts({ page: 1, role: "hotel moderator", status: "active" }),
      ]);
    if (countriesRes.status === "fulfilled") setCountries(countriesRes.value);
    if (citiesRes.status === "fulfilled") setCities(citiesRes.value);
    if (airModsRes.status === "fulfilled") {
      setAirlineModerators(airModsRes.value.items.filter((m) => !m.providerId));
    }
    if (htlModsRes.status === "fulfilled") {
      setHotelModerators(htlModsRes.value.items.filter((m) => !m.providerId));
    }
  }, []);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadProviders();
  };

  const handleConfirmProviderStatus = async (reason: string) => {
    if (!statusTarget) return;
    const { provider, action } = statusTarget;
    if (action === "deactivate") {
      await deactivateProvider(provider.type, provider.id, reason || undefined);
      toast(`${provider.name} deactivated. Assigned moderator notified.`);
    } else {
      await reactivateProvider(provider.type, provider.id, reason || undefined);
      toast(`${provider.name} reactivated.`);
    }
    void loadProviders();
  };

  const columns: DataTableColumn<AdminProviderItem>[] = [
    {
      key: "name",
      header: providerType === "airline" ? "Airline" : "Hotel",
      isRowHeader: true,
      render: (p) => (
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
            <div className="text-xs text-text-muted">
              {p.type === "airline"
                ? `Code: ${p.iataCode ?? "—"}`
                : p.address ?? "—"}
            </div>
          </div>
        </div>
      ),
    },
    ...(providerType === "hotel"
      ? [
          {
            key: "stars",
            header: "Class / Rating",
            tabular: true,
            render: (p: AdminProviderItem) =>
              `${p.starClass ?? "—"}★ · ${(p.averageRating ?? 0).toFixed(1)}`,
          },
        ]
      : []),
    {
      key: "moderator",
      header: "Assigned Moderator",
      render: (p) =>
        p.moderator ? (
          <div>
            <div className="text-sm text-text-primary">{p.moderator.fullName}</div>
            <div className="text-xs text-text-muted">{p.moderator.emailAddress}</div>
          </div>
        ) : (
          <span className="text-xs text-text-muted">Unassigned</span>
        ),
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
      render: (p) =>
        p.status === "active" ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() =>
              setStatusTarget({ provider: p, action: "deactivate" })
            }
          >
            Deactivate
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              setStatusTarget({ provider: p, action: "reactivate" })
            }
          >
            Reactivate
          </Button>
        ),
    },
  ];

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
                    setLoading(true);
                    setProviderType(val as AdminProviderType);
                    setPage(1);
                  }}
                  options={[
                    { value: "airline", label: "Airlines" },
                    { value: "hotel", label: "Hotels" },
                  ]}
                />
              </div>

              {loading ? (
                <SkeletonBlock className="role-skeleton-md" />
              ) : error ? (
                <ErrorPanel message={error} onRetry={handleRetry} />
              ) : (
                <>
                  <DataTable
                    columns={columns}
                    rows={providers}
                    getRowKey={(p) => p.id}
                    ariaLabel={`Registered ${providerType}s table`}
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
                      setLoading(true);
                      setPage(nextPage);
                    }}
                    ariaLabel="Providers pagination"
                  />
                </>
              )}
            </div>
          </div>

          <CreateAirlineDialog
            open={airlineOpen}
            onOpenChange={setAirlineOpen}
            moderators={airlineModerators}
            onCreated={() => {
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
              setProviderType("hotel");
              setPage(1);
              void loadProviders();
            }}
          />

          <ConfirmActionDialog
            open={Boolean(statusTarget)}
            onOpenChange={(open) => {
              if (!open) setStatusTarget(null);
            }}
            label="Provider Status"
            title={
              statusTarget?.action === "deactivate"
                ? `Deactivate ${statusTarget.provider.name}?`
                : `Reactivate ${statusTarget?.provider.name ?? "provider"}?`
            }
            description={
              statusTarget?.action === "deactivate"
                ? "Deactivating hides this provider's listings from public search and blocks new bookings. Existing Confirmed bookings remain valid, the assigned moderator is notified, and this action is logged."
                : "Reactivating restores this provider's listings in public search and allows new bookings again. The assigned moderator will be notified."
            }
            confirmLabel={
              statusTarget?.action === "deactivate"
                ? "Deactivate provider"
                : "Reactivate provider"
            }
            destructive={statusTarget?.action === "deactivate"}
            showReasonField
            onConfirm={handleConfirmProviderStatus}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
