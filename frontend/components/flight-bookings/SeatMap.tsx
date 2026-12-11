"use client";

import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import type { FlightDetailsSeat } from "@/lib/api/flights";
import { cn } from "@/lib/cn";

export type SeatState = "available" | "selected" | "party" | "occupied";

export interface SeatAssignment {
  label: string;
  short: string;
  active: boolean;
}

export interface SeatMapProps {
  seats: FlightDetailsSeat[];
  partySeats: ReadonlySet<string>;
  assigned: ReadonlyMap<string, SeatAssignment>;
  disabled?: boolean;
  onSelect: (seat: string) => void;
  caption: string;
}

const TYPE_LABEL: Record<FlightDetailsSeat["type"], string> = {
  window: "Window",
  middle: "Middle",
  aisle: "Aisle",
};

export const seatCode = (seat: Pick<FlightDetailsSeat, "row" | "column">) =>
  `${seat.row}${seat.column}`;

export function SeatMap({
  seats,
  partySeats,
  assigned,
  disabled = false,
  onSelect,
  caption,
}: SeatMapProps) {
  const instructionsId = useId();
  const [focusedSeat, setFocusedSeat] = useState<string>();
  const layout = useMemo(() => {
    const columns = [...new Set(seats.map((s) => s.column))].sort();
    const rows = [...new Set(seats.map((s) => s.row))].sort((a, b) => a - b);
    const byCode = new Map(seats.map((s) => [seatCode(s), s]));
    const typeOf = (column: string) => seats.find((s) => s.column === column)?.type;
    const aisleAfter = new Set(
      columns.filter((column, i) => {
        const next = columns[i + 1];
        return next !== undefined && typeOf(column) === "aisle" && typeOf(next) === "aisle";
      }),
    );
    return { columns, rows, byCode, aisleAfter };
  }, [seats]);

  const stateOf = (seat: FlightDetailsSeat): SeatState => {
    const code = seatCode(seat);
    if (assigned.get(code)?.active) {
      return "selected";
    }
    if (assigned.has(code)) {
      return "party";
    }
    if (partySeats.has(code) || seat.availability === "available") {
      return "available";
    }
    return "occupied";
  };

  const firstSeat = seats.find((seat) => stateOf(seat) !== "occupied") ?? seats[0];
  const tabSeat = focusedSeat && layout.byCode.has(focusedSeat)
    ? focusedSeat
    : firstSeat && seatCode(firstSeat);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const row = Number(target.dataset.row);
    const colIndex = Number(target.dataset.col);
    if (!target.dataset.row) {
      return;
    }
    const delta: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = delta[event.key];
    if (!move) {
      return;
    }
    event.preventDefault();
    let nextRow = layout.rows.indexOf(row) + move[0];
    let nextCol = colIndex + move[1];
    while (nextRow >= 0 && nextRow < layout.rows.length && nextCol >= 0 && nextCol < layout.columns.length) {
      const next = event.currentTarget.querySelector<HTMLButtonElement>(
        `[data-row="${layout.rows[nextRow]}"][data-col="${nextCol}"]`,
      );
      if (next) {
        next.focus();
        return;
      }
      nextRow += move[0];
      nextCol += move[1];
    }
  };

  return (
    <div
      className="fb-seatmap"
      role="group"
      aria-label={caption}
      aria-describedby={instructionsId}
      onKeyDown={onKeyDown}
    >
      <p id={instructionsId} className="sr-only">
        Use arrow keys to move between seats and Enter or Space to select a seat.
      </p>
      <div className="fb-cabin-shell">
        <div className="fb-seatmap-nose" aria-hidden="true">
          Front of aircraft
        </div>

        <div className="fb-seat-row fb-seat-row--head" aria-hidden="true">
          <span className="fb-row-number" />
          {layout.columns.map((column) => (
            <span key={column} className="fb-seat-cell-wrap">
              <span className="fb-col-letter">{column}</span>
              {layout.aisleAfter.has(column) && <span className="fb-aisle" />}
            </span>
          ))}
        </div>

        {layout.rows.map((row) => (
          <div key={row} className="fb-seat-row">
            <span className="fb-row-number" aria-hidden="true">
              {row}
            </span>
            {layout.columns.map((column, colIndex) => {
              const seat = layout.byCode.get(`${row}${column}`);
              let aisle: ReactNode = null;
              if (layout.aisleAfter.has(column)) {
                aisle = <span className="fb-aisle" aria-hidden="true" />;
              }
              if (!seat) {
                return (
                  <span key={column} className="fb-seat-cell-wrap">
                    <span className="fb-seat fb-seat--none" aria-hidden="true" />
                    {aisle}
                  </span>
                );
              }
              const code = seatCode(seat);
              const state = stateOf(seat);
              const owner = assigned.get(code);
              let stateLabel = "Occupied";
              if (state === "selected") {
                stateLabel = `Selected for ${owner?.label}`;
              } else if (state === "party") {
                stateLabel = `Assigned to ${owner?.label}`;
              } else if (state === "available") {
                stateLabel = "Available";
              } else if (seat.availability === "held") {
                stateLabel = "Held";
              }
              let seatGlyph = owner?.short ?? "";
              if (state === "occupied") {
                seatGlyph = "×";
              }
              const unavailable = state === "occupied";
              return (
                <span key={column} className="fb-seat-cell-wrap">
                  <button
                    type="button"
                    className={cn("fb-seat", `fb-seat--${state}`)}
                    data-row={row}
                    data-col={colIndex}
                    tabIndex={code === tabSeat ? 0 : -1}
                    onFocus={() => setFocusedSeat(code)}
                    aria-label={`Seat ${code}, ${TYPE_LABEL[seat.type]}, ${stateLabel}`}
                    aria-pressed={state === "selected"}
                    aria-disabled={unavailable || disabled || undefined}
                    onClick={() => {
                      if (!unavailable && !disabled) {
                        onSelect(code);
                      }
                    }}
                  >
                    <span aria-hidden="true">
                      {seatGlyph}
                    </span>
                  </button>
                  {aisle}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

interface SeatLegendItem {
  state: SeatState;
  label: string;
  glyph: string;
}

export function SeatLegend() {
  const items: SeatLegendItem[] = [
    { state: "available", label: "Available", glyph: "" },
    { state: "selected", label: "Passenger you're seating", glyph: "1" },
    { state: "party", label: "Others in your party", glyph: "2" },
    { state: "occupied", label: "Occupied or held", glyph: "×" },
  ];
  return (
    <ul className="fb-seat-legend" aria-label="Seat map legend">
      {items.map((item) => (
        <li key={item.state}>
          <span className={cn("fb-seat fb-seat--legend", `fb-seat--${item.state}`)} aria-hidden="true">
            {item.glyph}
          </span>
          {item.label}
        </li>
      ))}
    </ul>
  );
}
