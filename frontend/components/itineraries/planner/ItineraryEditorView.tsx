"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmActionDialog } from "@/components/dashboard/shared/ConfirmActionDialog";
import { AuthenticatedShell } from "@/components/layout/AuthenticatedShell";
import {
  Breadcrumbs,
  Button,
  ButtonLink,
  HotelIcon,
  PlaneIcon,
  useToast,
  type ToastOptions,
} from "@/components/ui";
import {
  addItineraryDay,
  getItineraryBudgetSummary,
  ITINERARY_MAX_DAYS,
  type ItineraryCityGroup,
  type ItineraryDetail,
} from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { BudgetPanel } from "../BudgetPanel";
import { CityGroupHeading } from "../ItineraryTimeline";
import {
  buildCountryNames,
  DEFAULT_CURRENCY,
  describeApiError,
  groupDaysByCity,
  transportCostsByDay,
} from "../itinerary-helpers";
import { FlightSearchDialog } from "../launchers/FlightSearchDialog";
import { HotelSearchDialog } from "../launchers/HotelSearchDialog";
import {
  OwnerItineraryHeading,
  OwnerItineraryMissing,
  OwnerItinerarySkeleton,
} from "../mine/ItineraryDossierView";
import { DeleteItineraryDialog } from "../mine/OwnerControls";
import { useMyItinerary } from "../mine/use-my-itinerary";
import { useItineraryBudget } from "../use-itinerary-budget";
import { useCountries } from "../use-reference-data";
import { EditableDay, type ConfirmRequest, type PlannerRun } from "./EditableDay";
import { DayForm } from "./PlannerForms";
import { TripDetailsPanel } from "./TripDetailsPanel";

interface AddDayPanelProps {
  itinerary: ItineraryDetail;
  run: PlannerRun;
}

function AddDayPanel({ itinerary, run }: AddDayPanelProps) {
  const [open, setOpen] = useState(itinerary.days.length === 0);
  const [formKey, setFormKey] = useState(0);
  const full = itinerary.days.length >= ITINERARY_MAX_DAYS;
  const lastCityId = itinerary.days.at(-1)?.city.id ?? "";
  const nextNumber = itinerary.days.length + 1;

  let content: ReactNode;
  if (full) {
    content = <p className="itn-notice">An itinerary can have at most {ITINERARY_MAX_DAYS} days.</p>;
  } else if (open) {
    content = (
      <DayForm
        key={formKey}
        title={`Day ${nextNumber}`}
        headingAs="h3"
        submitLabel={`Add day ${nextNumber}`}
        initial={{ cityId: lastCityId, notes: "" }}
        preferredCountries={itinerary.countries}
        onCancel={() => setOpen(false)}
        onSubmit={async (values) => {
          await run(
            () => addItineraryDay(itinerary.id, { cityId: values.cityId, notes: values.notes || undefined }),
            `Day ${nextNumber} added`,
          );
          setFormKey((value) => value + 1);
        }}
      />
    );
  } else {
    content = (
      <div className="itn-form-actions">
        <Button size="sm" onClick={() => setOpen(true)}>
          Add day {nextNumber}
        </Button>
        <span className="itn-entry-sub">New days are added at the end. Reorder them from each day.</span>
      </div>
    );
  }

  return (
    <section className="itn-panel" aria-labelledby="itn-add-day">
      <div className="itn-panel-head">
        <h2 id="itn-add-day" className="itn-panel-title">
          Add a day
        </h2>
        <span className="itn-meta">
          {itinerary.days.length} of {ITINERARY_MAX_DAYS} days used
        </span>
      </div>
      {content}
    </section>
  );
}

interface EditorContentProps {
  itineraryId: string;
}

