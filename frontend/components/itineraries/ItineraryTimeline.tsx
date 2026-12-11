"use client";

import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui";
import type {
  BudgetSummary,
  ItineraryActivity,
  ItineraryBudgetEntry,
  ItineraryCityGroup,
  ItineraryDay,
  ItineraryDetail,
  ItineraryTransportCost,
  LinkedBooking,
} from "@/lib/api";
import {
  BUDGET_CATEGORY_LABELS,
  formatAmount,
  formatDateSpan,
  formatDateWithYear,
  formatDayCount,
  formatDayDate,
  groupDaysByCity,
  transportCostsByDay,
} from "./itinerary-helpers";
import {
  PhotoLightbox,
  usePhotoLightbox,
  type LightboxImage,
} from "./PhotoLightbox";

interface ActivityPhotoGalleryProps {
  activity: ItineraryActivity;
}

function ActivityPhotoGallery({ activity }: ActivityPhotoGalleryProps) {
  const lightbox = usePhotoLightbox();

  const lightboxImages: LightboxImage[] = activity.images.map((image, index) => ({
    id: image.id,
    url: image.url,
    alt: `${activity.name}, photo ${index + 1}`,
  }));

  return (
    <>
      <ul className="itn-thumbs" aria-label={`Photos of ${activity.name}`}>
        {activity.images.map((image, index) => (
          <li key={image.id} className="itn-thumb">
            <button
              type="button"
              className="itn-thumb-btn"
              onClick={(event) => lightbox.openAt(index, event.currentTarget)}
              aria-label={`View photo ${index + 1} of ${activity.images.length} for ${activity.name} full size`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- external Cloudinary URLs are not allowlisted in next.config.ts */}
              <img
                src={image.url}
                alt={`${activity.name}, photo ${index + 1}`}
                className="itn-thumb-img"
                loading="lazy"
                decoding="async"
              />
            </button>
          </li>
        ))}
      </ul>
      <PhotoLightbox
        images={lightboxImages}
        activeIndex={lightbox.activeIndex}
        onClose={lightbox.close}
        onSelectIndex={lightbox.setActiveIndex}
        title={activity.name}
      />
    </>
  );
}

export interface ActivityListProps {
  activities: ItineraryActivity[];
  renderTools?: (activity: ItineraryActivity) => ReactNode;
  renderImages?: (activity: ItineraryActivity) => ReactNode;
}

