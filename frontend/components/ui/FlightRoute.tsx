import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface FlightEndpoint {
  time: string;
  label: string;
  dayOffset?: string;
}

export interface FlightRouteProps extends HTMLAttributes<HTMLDivElement> {
  departure: FlightEndpoint;
  arrival: FlightEndpoint;
  duration: string;
  stopsLabel?: string;
}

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

      <div className="text-end">
        <div className="flight-time">
          {arrival.time}
          {arrival.dayOffset && <sup> {arrival.dayOffset}</sup>}
        </div>
        <div className="meta-text">{arrival.label}</div>
      </div>
    </div>
  );
}
