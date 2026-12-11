import Link from "next/link";
import { Wordmark } from "@/components/ui";
import type { UserRole } from "@/lib/api";
import { GUEST_NAV_ITEMS, ROLE_NAV_ITEMS, ROUTES } from "@/lib/routes";

export interface AppFooterProps {
  role?: UserRole;
}

interface FooterLinkItem {
  href: string;
  label: string;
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
  let navLinks: readonly FooterLinkItem[];
  if (role) {
    navLinks = ROLE_NAV_ITEMS[role];
  } else {
    navLinks = GUEST_NAV_ITEMS;
  }
  const navHeading = ROLE_FOOTER_HEADING[navRole];
  const standards = ROLE_STANDARDS[navRole];

  let brandHref: string;
  let brandAriaLabel: string;
  if (role) {
    brandHref = ROUTES.dashboard;
    brandAriaLabel = "Trava dashboard";
  } else {
    brandHref = ROUTES.home;
    brandAriaLabel = "Trava home";
  }

  const accountLinks: FooterLinkItem[] = [];
  if (role) {
    accountLinks.push({ href: ROUTES.dashboard, label: "Dashboard" });
    if (role === "user") {
      accountLinks.push({ href: ROUTES.bookings, label: "Bookings" });
    }
    accountLinks.push({ href: ROUTES.profile, label: "Profile & preferences" });
  } else {
    accountLinks.push({ href: ROUTES.login, label: "Sign in" });
    accountLinks.push({ href: ROUTES.register, label: "Create account" });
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
              {accountLinks.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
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
