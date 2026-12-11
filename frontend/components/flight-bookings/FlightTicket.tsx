/*
 * Adapted from Ephemera's Boarding Pass (https://github.com/kerrshift/ephemera).
 * MIT License
 *
 * Copyright (c) 2026 KerrShift
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import "@/styles/flight-bookings.css";
import { ArrowRightIcon } from "@/components/ui";
import type { BookingSegment, BookingStatus } from "@/lib/api/bookings";
import { formatCents, formatDuration, formatShortDateUtc } from "@/lib/format";
import { segmentEndpoints, segmentLabel } from "./flight-booking-helpers";

interface FlightTicketProps {
  segment: BookingSegment;
  segmentIndex: number;
  reference: string | null;
}

export function hasIssuedFlightTicket(status: BookingStatus) {
  return status === "Confirmed" || status === "Completed";
}

export function FlightTicket({ segment, segmentIndex, reference }: FlightTicketProps) {
  const { dep, arr, dateLabel } = segmentEndpoints(segment);
  const arrivalDate = formatShortDateUtc(arr.date || segment.arrival.timestamp);

  return (
    <div className="fb-ticket-container">
      <div className="fb-ticket">
        <div className="fb-ticket-body">
          <header className="fb-ticket-header">
            <span className="fb-ticket-label">E-ticket · {segmentLabel(segmentIndex)}</span>
            <span>{segment.airlineName}</span>
          </header>
          <div className="fb-ticket-route">
            <dl>
              <div>
                <dt className="fb-ticket-label">Departure</dt>
                <dd className="fb-ticket-code">{segment.departure.iataCode}</dd>
                <dd className="fb-ticket-time">{dep.time} · {dateLabel}</dd>
                <dd className="fb-ticket-zone">{segment.departure.timeZone}</dd>
              </div>
              <div>
                <dt className="fb-ticket-label">Arrival</dt>
                <dd className="fb-ticket-code">{segment.arrival.iataCode}</dd>
                <dd className="fb-ticket-time">{arr.time} · {arrivalDate}</dd>
                <dd className="fb-ticket-zone">{segment.arrival.timeZone}</dd>
              </div>
            </dl>
            <div className="fb-ticket-direction" aria-hidden="true">
              <ArrowRightIcon size={16} />
            </div>
          </div>
          <p className="fb-ticket-duration">
            Direct · {formatDuration(segment.departure.timestamp, segment.arrival.timestamp)}
          </p>
        </div>
        <div className="fb-ticket-stub">
          <dl className="fb-ticket-fields">
            {reference && (
              <div className="fb-ticket-reference">
                <dt className="fb-ticket-label">Booking reference</dt>
                <dd>{reference}</dd>
              </div>
            )}
            <div>
              <dt className="fb-ticket-label">Flight</dt>
              <dd>{segment.flightNumber}</dd>
            </div>
            <div>
              <dt className="fb-ticket-label">Cabin</dt>
              <dd>{segment.cabinName}</dd>
            </div>
            <div>
              <dt className="fb-ticket-label">Leg fare</dt>
              <dd>{formatCents(segment.fare)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
