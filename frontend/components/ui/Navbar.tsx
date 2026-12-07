"use client";

import Link from "next/link";
import { useEffect, useState, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { ROUTES } from "@/lib/routes";
import { Button, ButtonLink, LinkButton } from "./Button";
import { Dialog } from "./Dialog";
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

export interface NavbarUser {
  username: string;
  profileHref?: string;
}

export interface NavbarProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** Brand link destination (defaults to `/`). */
  brandHref?: string;
  /** Accessible label for the brand link (defaults to `"Trava home"`). */
  brandLabel?: string;
  /** Custom brand slot (defaults to Trava editorial `Wordmark` with mark). */
  brand?: ReactNode;
  /** Top-level navigation links (text + route). Omit or pass `[]` for a minimal logo/actions bar. */
  links?: readonly NavLinkItem[];
  /** Accessible label for the primary `<nav>` landmark. */
  navLabel?: string;
  /** Signed-in user info; renders username link + Sign out action when provided. */
  user?: NavbarUser | null;
  /** Whether auth state has finished loading (prevents guest/user flash when `false`). */
  authReady?: boolean;
  /** Callback invoked when the user clicks Sign out. */
  onSignOut?: () => void;
  /** Pending state for the Sign out button. */
  signingOut?: boolean;
  /** Custom right-aligned actions (overrides default user/guest actions when provided). */
  actions?: ReactNode;
  /** Whether to show guest Sign in / Create account links when `user` is null (defaults to `false`). */
  showGuestActions?: boolean;
}

/**
 * Shared frosted-glass application navbar with responsive mobile drawer.
 * Accepts arbitrary text/route items for different pages and roles, or can be
 * rendered with an empty `links` list for logo + user/actions only.
 */
export function Navbar({
  brandHref = ROUTES.home,
  brandLabel = "Trava home",
  brand,
  links = [],
  navLabel = "Primary navigation",
  user,
  authReady = true,
  onSignOut,
  signingOut = false,
  actions,
  showGuestActions = false,
  className,
  ...props
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const hasLinks = links.length > 0;
  const hasDefaultAuth = Boolean(user || showGuestActions || !authReady);
  const hasActions = actions !== undefined || hasDefaultAuth;
  const showMobileDrawer = hasLinks;

  const renderDesktopAuth = () => {
    if (!authReady) {
      return (
        <div
          className="flex items-center gap-5 opacity-0 pointer-events-none select-none"
          aria-hidden="true"
        >
          <span className="link-btn link-btn-quiet">Sign in</span>
          <span className="btn btn-primary btn-sm">Create account</span>
        </div>
      );
    }

    if (user) {
      return (
        <>
          <Link
            href={user.profileHref ?? ROUTES.profile}
            className="app-navbar-username"
            aria-label={`View profile for ${user.username}`}
          >
            {user.username}
          </Link>
          {onSignOut && (
            <LinkButton
              tone="quiet"
              disabled={signingOut}
              onClick={onSignOut}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </LinkButton>
          )}
        </>
      );
    }

    if (showGuestActions) {
      return (
        <>
          <LinkButton href={ROUTES.login} tone="quiet">
            Sign in
          </LinkButton>
          <ButtonLink href={ROUTES.register} variant="primary" size="sm">
            Create account
          </ButtonLink>
        </>
      );
    }

    return null;
  };

  return (
    <>
      <header
        className={cn("app-navbar", scrolled && "is-scrolled", className)}
        {...props}
      >
        <div className="app-container app-navbar-inner">
          {brand ?? (
            <Link
              href={brandHref}
              className="no-underline"
              aria-label={brandLabel}
            >
              <Wordmark showMark markSize={24} />
            </Link>
          )}

          {hasLinks && (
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
          )}

          {hasActions && (
            <div
              className={cn(
                "app-navbar-actions",
                !showMobileDrawer && "is-always-visible",
              )}
            >
              {actions !== undefined ? actions : renderDesktopAuth()}
            </div>
          )}

          {showMobileDrawer && (
            <Button
              variant="icon"
              className="app-navbar-menu-toggle"
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="M2.5 5.5h13M2.5 9h13M2.5 12.5h13" />
              </svg>
            </Button>
          )}
        </div>
      </header>

      {showMobileDrawer && (
        <Dialog
          open={menuOpen}
          onOpenChange={setMenuOpen}
          variant="drawer"
          title={
            <Link
              href={brandHref}
              className="no-underline"
              aria-label={brandLabel}
              onClick={() => setMenuOpen(false)}
            >
              <Wordmark showMark markSize={22} />
            </Link>
          }
          closeLabel="Close navigation menu"
          className="app-navbar-mobile-drawer"
          footer={
            hasActions ? (
              <div className="app-navbar-drawer-actions">
                {actions !== undefined ? (
                  actions
                ) : user ? (
                  <>
                    <Link
                      href={user.profileHref ?? ROUTES.profile}
                      className="app-navbar-drawer-username"
                      onClick={() => setMenuOpen(false)}
                    >
                      {user.username}
                    </Link>
                    {onSignOut && (
                      <Button
                        variant="secondary"
                        fullWidth
                        status={signingOut ? "pending" : "idle"}
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        pendingLabel="Signing out…"
                      >
                        Sign out
                      </Button>
                    )}
                  </>
                ) : showGuestActions ? (
                  <>
                    <ButtonLink
                      href={ROUTES.register}
                      variant="primary"
                      fullWidth
                      onClick={() => setMenuOpen(false)}
                    >
                      Create account
                    </ButtonLink>
                    <ButtonLink
                      href={ROUTES.login}
                      variant="secondary"
                      fullWidth
                      onClick={() => setMenuOpen(false)}
                    >
                      Sign in
                    </ButtonLink>
                  </>
                ) : null}
              </div>
            ) : undefined
          }
        >
          <nav className="app-navbar-mobile-nav" aria-label="Mobile navigation">
            {links.map((item) => (
              <Link
                key={`${item.href}-${item.label}`}
                href={item.href}
                aria-current={item.current ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </Dialog>
      )}
    </>
  );
}
