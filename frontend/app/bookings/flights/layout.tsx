import type { ReactNode } from "react";
import "@/styles/bookings.css";
import "@/styles/payments.css";
import "@/styles/flight-bookings.css";

/** Shared styles for /bookings/flights/** (FLT-23, FLT-25 … FLT-28). */
export default function FlightBookingsLayout({ children }: { children: ReactNode }) {
  return children;
}
