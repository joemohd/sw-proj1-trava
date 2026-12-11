"use client";

import Link from "next/link";
import { useEffect, useState, type HTMLAttributes, type ReactNode } from "react";
import type { UserRole } from "@/lib/api";
import { cn } from "@/lib/cn";
import { supportsScrollTimeline } from "@/lib/css-features";
import { ROUTES } from "@/lib/routes";
import { Button, ButtonLink, LinkButton } from "./Button";
import { Dialog } from "./Dialog";
import { MenuIcon } from "./Icons";
import { Wordmark } from "./Logo";
import { NotificationBell } from "./NotificationBell";

interface AvatarChipProps extends HTMLAttributes<HTMLSpanElement> {
  initials: string;
  label?: string;
}

function AvatarChip({ initials, label, className, ...props }: AvatarChipProps) {
  return (
    <span
      className={cn("avatar-chip", className)}
      role="img"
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
  role?: UserRole;
  profileHref?: string;
}

export interface NavbarProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  brandHref?: string;
  brandLabel?: string;
  brand?: ReactNode;
  links?: readonly NavLinkItem[];
  navLabel?: string;
  user?: NavbarUser | null;
  authReady?: boolean;
  onSignOut?: () => void;
  signingOut?: boolean;
  actions?: ReactNode;
  showGuestActions?: boolean;
}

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
    if (supportsScrollTimeline()) {
      return;
    }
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

  const renderUsername = (mobile = false) => {
    if (!user) {
      return null;
    }
    let usernameClass = "app-navbar-username";
    if (mobile) {
      usernameClass = "app-navbar-drawer-username";
    }
    const resolvedProfileHref = user.profileHref ?? ROUTES.profile;
    return (
      <Link
        href={resolvedProfileHref}
        className={usernameClass}
        aria-label={`${user.username} — Profile and preferences`}
        onClick={() => setMenuOpen(false)}
      >
        {user.username}
      </Link>
    );
  };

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
      let signOutLabel = "Sign out";
      if (signingOut) {
        signOutLabel = "Signing out…";
      }
      return (
        <>
          {renderUsername()}
          {onSignOut && (
            <LinkButton
              tone="quiet"
              disabled={signingOut}
              onClick={onSignOut}
            >
              {signOutLabel}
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

  let desktopActionsContent: ReactNode;
  if (actions !== undefined) {
    desktopActionsContent = actions;
  } else {
    desktopActionsContent = renderDesktopAuth();
  }

  let mobileDrawerFooter: ReactNode | undefined;
  if (hasActions) {
    let drawerActionsContent: ReactNode = null;
    if (actions !== undefined) {
      drawerActionsContent = actions;
    } else if (user) {
      let drawerSignOutStatus: "pending" | "idle" = "idle";
      if (signingOut) {
        drawerSignOutStatus = "pending";
      }
      drawerActionsContent = (
        <>
          {renderUsername(true)}
          {onSignOut && (
            <Button
              variant="secondary"
              fullWidth
              status={drawerSignOutStatus}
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
      );
    } else if (showGuestActions) {
      drawerActionsContent = (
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
      );
    }
    mobileDrawerFooter = (
      <div className="app-navbar-drawer-actions">{drawerActionsContent}</div>
    );
  }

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
              {links.map((item) => {
                let ariaCurrent: "page" | undefined;
                if (item.current) {
                  ariaCurrent = "page";
                }
                return (
                  <Link
                    key={`${item.href}-${item.label}`}
                    href={item.href}
                    aria-current={ariaCurrent}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="app-navbar-trailing">
            {actions === undefined && authReady && user && (
              <NotificationBell role={user.role} />
            )}

            {hasActions && (
              <div
                className={cn(
                  "app-navbar-actions",
                  !showMobileDrawer && "is-always-visible",
                )}
              >
                {desktopActionsContent}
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
                <MenuIcon size={18} />
              </Button>
            )}
          </div>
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
          footer={mobileDrawerFooter}
        >
          <nav className="app-navbar-mobile-nav" aria-label="Mobile navigation">
            {links.map((item) => {
              let ariaCurrent: "page" | undefined;
              if (item.current) {
                ariaCurrent = "page";
              }
              return (
                <Link
                  key={`${item.href}-${item.label}`}
                  href={item.href}
                  aria-current={ariaCurrent}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </Dialog>
      )}
    </>
  );
}
