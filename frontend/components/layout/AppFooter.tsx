import Link from "next/link";
import { Wordmark } from "@/components/ui";
import type { UserRole } from "@/lib/api";
import { ROLE_NAV_ITEMS, ROUTES } from "@/lib/routes";

export interface AppFooterProps {
  role?: UserRole;
}

const ROLE_FOOTER_HEADING: Record<UserRole, string> = {
  user: "Explore",
  admin: "Administration",
  "airline moderator": "Airline Operations",
  "hotel moderator": "Hotel Operations",
};

const ROLE_STANDARDS: Record<UserRole, readonly string[]> = {
  user: [
    "All flight schedules shown in airport-local time",
    "Seats and rooms held for 10 minutes at checkout",
    "Daily FX conversion for itinerary budgets",
  ],
  admin: [
    "All administrative actions recorded in the audit log",
    "Existing confirmed bookings preserved on deactivation",
    "Role-scoped access enforced by the API",
  ],
  "airline moderator": [
    "Flight times stored in UTC and shown in airport-local time",
    "Schedule changes notify confirmed passengers automatically",
    "Cancelled flights issue full Stripe refunds",
  ],
  "hotel moderator": [
    "Room availability and holds enforced atomically",
    "Price updates apply only to new reservations",
    "Guest reviews sorted newest first with official replies",
  ],
};

export function AppFooter({ role }: AppFooterProps) {
  const navRole = role ?? "user";
  const navLinks = ROLE_NAV_ITEMS[navRole];
  const navHeading = ROLE_FOOTER_HEADING[navRole];
  const standards = ROLE_STANDARDS[navRole];

  let brandHref: string;
  let brandAriaLabel: string;
  let accountHref: string;
  let accountLabel: string;
  if (role) {
    brandHref = ROUTES.dashboard;
    brandAriaLabel = "Trava dashboard";
    accountHref = ROUTES.dashboard;
    accountLabel = "Dashboard";
  } else {
    brandHref = ROUTES.home;
    brandAriaLabel = "Trava home";
    accountHref = ROUTES.login;
    accountLabel = "Sign in";
  }

  return (
    <footer className="app-footer" aria-label="Site footer">
      <div className="app-container">
        <div className="app-footer-grid">
          <div>
            <Link
              href={brandHref}
              className="no-underline"
              aria-label={brandAriaLabel}
            >
              <Wordmark showMark markSize={22} />
            </Link>
            <p className="app-footer-tagline">
              Flights, independent stays, day-by-day itineraries, and travel
              notes in one quiet workspace.
            </p>
          </div>

          {navLinks.length > 0 && (
            <div>
              <h2 className="app-footer-heading">{navHeading}</h2>
              <ul className="app-footer-links">
                {navLinks.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h2 className="app-footer-heading">Account</h2>
            <ul className="app-footer-links">
              <li>
                <Link href={accountHref}>
                  {accountLabel}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="app-footer-heading">Standards</h2>
            <ul className="app-footer-notes">
              {standards.map((note) => (
                <li key={note}>{note}</li>
              ))}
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
