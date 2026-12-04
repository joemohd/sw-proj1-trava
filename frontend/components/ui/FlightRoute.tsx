import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface FlightEndpoint {
  /** Airport-local time string (e.g. "14:20", GEN-06). */
  time: string;
  /** IATA airport code + timezone qualifier (e.g. "CPH · Local"). */
  label: string;
  /** Optional day offset superscript (e.g. "+1"). */
  dayOffset?: string;
}

export interface FlightRouteProps extends HTMLAttributes<HTMLDivElement> {
  departure: FlightEndpoint;
  arrival: FlightEndpoint;
  duration: string;
  /** e.g. "Direct" or "1 stop · AMS" */
  stopsLabel?: string;
}

/**
 * Flight schedule strip displaying departure/arrival in airport-local time (`GEN-06`)
 * with tabular numeral alignment and a crisp hairline route indicator.
 */
export function FlightRoute({
  departure,
  arrival,
  duration,
  stopsLabel = "Direct",
  className,
  ...props
}: FlightRouteProps) {
  return (
    <div className={cn("flight-route", className)} {...props}>
      <div>
        <div className="flight-time">
          {departure.time}
          {departure.dayOffset && <sup> {departure.dayOffset}</sup>}
        </div>
        <div className="meta-text">{departure.label}</div>
      </div>

      <div className="flight-duration">
        <span className="meta-text tabular-val">{duration}</span>
        <div className="route-line" aria-hidden="true" />
        <span className="meta-text">{stopsLabel}</span>
      </div>

      <div style={{ textAlign: "end" }}>
        <div className="flight-time">
          {arrival.time}
          {arrival.dayOffset && <sup> {arrival.dayOffset}</sup>}
        </div>
        <div className="meta-text">{arrival.label}</div>
      </div>
    </div>
  );
}
