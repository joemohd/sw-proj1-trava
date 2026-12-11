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
  Breadcrumbs,
  Button,
  ButtonLink,
  DataTable,
  DownloadIcon,
  EmptyState,
  FieldError,
  KpiDeck,
  Pagination,
  SkeletonBlock,
  Tag,
  useToast,
  type DataTableColumn,
} from "@/components/ui";
import {
  ApiError,
  CABIN_TYPES,
  cancelFlight,
  getFlightPassengersExportUrl,
  getMyAirline,
  getMyFlightById,
  listAllAirports,
  listFlightBookings,
  updateFlightSchedule,
  type AirportItem,
  type FlightBookingsReport,
  type FlightManifestBooking,
  type ModeratorCabinSummary,
  type ModeratorFlightItem,
  type MyAirlineProfile,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatCents, formatShortDateUtc, parseLocalTime } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import {
  ConfirmActionDialog,
  DropdownSelect,
  ErrorPanel,
  LocalDateTimePicker,
  ProviderDeactivatedBanner,
  RolePageHeader,
  StatusBadge,
} from "../shared";
import { AddCabinDialog, EditCabinDialog } from "./FlightCabinDialogs";

export interface AirlineFlightDetailViewProps {
  flightId: string;
}

export function AirlineFlightDetailView({
  flightId,
}: AirlineFlightDetailViewProps) {
  const { toast } = useToast();
  const [airline, setAirline] = useState<MyAirlineProfile | null>(null);
  const [flight, setFlight] = useState<ModeratorFlightItem | null>(null);
  const [manifest, setManifest] = useState<FlightBookingsReport | null>(null);
  const [manifestPage, setManifestPage] = useState(1);
  const [airports, setAirports] = useState<AirportItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [manifestUpdating, setManifestUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [depAirportId, setDepAirportId] = useState("");
  const [arrAirportId, setArrAirportId] = useState("");
  const [depLocalTime, setDepLocalTime] = useState("");
  const [arrLocalTime, setArrLocalTime] = useState("");
  const [scheduleError, setScheduleError] = useState<string | undefined>(
    undefined,
  );
  const [scheduleSaving, setScheduleSaving] = useState(false);

  const [addCabinOpen, setAddCabinOpen] = useState(false);
  const [editCabin, setEditCabin] = useState<ModeratorCabinSummary | null>(
    null,
  );
  const [cancelOpen, setCancelOpen] = useState(false);

  const loadFlight = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [airlineRes, flightRes, manifestRes] = await Promise.all([
          getMyAirline({ signal }),
          getMyFlightById(flightId, { signal }),
          listFlightBookings(flightId, manifestPage, { signal }),
        ]);
        if (signal?.aborted) {
          return;
        }
        setAirline(airlineRes);
        setFlight(flightRes);
        setManifest(manifestRes);
        setDepAirportId(flightRes.departure.airportId);
        setArrAirportId(flightRes.arrival.airportId);
        setDepLocalTime(flightRes.departure.localTime.slice(0, 16));
        setArrLocalTime(flightRes.arrival.localTime.slice(0, 16));
        setError(null);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        let message = "Could not load flight details.";
        if (err instanceof ApiError) {
          message = err.message;
        }
        setError(message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setManifestUpdating(false);
        }
      }
    },
    [flightId, manifestPage],
  );

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadFlight(controller.signal));
    return () => controller.abort();
  }, [loadFlight]);

  useEffect(() => {
    const controller = new AbortController();
    listAllAirports({ signal: controller.signal })
      .then((all) => {
        if (!controller.signal.aborted) {
          setAirports(all);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    void loadFlight();
  };

  const isScheduled = flight?.status === "scheduled";
  let hasBookedOrHeldSeats = false;
  let unusedCabinTypes: (typeof CABIN_TYPES)[number][] = [];
  if (flight) {
    hasBookedOrHeldSeats = flight.cabins.some(
      (c) => c.availableSeats < c.seatCount,
    );
    unusedCabinTypes = CABIN_TYPES.filter(
      (t) => !flight.cabins.some((c) => c.name === t),
    );
  }

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!flight || !isScheduled) {
      return;
    }
    if (depAirportId === arrAirportId) {
      setScheduleError("Departure and arrival airports must be different.");
      return;
    }

    const payload: Record<string, string> = {};
    if (depAirportId !== flight.departure.airportId) {
      payload.departureAirportId = depAirportId;
      payload.departureLocalTime = depLocalTime.slice(0, 16);
    } else if (
      depLocalTime.slice(0, 16) !== flight.departure.localTime.slice(0, 16)
    ) {
      payload.departureLocalTime = depLocalTime.slice(0, 16);
    }

    if (arrAirportId !== flight.arrival.airportId) {
      payload.arrivalAirportId = arrAirportId;
      payload.arrivalLocalTime = arrLocalTime.slice(0, 16);
    } else if (
      arrLocalTime.slice(0, 16) !== flight.arrival.localTime.slice(0, 16)
    ) {
      payload.arrivalLocalTime = arrLocalTime.slice(0, 16);
    }

    if (Object.keys(payload).length === 0) {
      setScheduleError("Make at least one change before saving.");
      return;
    }

    setScheduleError(undefined);
    setScheduleSaving(true);
    try {
      await updateFlightSchedule(flight.id, payload);
      toast(
        "Flight schedule updated. Confirmed passengers have been notified.",
      );
      void loadFlight();
    } catch (err) {
      let message = "Could not update flight schedule.";
      if (err instanceof ApiError) {
        message = err.message;
      }
      setScheduleError(message);
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleConfirmCancelFlight = async () => {
    if (!flight) {
      return;
    }
    await cancelFlight(flight.id);
    toast(
      "Flight cancelled. Confirmed bookings refunded 100% via Stripe and passengers notified.",
    );
    void loadFlight();
  };

  const manifestColumns: DataTableColumn<FlightManifestBooking>[] = [
    {
      key: "reference",
      header: "Reference",
      isRowHeader: true,
      render: (b) => <span className="code-mono">{b.reference}</span>,
    },
    {
      key: "cabin",
      header: "Cabin",
      render: (b) => <Tag>{b.cabinName}</Tag>,
    },
    {
      key: "passengers",
      header: "Passengers & Seats",
      render: (b) => (
        <ul className="m-0 list-none p-0 text-sm">
          {b.passengers.map((p, idx) => {
            let seatText = "";
            if (p.seat) {
              seatText = ` · Seat ${p.seat}`;
            }
            return (
              <li key={`${b.id}-${idx}`}>
                {p.fullName}{" "}
                <span className="text-xs text-text-muted">
                  ({p.type}
                  {seatText})
                </span>
              </li>
            );
          })}
        </ul>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <StatusBadge status={b.status} />,
    },
  ];

  let depParsed: ReturnType<typeof parseLocalTime> | null = null;
  let arrParsed: ReturnType<typeof parseLocalTime> | null = null;
  if (flight) {
    depParsed = parseLocalTime(flight.departure.localTime);
    arrParsed = parseLocalTime(flight.arrival.localTime);
  }

  let pageTitle = "Flight Details";
  let pageSubtitle: string | undefined;
  let headerStatusBadge: ReactNode = null;
  let headerActions: ReactNode = null;
  let breadcrumbLabel = "Flight";
  if (flight) {
    const flightCode = `${airline?.iataCode ?? ""}${flight.number}`;
    pageTitle = `${flightCode} · ${flight.departure.iataCode} → ${flight.arrival.iataCode}`;
    breadcrumbLabel = flightCode;
    headerStatusBadge = <StatusBadge status={flight.status} />;
    headerActions = (
      <>
        {isScheduled && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setCancelOpen(true)}
          >
            Cancel flight
          </Button>
        )}
      </>
    );
    if (depParsed && arrParsed) {
      pageSubtitle = `${formatShortDateUtc(flight.departure.localTime)} ${depParsed.time} (${flight.departure.timeZone}) → ${arrParsed.time} (${flight.arrival.timeZone})`;
    }
  }

  let cancellationImpact = "";
  if (manifest?.affectedBookingCount !== undefined) {
    const count = manifest.affectedBookingCount;
    let bookingLabel = "bookings";
    if (count === 1) {
      bookingLabel = "booking";
    }
    cancellationImpact = `Currently affected: ${count} ${bookingLabel} (confirmed or awaiting payment). `;
  }

  let scheduleDesc = "Schedule edits are disabled for Cancelled or Departed flights.";
  if (isScheduled) {
    scheduleDesc =
      "Updating departure or arrival times sends in-app and email notifications to all Confirmed passengers.";
  }

  let depAirportHint: string | undefined;
  if (hasBookedOrHeldSeats) {
    depAirportHint = "Locked once a seat is held or booked.";
  }

  const airportOptions = airports.map((a) => ({
    value: a.id,
    label: `${a.iataCode} — ${a.city?.name ?? a.name}`,
  }));
  let depAirportOptions = airportOptions;
  let arrAirportOptions = airportOptions;
  if (airportOptions.length === 0 && flight) {
    depAirportOptions = [
      {
        value: flight.departure.airportId,
        label: `${flight.departure.iataCode} — ${flight.departure.airportName}`,
      },
    ];
    arrAirportOptions = [
      {
        value: flight.arrival.airportId,
        label: `${flight.arrival.iataCode} — ${flight.arrival.airportName}`,
      },
    ];
  }

  const selectedDepAirport = airports.find((a) => a.id === depAirportId);
  const selectedArrAirport = airports.find((a) => a.id === arrAirportId);

  let depTimeZoneHint = "Airport local";
  if (selectedDepAirport?.timeZone) {
    depTimeZoneHint = selectedDepAirport.timeZone;
  } else if (flight?.departure.timeZone) {
    depTimeZoneHint = flight.departure.timeZone;
  }

  let arrTimeZoneHint = "Airport local";
  if (selectedArrAirport?.timeZone) {
    arrTimeZoneHint = selectedArrAirport.timeZone;
  } else if (flight?.arrival.timeZone) {
    arrTimeZoneHint = flight.arrival.timeZone;
  }

  let deactivatedBanner: ReactNode = null;
  if (airline?.status === "deactivated") {
    deactivatedBanner = (
      <ProviderDeactivatedBanner
        provider="airline"
        providerName={airline.name}
      />
    );
  }

  let scheduleSaveStatus: "pending" | "idle" = "idle";
  if (scheduleSaving) {
    scheduleSaveStatus = "pending";
  }

  let workspaceContent: ReactNode;
  if (loading) {
    workspaceContent = <SkeletonBlock className="role-skeleton-lg" />;
  } else if (error || !flight) {
    workspaceContent = (
      <ErrorPanel
        message={error ?? "Flight not found."}
        onRetry={handleRetry}
      />
    );
  } else {
    workspaceContent = (
      <>
        <KpiDeck
          ariaLabel="Flight seat inventory"
          items={flight.cabins.map((c) => ({
            label: c.name,
            value: `${c.availableSeats} / ${c.seatCount}`,
            delta: `${formatCents(c.seatPrice)} · ${c.freeBagCount ?? 1} bag (${c.freeBagWeight} kg)`,
          }))}
        />

        <div className="role-split-asymmetric">
          <section className="role-panel">
            <div className="role-panel-head">
              <div>
                <h2 className="role-panel-title">Schedule Editor</h2>
                <p className="role-panel-desc">{scheduleDesc}</p>
              </div>
            </div>
            <form
              className="role-form-stack"
              onSubmit={(e) => void handleSaveSchedule(e)}
            >
              <div className="role-form-grid-2">
                <DropdownSelect
                  label="Departure airport"
                  value={depAirportId}
                  disabled={!isScheduled || hasBookedOrHeldSeats}
                  hint={depAirportHint}
                  options={depAirportOptions}
                  onChange={(val) => {
                    setDepAirportId(val);
                    if (scheduleError) {
                      setScheduleError(undefined);
                    }
                  }}
                />
                <DropdownSelect
                  label="Arrival airport"
                  value={arrAirportId}
                  disabled={!isScheduled || hasBookedOrHeldSeats}
                  hint={depAirportHint}
                  options={arrAirportOptions}
                  onChange={(val) => {
                    setArrAirportId(val);
                    if (scheduleError) {
                      setScheduleError(undefined);
                    }
                  }}
                />
              </div>
              <div className="role-form-grid-2">
                <LocalDateTimePicker
                  label="Departure local time"
                  hint={`Time zone: ${depTimeZoneHint}`}
                  value={depLocalTime}
                  disabled={!isScheduled}
                  onChange={(val) => {
                    setDepLocalTime(val);
                    if (scheduleError) {
                      setScheduleError(undefined);
                    }
                  }}
                />
                <LocalDateTimePicker
                  label="Arrival local time"
                  hint={`Time zone: ${arrTimeZoneHint}`}
                  value={arrLocalTime}
                  disabled={!isScheduled}
                  onChange={(val) => {
                    setArrLocalTime(val);
                    if (scheduleError) {
                      setScheduleError(undefined);
                    }
                  }}
                />
              </div>
              <FieldError message={scheduleError} />
              {isScheduled && (
                <div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    status={scheduleSaveStatus}
                    pendingLabel="Saving…"
                  >
                    Save schedule changes
                  </Button>
                </div>
              )}
            </form>
          </section>

          <section className="role-panel">
            <div className="role-panel-head">
              <div>
                <h2 className="role-panel-title">Cabins</h2>
                <p className="role-panel-desc">
                  Add an unused cabin class or adjust seat price and row range.
                </p>
              </div>
              {isScheduled && unusedCabinTypes.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAddCabinOpen(true)}
                >
                  Add cabin
                </Button>
              )}
            </div>
            <ul className="role-mini-list">
              {flight.cabins.map((cabin) => (
                <li key={cabin.name} className="role-mini-item">
                  <div>
                    <div className="role-mini-primary">
                      {cabin.name} · {formatCents(cabin.seatPrice)}
                    </div>
                    <div className="role-mini-meta">
                      Rows {cabin.firstRow ?? "—"}–
                      {cabin.lastRow ?? "—"} · Layout {cabin.layout ?? "—"} ·{" "}
                      {cabin.availableSeats}/{cabin.seatCount} open
                    </div>
                  </div>
                  {isScheduled && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Edit ${cabin.name} cabin`}
                      onClick={() => setEditCabin(cabin)}
                    >
                      Edit
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="role-panel">
          <div className="role-panel-head">
            <div>
              <h2 className="role-panel-title">
                Passenger Manifest & Bookings
              </h2>
              <p className="role-panel-desc">
                Confirmed and Cancelled bookings on this flight (passport
                numbers omitted).
              </p>
            </div>
            {manifest && manifest.total > 0 && (
              <ButtonLink
                href={getFlightPassengersExportUrl(flight.id)}
                variant="secondary"
                size="sm"
                native
              >
                <DownloadIcon size={14} />
                Export CSV
              </ButtonLink>
            )}
            {!manifest?.total && (
              <Button variant="secondary" size="sm" disabled>
                <DownloadIcon size={14} />
                Export CSV
              </Button>
            )}
          </div>
          <div
            className={cn(
              "role-stack",
              manifestUpdating && "role-table-updating",
            )}
            aria-busy={manifestUpdating}
          >
            {manifestUpdating && (
              <div
                className="role-updating-indicator"
                role="status"
                aria-live="polite"
              >
                Updating…
              </div>
            )}
            <DataTable
              columns={manifestColumns}
              rows={manifest?.items ?? []}
              getRowKey={(b) => b.id}
              ariaLabel="Flight passenger manifest table"
              stackOnMobile
              emptyState={
                <EmptyState
                  title="No bookings on this flight yet"
                  description="Confirmed and cancelled bookings will appear here once travelers reserve seats."
                />
              }
            />
            {manifest && manifest.total > 0 && (
              <div className="mt-4">
                <Pagination
                  page={manifestPage}
                  totalItems={manifest.total}
                  onPageChange={(nextPage) => {
                    setManifestUpdating(true);
                    setManifestPage(nextPage);
                  }}
                  ariaLabel="Manifest pagination"
                />
              </div>
            )}
          </div>
        </section>
      </>
    );
  }

  return (
    <AuthenticatedShell
      allowedRoles={["airline moderator"]}
      mainLabel="Flight details and manifest"
    >
      {() => (
        <div className="role-shell">
          <RolePageHeader
            kicker="Airline Operations · Flight Management"
            title={pageTitle}
            subtitle={pageSubtitle}
            statusBadge={headerStatusBadge}
            actions={headerActions}
            banner={deactivatedBanner}
          />

          <div className="role-workspace">
            <div className="app-container role-stack">
              <Breadcrumbs
                items={[
                  { label: "Dashboard", href: ROUTES.dashboard },
                  { label: "Flights", href: ROUTES.airlineFlights },
                  { label: breadcrumbLabel },
                ]}
              />

              {workspaceContent}
            </div>
          </div>

          {flight && (
            <>
              <AddCabinDialog
                open={addCabinOpen}
                onOpenChange={setAddCabinOpen}
                flightId={flight.id}
                unusedCabinTypes={unusedCabinTypes}
                maxBagWeight={flight.maxBagWeight}
                onSaved={() => void loadFlight()}
              />
              <EditCabinDialog
                cabin={editCabin}
                flightId={flight.id}
                onClose={() => setEditCabin(null)}
                onSaved={() => void loadFlight()}
              />
            </>
          )}

          <ConfirmActionDialog
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            label="Cancel Flight"
            title={`Cancel flight ${airline?.iataCode ?? ""}${flight?.number ?? ""}?`}
            description={`${cancellationImpact}Cancelling this flight hides it from search, releases pending seat holds, and cancels confirmed bookings with a 100% Stripe refund. Affected passengers will be notified. This cannot be undone.`}
            confirmLabel="Cancel flight & refund passengers"
            pendingLabel="Cancelling…"
            destructive
            onConfirm={handleConfirmCancelFlight}
          />
        </div>
      )}
    </AuthenticatedShell>
  );
}