export function ActivityList({
  activities,
  renderTools,
  renderImages,
}: ActivityListProps) {
  return (
    <ul className="itn-entries">
      {activities.map((activity) => {
        let imagesContent: ReactNode = null;
        if (renderImages) {
          imagesContent = renderImages(activity);
        } else if (activity.images.length > 0) {
          imagesContent = <ActivityPhotoGallery activity={activity} />;
        }

        return (
          <li key={activity.id} className="itn-entry">
            <div className="itn-entry-main">
              <span className="itn-entry-label">
                {activity.time && (
                  <time className="itn-time" dateTime={activity.time}>
                    {activity.time}
                  </time>
                )}
                {activity.name}
              </span>
              {activity.description && (
                <p className="itn-entry-desc">{activity.description}</p>
              )}
              {imagesContent}
            </div>
            <div className="itn-entry-side">
              {activity.cost !== null && activity.currency && (
                <span className="itn-amount">{formatAmount(activity.cost, activity.currency)}</span>
              )}
              {renderTools?.(activity)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export interface BudgetEntryListProps {
  entries: ItineraryBudgetEntry[];
  renderTools?: (entry: ItineraryBudgetEntry) => ReactNode;
}

export function BudgetEntryList({
  entries,
  renderTools,
}: BudgetEntryListProps) {
  return (
    <ul className="itn-entries">
      {entries.map((entry) => (
        <li key={entry.id} className="itn-entry">
          <div className="itn-entry-main">
            <span className="itn-entry-label">{BUDGET_CATEGORY_LABELS[entry.category]}</span>
            {entry.note && <span className="itn-entry-sub">{entry.note}</span>}
          </div>
          <div className="itn-entry-side">
            <span className="itn-amount">{formatAmount(entry.amount, entry.currency)}</span>
            {renderTools?.(entry)}
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface TransportCostListProps {
  costs: ItineraryTransportCost[];
  renderTools?: (cost: ItineraryTransportCost) => ReactNode;
}

export function TransportCostList({
  costs,
  renderTools,
}: TransportCostListProps) {
  return (
    <ul className="itn-entries">
      {costs.map((cost) => (
        <li key={cost.id} className="itn-entry">
          <div className="itn-entry-main">
            <span className="itn-entry-label">{cost.mode}</span>
            <span className="itn-entry-sub">
              {cost.fromCity.name} to {cost.toCity.name}
            </span>
          </div>
          <div className="itn-entry-side">
            <span className="itn-amount">{formatAmount(cost.amount, cost.currency)}</span>
            {renderTools?.(cost)}
          </div>
        </li>
      ))}
    </ul>
  );
}

function describeBooking(booking: LinkedBooking): string {
  if (booking.type === "hotel") {
    const parts = ["Hotel"];
    if (booking.checkIn) {
      parts.push(`check-in ${formatDateWithYear(booking.checkIn)}`);
    }
    if (booking.nights) {
      let nightUnit = "nights";
      if (booking.nights === 1) {
        nightUnit = "night";
      }
      parts.push(`${booking.nights} ${nightUnit}`);
    }
    parts.push(booking.status);
    return parts.join(" · ");
  }
  return ["Flight", booking.reference, booking.status].filter(Boolean).join(" · ");
}

export interface LinkedBookingListProps {
  bookings: LinkedBooking[];
  renderTools?: (booking: LinkedBooking) => ReactNode;
}

export function LinkedBookingList({
  bookings,
  renderTools,
}: LinkedBookingListProps) {
  return (
    <ul className="itn-entries">
      {bookings.map((booking) => (
        <li key={booking.id} className="itn-entry">
          <div className="itn-entry-main">
            <span className="itn-entry-label">{booking.name}</span>
            <span className="itn-entry-sub">{describeBooking(booking)}</span>
          </div>
          <div className="itn-entry-side">
            <span className="itn-amount">{formatAmount(booking.amount, booking.currency)}</span>
            {renderTools?.(booking)}
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface TimelineBlockProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

export function TimelineBlock({
  title,
  action,
  children,
}: TimelineBlockProps) {
  return (
    <div className="itn-block">
      <div className="itn-block-head">
        <h4 className="itn-block-title">{title}</h4>
        {action}
      </div>
      {children}
    </div>
  );
}

export interface DayHeadingProps {
  day: ItineraryDay;
  dayTotal: number | null;
  currency: string | null;
  extra?: ReactNode;
}

export function DayHeading({
  day,
  dayTotal,
  currency,
  extra,
}: DayHeadingProps) {
  return (
    <div className="itn-day-head">
      <h3 className="itn-day-title">
        Day {day.dayNumber}
        <span className="itn-day-date"> · {formatDayDate(day.date)}</span>
      </h3>
      {dayTotal !== null && currency && (
        <span className="itn-day-total">
          <span className="sr-only">Day total </span>
          {formatAmount(dayTotal, currency)}
        </span>
      )}
      {extra}
    </div>
  );
}

export interface CityGroupHeadingProps {
  group: ItineraryCityGroup;
  subtotal: number | null;
  currency: string | null;
  actions?: ReactNode;
}

export function CityGroupHeading({
  group,
  subtotal,
  currency,
  actions,
}: CityGroupHeadingProps) {
  let dayRange = `Days ${group.firstDayNumber}–${group.lastDayNumber}`;
  if (group.firstDayNumber === group.lastDayNumber) {
    dayRange = `Day ${group.firstDayNumber}`;
  }

  return (
    <header className="itn-group-head">
      <div className="itn-head-copy">
        <Eyebrow>{dayRange}</Eyebrow>
        <h2 className="itn-group-title" id={`itn-group-${group.index}`}>
          {group.city.name}
        </h2>
        <p className="itn-meta">
          <span>{formatDayCount(group.dayCount)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDateSpan(group.startDate, group.endDate)}</span>
        </p>
      </div>
      <div className="itn-group-side">
        {subtotal !== null && currency && (
          <span className="itn-group-subtotal">
            <span className="sr-only">City subtotal </span>
            {formatAmount(subtotal, currency)}
          </span>
        )}
        {actions}
      </div>
    </header>
  );
}

export interface ItineraryTimelineProps {
  detail: ItineraryDetail;
  budget: BudgetSummary | null;
  showBookings?: boolean;
  renderGroupActions?: (group: ItineraryCityGroup) => ReactNode;
}

export function ItineraryTimeline({
  detail,
  budget,
  showBookings = false,
  renderGroupActions,
}: ItineraryTimelineProps) {
  const groups = groupDaysByCity(detail);
  const transport = transportCostsByDay(detail);
  const dayTotals = new Map(budget?.byDay.map((day) => [day.dayId, day.total]) ?? []);
  const groupTotals = new Map(budget?.byCityGroup.map((group) => [group.index, group.subtotal]) ?? []);
  const currency = budget?.currency ?? null;

  return (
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
            currency={currency}
            actions={renderGroupActions?.(group)}
          />
          <ol className="itn-days">
            {days.map((day) => {
              const costs = transport.get(day.id) ?? [];
              let bookings = day.bookings;
              if (!showBookings) {
                bookings = [];
              }
              const hasContent =
                day.activities.length > 0 ||
                day.budgets.length > 0 ||
                costs.length > 0 ||
                bookings.length > 0;

              let dayBody: ReactNode = null;
              if (hasContent) {
                dayBody = (
                  <div className="itn-day-card">
                    {day.activities.length > 0 && (
                      <TimelineBlock title="Activities">
                        <ActivityList activities={day.activities} />
                      </TimelineBlock>
                    )}
                    {day.budgets.length > 0 && (
                      <TimelineBlock title="Budget">
                        <BudgetEntryList entries={day.budgets} />
                      </TimelineBlock>
                    )}
                    {costs.length > 0 && (
                      <TimelineBlock title="Intercity transport">
                        <TransportCostList costs={costs} />
                      </TimelineBlock>
                    )}
                    {bookings.length > 0 && (
                      <TimelineBlock title="Linked bookings">
                        <LinkedBookingList bookings={bookings} />
                      </TimelineBlock>
                    )}
                  </div>
                );
              } else if (!day.notes) {
                dayBody = <p className="itn-empty-line">Nothing planned for this day yet.</p>;
              }

              return (
                <li key={day.id} className="itn-day">
                  <DayHeading
                    day={day}
                    dayTotal={dayTotals.get(day.id) ?? null}
                    currency={currency}
                  />
                  {day.notes && <p className="itn-day-notes">{day.notes}</p>}
                  {dayBody}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
