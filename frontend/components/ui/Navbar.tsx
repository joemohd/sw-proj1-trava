import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Wordmark } from "./Logo";

export interface AvatarChipProps extends HTMLAttributes<HTMLSpanElement> {
  initials: string;
  label?: string;
}

export function AvatarChip({ initials, label, className, ...props }: AvatarChipProps) {
  return (
    <span
      className={cn("avatar-chip", className)}
      aria-label={label ?? initials}
      {...props}
    >
      {initials}
    </span>
  );
}

export interface NavLinkItem {
  label: string;
  href: string;
  current?: boolean;
}

export interface NavbarProps extends HTMLAttributes<HTMLElement> {
  /** Brand link destination (defaults to `/`). */
  brandHref?: string;
  /** Custom brand slot (defaults to Trava editorial `Wordmark`). */
  brand?: ReactNode;
  /** Top-level navigation links (recommended max 4 pillars per Miller's Law). */
  links: NavLinkItem[];
  /** Right-aligned action controls (Guest Sign in/Join or Authenticated bookings + AvatarChip). */
  actions?: ReactNode;
  navLabel?: string;
}

/**
 * Primary application masthead navbar with active Fjord Slate baseline signifier.
 */
export function Navbar({
  brandHref = "/",
  brand,
  links,
  actions,
  navLabel = "Primary navigation",
  className,
  ...props
}: NavbarProps) {
  return (
    <header className={cn("app-navbar", className)} {...props}>
      {brand ?? (
        <Link href={brandHref} className="app-wordmark" aria-label="Trava home">
          <Wordmark />
        </Link>
      )}

      <nav className="app-navbar-links" aria-label={navLabel}>
        {links.map((item) => (
          <Link
            key={`${item.href}-${item.label}`}
            href={item.href}
            aria-current={item.current ? "page" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {actions && <div className="app-navbar-actions">{actions}</div>}
    </header>
  );
}
