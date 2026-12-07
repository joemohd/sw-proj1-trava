import Link from "next/link";
import { Wordmark } from "@/components/ui";
import type { UserRole } from "@/lib/api";
import { ROUTES } from "@/lib/routes";

export interface AppFooterProps {
  role: UserRole;
}

export function AppFooter({ role }: AppFooterProps) {
  const isCustomer = role === "user";

  return (
    <footer className="app-footer" aria-label="Site footer">
      <div className="app-container">
        <div className="app-footer-grid">
          <div>
            <Link
              href={ROUTES.dashboard}
              className="no-underline"
              aria-label="Trava dashboard"
            >
              <Wordmark showMark markSize={22} />
            </Link>
            <p className="app-footer-tagline">
              Flights, independent stays, day-by-day itineraries, and travel
              notes in one quiet workspace.
            </p>
          </div>

          {isCustomer && (
            <div>
              <h2 className="app-footer-heading">Explore</h2>
              <ul className="app-footer-links">
                <li>
                  <Link href={ROUTES.flights}>Flights</Link>
                </li>
                <li>
                  <Link href={ROUTES.hotels}>Hotels</Link>
                </li>
                <li>
                  <Link href={ROUTES.itineraries}>Itineraries</Link>
                </li>
                <li>
                  <Link href={ROUTES.journal}>Journal</Link>
                </li>
              </ul>
            </div>
          )}

          <div>
            <h2 className="app-footer-heading">Account</h2>
            <ul className="app-footer-links">
              <li>
                <Link href={ROUTES.dashboard}>Dashboard</Link>
              </li>
              <li>
                <Link href={ROUTES.profile}>Profile &amp; preferences</Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="app-footer-heading">Standards</h2>
            <ul className="app-footer-notes">
              <li>All flight schedules shown in airport-local time</li>
              <li>Seats and rooms held for 10 minutes at checkout</li>
              <li>Daily FX conversion for itinerary budgets</li>
            </ul>
          </div>
        </div>

        <div className="app-footer-bottom">
          <span>Trava</span>
          <span>Travel planning and booking</span>
        </div>
      </div>
    </footer>
  );
}