function EditorContent({ itineraryId }: EditorContentProps) {
  const router = useRouter();
  const { toast } = useToast();
  const itinerary = useMyItinerary(itineraryId);
  const { apply } = itinerary;
  const countries = useCountries();
  let countryNames: ReturnType<typeof buildCountryNames> | undefined;
  if (countries.data) {
    countryNames = buildCountryNames(countries.data);
  }

  const load = useCallback(
    (currency: string | undefined, signal: AbortSignal) =>
      getItineraryBudgetSummary(itineraryId, currency, { signal }),
    [itineraryId],
  );
  const budgetState = useItineraryBudget({ load, revision: itinerary.revision });

  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [hotelGroup, setHotelGroup] = useState<ItineraryCityGroup | null>(null);
  const [flightsOpen, setFlightsOpen] = useState(false);
  const [reorderAnnouncement, setReorderAnnouncement] = useState("");
  const pendingFocusDayIdRef = useRef<string | null>(null);

  const handleDayReordered = useCallback((dayId: string, announcement: string) => {
    pendingFocusDayIdRef.current = dayId;
    setReorderAnnouncement(announcement);
  }, []);

  const daysSignature = itinerary.detail?.days.map((d) => `${d.id}:${d.dayNumber}`).join(",") ?? "";

  useEffect(() => {
    const focusDayId = pendingFocusDayIdRef.current;
    if (!focusDayId) {
      return;
    }
    pendingFocusDayIdRef.current = null;
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-day-id="${focusDayId}"]`);
      target?.focus();
    });
  }, [daysSignature]);

  const run: PlannerRun = useCallback(
    async (action: () => Promise<ItineraryDetail>, success: string, toastOptions?: ToastOptions) => {
      const updated = await action();
      apply(updated);
      toast(success, toastOptions);
      return updated;
    },
    [apply, toast],
  );

  if (itinerary.loading) {
    return <OwnerItinerarySkeleton />;
  }
  const detail = itinerary.detail;
  if (!detail) {
    return <OwnerItineraryMissing error={itinerary.error} onRetry={itinerary.reload} />;
  }

  const groups = groupDaysByCity(detail);
  const transport = transportCostsByDay(detail);
  const budget = budgetState.budget;
  const dayTotals = new Map(budget?.byDay.map((day) => [day.dayId, day.total]) ?? []);
  const groupTotals = new Map(budget?.byCityGroup.map((group) => [group.index, group.subtotal]) ?? []);
  const defaultCurrency = budgetState.currency ?? DEFAULT_CURRENCY;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "My itineraries", href: ROUTES.myItineraries },
          { label: detail.title, href: ROUTES.myItinerary(detail.id) },
          { label: "Planner" },
        ]}
        className="mb-6"
      />

      <header className="itn-head">
        <OwnerItineraryHeading itinerary={detail} countryNames={countryNames} />
        <div className="itn-head-actions">
          <ButtonLink href={ROUTES.myItinerary(detail.id)} variant="secondary" size="sm">
            View dossier
          </ButtonLink>
          {detail.visibility === "public" && (
            <ButtonLink href={ROUTES.itinerary(detail.id)} variant="secondary" size="sm">
              View public page
            </ButtonLink>
          )}
        </div>
      </header>

      <div className="itn-layout">
        <div className="itn-main">
          <TripDetailsPanel
            key={detail.id}
            itinerary={detail}
            run={run}
            onApply={apply}
            onRequestDelete={() => setDeleteOpen(true)}
          />

          {detail.days.length > 0 && (
            <div className="itn-launchers">
              <p className="itn-launchers-copy">
                Getting there: search flights to {detail.days[0].city.name}, the city of day 1.
              </p>
              <Button variant="secondary" size="sm" onClick={() => setFlightsOpen(true)}>
                <PlaneIcon size={15} />
                Find flights for this trip
              </Button>
            </div>
          )}

          <div className="itn-groups">
            {groups.map(({ group, days }) => (
              <section
                key={`${group.index}-${group.city.id}`}
                className="itn-group"
                aria-labelledby={`itn-group-${group.index}`}
              >
                <CityGroupHeading
                  group={group}
                  subtotal={groupTotals.get(group.index) ?? null}
                  currency={budget?.currency ?? null}
                  actions={
                    <Button variant="ghost" size="sm" onClick={() => setHotelGroup(group)}>
                      <HotelIcon size={15} />
                      Find hotels for this stay
                    </Button>
                  }
                />
                <ol className="itn-days">
                  {days.map((day) => (
                    <EditableDay
                      key={day.id}
                      itinerary={detail}
                      day={day}
                      dayTotal={dayTotals.get(day.id) ?? null}
                      currency={budget?.currency ?? null}
                      transportCosts={transport.get(day.id) ?? []}
                      defaultCurrency={defaultCurrency}
                      run={run}
                      requestConfirm={setConfirm}
                      onDayReordered={handleDayReordered}
                    />
                  ))}
                </ol>
              </section>
            ))}
          </div>

          <AddDayPanel itinerary={detail} run={run} />
        </div>

        <aside className="itn-aside" aria-label="Budget">
          <BudgetPanel state={budgetState} showBookings />
        </aside>
      </div>

      <div className="visually-hidden" role="status" aria-live="polite">
        {reorderAnnouncement}
      </div>

      <ConfirmActionDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirm(null);
          }
        }}
        label="Confirm"
        title={confirm?.title ?? ""}
        description={confirm?.description ?? ""}
        confirmLabel={confirm?.confirmLabel ?? "Confirm"}
        pendingLabel="Working…"
        destructive
        onConfirm={async () => {
          if (!confirm) {
            return;
          }
          try {
            await run(confirm.action, confirm.success);
          } catch (err) {
            throw new Error(describeApiError(err, "That did not work. Try again."));
          }
        }}
      />
      <DeleteItineraryDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        itinerary={detail}
        onDeleted={() => {
          toast("Itinerary deleted");
          router.push(ROUTES.myItineraries);
        }}
      />
      <HotelSearchDialog
        open={hotelGroup !== null}
        onOpenChange={(open) => {
          if (!open) {
            setHotelGroup(null);
          }
        }}
        itineraryId={detail.id}
        group={hotelGroup}
      />
      {flightsOpen && <FlightSearchDialog open={flightsOpen} onOpenChange={setFlightsOpen} itinerary={detail} />}
    </>
  );
}

export interface ItineraryEditorViewProps {
  itineraryId: string;
}

export function ItineraryEditorView({ itineraryId }: ItineraryEditorViewProps) {
  return (
    <AuthenticatedShell allowedRoles={["user"]} mainLabel="Itinerary planner">
      {() => (
        <div className="app-container itn-page">
          <EditorContent itineraryId={itineraryId} />
        </div>
      )}
    </AuthenticatedShell>
  );
}
