"use client";

import { useState, type ReactNode } from "react";
import { LinkButton, useToast, type ToastOptions } from "@/components/ui";
import {
  addActivity,
  addBudgetEntry,
  addTransportCost,
  deleteActivity,
  deleteActivityImage,
  deleteBudgetEntry,
  deleteItineraryDay,
  deleteTransportCost,
  reorderItineraryDay,
  unlinkItineraryBooking,
  updateActivity,
  updateBudgetEntry,
  updateItineraryDay,
  updateTransportCost,
  type ItineraryDay,
  type ItineraryDetail,
  type ItineraryTransportCost,
} from "@/lib/api";
import { plural } from "@/lib/format";
import {
  ActivityList,
  BudgetEntryList,
  DayHeading,
  LinkedBookingList,
  TimelineBlock,
  TransportCostList,
} from "../ItineraryTimeline";
import { BUDGET_CATEGORY_LABELS, describeApiError } from "../itinerary-helpers";
import { ActivityImages } from "./ActivityImages";
import { LinkBookingDialog } from "./LinkBookingDialog";
import { ActivityForm, BudgetEntryForm, DayForm, TransportCostForm } from "./PlannerForms";

export type PlannerRun = (
  action: () => Promise<ItineraryDetail>,
  success: string,
  toastOptions?: ToastOptions,
) => Promise<ItineraryDetail>;

export interface ConfirmRequest {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  action: () => Promise<ItineraryDetail>;
  success: string;
}

interface EditingDay {
  kind: "day";
}

interface EditingAddActivity {
  kind: "add-activity";
}

interface EditingActivity {
  kind: "activity";
  id: string;
}

interface EditingAddBudget {
  kind: "add-budget";
}

interface EditingBudget {
  kind: "budget";
  id: string;
}

interface EditingAddTransport {
  kind: "add-transport";
}

interface EditingTransport {
  kind: "transport";
  id: string;
}

type Editing =
  | EditingDay
  | EditingAddActivity
  | EditingActivity
  | EditingAddBudget
  | EditingBudget
  | EditingAddTransport
  | EditingTransport
  | null;

export interface EditableDayProps {
  itinerary: ItineraryDetail;
  day: ItineraryDay;
  dayTotal: number | null;
  currency: string | null;
  transportCosts: ItineraryTransportCost[];
  defaultCurrency: string;
  run: PlannerRun;
  requestConfirm: (request: ConfirmRequest) => void;
  onDayReordered?: (dayId: string, announcement: string) => void;
}

