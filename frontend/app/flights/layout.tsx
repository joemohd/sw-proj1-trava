import type { ReactNode } from "react";
import "@/components/flights/flights.css";

interface FlightsLayoutProps {
  children: ReactNode;
}

export default function FlightsLayout({ children }: FlightsLayoutProps) {
  return children;
}
