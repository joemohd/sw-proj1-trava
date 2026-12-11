import type { ReactNode } from "react";
import "@/styles/bookings.css";
import "@/styles/payments.css";
import "@/styles/flight-bookings.css";

interface FlightBookingsLayoutProps {
  children: ReactNode;
}

export default function FlightBookingsLayout({ children }: FlightBookingsLayoutProps) {
  return children;
}