export function EditableDay({
  itinerary,
  day,
  dayTotal,
  currency,
  transportCosts,
  defaultCurrency,
  run,
  requestConfirm,
  onDayReordered,
}: EditableDayProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [moving, setMoving] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const itineraryId = itinerary.id;
  const dayCount = itinerary.days.length;
  const label = `day ${day.dayNumber}`;

  const moveTo = async (position: number) => {
    if (moving || position === day.dayNumber || position < 1 || position > dayCount) {
      return;
    }
    const from = day.dayNumber;
    setMoving(true);
    try {
      const message = `Day ${from} moved to position ${position}`;
      onDayReordered?.(day.id, message);
      await run(() => reorderItineraryDay(itineraryId, day.id, position), message, {
        undoLabel: "Undo",
        onUndo: () => {
          onDayReordered?.(day.id, `Move undone. Day returned to position ${from}`);
          run(() => reorderItineraryDay(itineraryId, day.id, from), "Move undone").catch((err: unknown) =>
            toast(describeApiError(err, "The move could not be undone.")),
          );
        },
      });
    } catch (err) {
      toast(describeApiError(err, "The day could not be moved. Try again."));
    } finally {
      setMoving(false);
    }
  };

  const confirmDeleteDay = () => {
    const parts = [
      day.activities.length > 0 && plural(day.activities.length, "activity", "activities"),
      day.budgets.length > 0 && plural(day.budgets.length, "budget entry", "budget entries"),
      transportCosts.length > 0 && plural(transportCosts.length, "transport cost", "transport costs"),
    ].filter(Boolean);
    let detailsSuffix = "";
    if (parts.length > 0) {
      detailsSuffix = ` and its ${parts.join(", ")}`;
    }
    requestConfirm({
      title: `Delete day ${day.dayNumber}?`,
      description: (
        <>
          Day {day.dayNumber} in {day.city.name}
          {detailsSuffix} will be deleted. Later days move
          up one place and their dates shift.
          {day.bookings.length > 0 && " Linked bookings are unlinked, not cancelled."}
        </>
      ),
      confirmLabel: "Delete day",
      action: () => deleteItineraryDay(itineraryId, day.id),
      success: `Day ${day.dayNumber} deleted`,
    });
  };

  const tools = (
    <div className="itn-day-tools" role="group" aria-label={`Tools for ${label}`}>
      <LinkButton
        tone="quiet"
        onClick={() => void moveTo(day.dayNumber - 1)}
        disabled={moving || day.dayNumber === 1}
        aria-label={`Move ${label} up`}
      >
        Move up
      </LinkButton>
      <LinkButton
        tone="quiet"
        onClick={() => void moveTo(day.dayNumber + 1)}
        disabled={moving || day.dayNumber === dayCount}
        aria-label={`Move ${label} down`}
      >
        Move down
      </LinkButton>
      {dayCount > 2 && (
        <select
          className="input select itn-position-select"
          aria-label={`Move ${label} to position`}
          value=""
          disabled={moving}
          onChange={(event) => void moveTo(Number(event.target.value))}
        >
          <option value="" disabled>
            Move to…
          </option>
          {itinerary.days.map((other) => {
            if (other.dayNumber === day.dayNumber) {
              return null;
            }
            return (
              <option key={other.id} value={other.dayNumber}>
                Position {other.dayNumber}
              </option>
            );
          })}
        </select>
      )}
      <LinkButton tone="quiet" onClick={() => setEditing({ kind: "day" })} aria-label={`Edit ${label}`}>
        Edit day
      </LinkButton>
      <LinkButton tone="quiet" onClick={confirmDeleteDay} aria-label={`Delete ${label}`}>
        Delete day
      </LinkButton>
    </div>
  );

  const itemTools = (name: string, onEdit: () => void, onDelete: () => void) => (
    <span className="itn-entry-tools">
      <LinkButton tone="quiet" onClick={onEdit} aria-label={`Edit ${name}`}>
        Edit
      </LinkButton>
      <LinkButton tone="quiet" onClick={onDelete} aria-label={`Delete ${name}`}>
        Delete
      </LinkButton>
    </span>
  );

  const close = () => setEditing(null);
  let editingActivity: (typeof day.activities)[number] | undefined;
  if (editing?.kind === "activity") {
    editingActivity = day.activities.find((item) => item.id === editing.id);
  }
  let editingBudget: (typeof day.budgets)[number] | undefined;
  if (editing?.kind === "budget") {
    editingBudget = day.budgets.find((item) => item.id === editing.id);
  }
  let editingTransport: ItineraryTransportCost | undefined;
  if (editing?.kind === "transport") {
    editingTransport = transportCosts.find((item) => item.id === editing.id);
  }

  let dayNotesOrForm: ReactNode = null;
  if (editing?.kind === "day") {
    dayNotesOrForm = (
      <DayForm
        title={`Edit day ${day.dayNumber}`}
        headingAs="h4"
        submitLabel="Save day"
        initial={{ cityId: day.city.id, notes: day.notes }}
        preferredCountries={itinerary.countries}
        onCancel={close}
        onSubmit={async (values) => {
          let nextCityId: string | undefined;
          if (values.cityId !== day.city.id) {
            nextCityId = values.cityId;
          }
          await run(
            () =>
              updateItineraryDay(itineraryId, day.id, {
                cityId: nextCityId,
                notes: values.notes,
              }),
            `Day ${day.dayNumber} saved`,
          );
          close();
        }}
      />
    );
  } else if (day.notes) {
    dayNotesOrForm = <p className="itn-day-notes">{day.notes}</p>;
  }

  let activitiesContent: ReactNode = null;
  if (day.activities.length > 0) {
    activitiesContent = (
      <ActivityList
        activities={day.activities}
        renderImages={(activity) => (
          <ActivityImages
            activity={activity}
            run={run}
            onRequestRemove={(target, image, index) =>
              requestConfirm({
                title: "Remove this photo?",
                description: `Photo ${index + 1} of “${target.name}” will be removed from the activity.`,
                confirmLabel: "Remove photo",
                action: () => deleteActivityImage(target.id, image.id),
                success: "Photo removed",
              })
            }
          />
        )}
        renderTools={(activity) =>
          itemTools(
            `activity ${activity.name}`,
            () => setEditing({ kind: "activity", id: activity.id }),
            () =>
              requestConfirm({
                title: "Delete this activity?",
                description: `“${activity.name}” and its photos will be removed from day ${day.dayNumber}.`,
                confirmLabel: "Delete activity",
                action: () => deleteActivity(activity.id),
                success: "Activity deleted",
              }),
          )
        }
      />
    );
  }

  let budgetsContent: ReactNode = null;
  if (day.budgets.length > 0) {
    budgetsContent = (
      <BudgetEntryList
        entries={day.budgets}
        renderTools={(entry) => {
          let noteLabel = "";
          if (entry.note) {
            noteLabel = ` “${entry.note}”`;
          }
          return itemTools(
            `${BUDGET_CATEGORY_LABELS[entry.category]} budget entry`,
            () => setEditing({ kind: "budget", id: entry.id }),
            () =>
              requestConfirm({
                title: "Delete this budget entry?",
                description: `The ${BUDGET_CATEGORY_LABELS[entry.category].toLowerCase()} entry${noteLabel} will be removed from day ${day.dayNumber}.`,
                confirmLabel: "Delete entry",
                action: () => deleteBudgetEntry(entry.id),
                success: "Budget entry deleted",
              }),
          );
        }}
      />
    );
  }

  let transportContent: ReactNode = null;
  if (transportCosts.length > 0) {
    transportContent = (
      <TransportCostList
        costs={transportCosts}
        renderTools={(cost) =>
          itemTools(
            `${cost.mode} transport cost`,
            () => setEditing({ kind: "transport", id: cost.id }),
            () =>
              requestConfirm({
                title: "Delete this transport cost?",
                description: `${cost.mode} from ${cost.fromCity.name} to ${cost.toCity.name} will be removed.`,
                confirmLabel: "Delete transport",
                action: () => deleteTransportCost(cost.id),
                success: "Transport cost deleted",
              }),
          )
        }
      />
    );
  }

  let bookingsContent: ReactNode = null;
  if (day.bookings.length > 0) {
    bookingsContent = (
      <LinkedBookingList
        bookings={day.bookings}
        renderTools={(booking) => (
          <span className="itn-entry-tools">
            <LinkButton
              tone="quiet"
              aria-label={`Unlink ${booking.name}`}
              onClick={() =>
                requestConfirm({
                  title: "Unlink this booking?",
                  description: `${booking.name} will no longer appear on day ${day.dayNumber}. The booking itself is not cancelled.`,
                  confirmLabel: "Unlink booking",
                  action: () => unlinkItineraryBooking(itineraryId, booking.id),
                  success: "Booking unlinked",
                })
              }
            >
              Unlink
            </LinkButton>
          </span>
        )}
      />
    );
  }

  const showActivities =
    day.activities.length > 0 ||
    editing?.kind === "add-activity" ||
    Boolean(editingActivity);
  const showBudgets =
    day.budgets.length > 0 ||
    editing?.kind === "add-budget" ||
    Boolean(editingBudget);
  const showTransport =
    transportCosts.length > 0 ||
    editing?.kind === "add-transport" ||
    Boolean(editingTransport);
  const showBookings = day.bookings.length > 0;
  const hasQuickAddActions =
    !showActivities || !showBudgets || !showTransport || !showBookings;

  return (
    <li className="itn-day" data-day-id={day.id} tabIndex={-1} aria-busy={moving}>
      <DayHeading day={day} dayTotal={dayTotal} currency={currency} />
      {tools}

      {dayNotesOrForm}

      <div className="itn-day-card">
        {showActivities && (
          <TimelineBlock
            title="Activities"
            action={
              editing?.kind !== "add-activity" && (
                <LinkButton tone="quiet" onClick={() => setEditing({ kind: "add-activity" })}>
                  Add activity
                </LinkButton>
              )
            }
          >
            {activitiesContent}
            {editing?.kind === "add-activity" && (
              <ActivityForm
                defaultCurrency={defaultCurrency}
                onCancel={close}
                onCreate={async (payload) => {
                  await run(() => addActivity(itineraryId, day.id, payload), "Activity added");
                  close();
                }}
              />
            )}
            {editingActivity && (
              <ActivityForm
                key={editingActivity.id}
                activity={editingActivity}
                defaultCurrency={defaultCurrency}
                onCancel={close}
                onUpdate={async (payload) => {
                  await run(() => updateActivity(editingActivity.id, payload), "Activity saved");
                  close();
                }}
              />
            )}
          </TimelineBlock>
        )}

        {showBudgets && (
          <TimelineBlock
            title="Budget"
            action={
              editing?.kind !== "add-budget" && (
                <LinkButton tone="quiet" onClick={() => setEditing({ kind: "add-budget" })}>
                  Add budget entry
                </LinkButton>
              )
            }
          >
            {budgetsContent}
            {editing?.kind === "add-budget" && (
              <BudgetEntryForm
                defaultCurrency={defaultCurrency}
                onCancel={close}
                onSubmit={async (payload) => {
                  await run(() => addBudgetEntry(itineraryId, day.id, payload), "Budget entry added");
                  close();
                }}
              />
            )}
            {editingBudget && (
              <BudgetEntryForm
                key={editingBudget.id}
                entry={editingBudget}
                defaultCurrency={defaultCurrency}
                onCancel={close}
                onSubmit={async (payload) => {
                  await run(() => updateBudgetEntry(editingBudget.id, payload), "Budget entry saved");
                  close();
                }}
              />
            )}
          </TimelineBlock>
        )}

        {showTransport && (
          <TimelineBlock
            title="Intercity transport"
            action={
              editing?.kind !== "add-transport" && (
                <LinkButton tone="quiet" onClick={() => setEditing({ kind: "add-transport" })}>
                  Add transport cost
                </LinkButton>
              )
            }
          >
            {transportContent}
            {editing?.kind === "add-transport" && (
              <TransportCostForm
                dayId={day.id}
                days={itinerary.days}
                preferredCountries={itinerary.countries}
                defaultFromCityId={day.city.id}
                defaultCurrency={defaultCurrency}
                onCancel={close}
                onSubmit={async (payload) => {
                  await run(() => addTransportCost(itineraryId, payload), "Transport cost added");
                  close();
                }}
              />
            )}
            {editingTransport && (
              <TransportCostForm
                key={editingTransport.id}
                cost={editingTransport}
                dayId={day.id}
                days={itinerary.days}
                preferredCountries={itinerary.countries}
                defaultFromCityId={day.city.id}
                defaultCurrency={defaultCurrency}
                onCancel={close}
                onSubmit={async (payload) => {
                  await run(() => updateTransportCost(editingTransport.id, payload), "Transport cost saved");
                  close();
                }}
              />
            )}
          </TimelineBlock>
        )}

        {showBookings && (
          <TimelineBlock
            title="Linked bookings"
            action={
              <LinkButton tone="quiet" onClick={() => setLinkOpen(true)}>
                Link a booking
              </LinkButton>
            }
          >
            {bookingsContent}
          </TimelineBlock>
        )}

        {hasQuickAddActions && (
          <div className="itn-day-add-bar" role="group" aria-label={`Add items to ${label}`}>
            <span className="itn-day-add-label" aria-hidden="true">
              + Add
            </span>
            {!showActivities && (
              <LinkButton tone="quiet" onClick={() => setEditing({ kind: "add-activity" })}>
                Add activity
              </LinkButton>
            )}
            {!showBudgets && (
              <LinkButton tone="quiet" onClick={() => setEditing({ kind: "add-budget" })}>
                Add budget
              </LinkButton>
            )}
            {!showTransport && (
              <LinkButton tone="quiet" onClick={() => setEditing({ kind: "add-transport" })}>
                Add transport
              </LinkButton>
            )}
            {!showBookings && (
              <LinkButton tone="quiet" onClick={() => setLinkOpen(true)}>
                Link booking
              </LinkButton>
            )}
          </div>
        )}
      </div>

      {linkOpen && (
        <LinkBookingDialog
          open={linkOpen}
          onOpenChange={setLinkOpen}
          itinerary={itinerary}
          day={day}
          run={run}
        />
      )}
    </li>
  );
}
