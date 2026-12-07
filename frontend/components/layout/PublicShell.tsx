"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getCurrentUser, logout } from "@/lib/api";
import { Navbar, useToast, type NavLinkItem } from "@/components/ui";
import {
  setAuthCacheSnapshot,
  useCachedAuthUser,
} from "@/lib/auth/session-store";
import { PRIMARY_NAV_ITEMS, ROUTES } from "@/lib/routes";
import { AppFooter } from "./AppFooter";

export interface PublicShellProps {
  /** Accessible label for the `<main>` landmark. */
  mainLabel?: string;
  /** Optional className appended to `<main>`. */
  mainClassName?: string;
  /** Primary nav item to mark as current. Passed explicitly (not read via
   * usePathname) so dynamic routes stay prerenderable under cacheComponents. */
  activeHref?: string;
  children: ReactNode;
}

/**
 * Auth-aware public page shell (Navbar + `<main>` + AppFooter).
 * Revalidates the current session on mount without redirecting signed-in users.
 */
export function PublicShell({
  mainLabel,
  mainClassName,
  activeHref = ROUTES.journal,
  children,
}: PublicShellProps) {
  const user = useCachedAuthUser();
  const [authReady, setAuthReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((profile) => {
        if (!active) return;
        setAuthCacheSnapshot(profile ?? null);
      })
      .catch(() => {
        // Stay in current/guest state if the backend is temporarily unreachable
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      setAuthCacheSnapshot(null);
      toast("You have been signed out.");
    } catch {
      toast("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const navLinks: NavLinkItem[] = PRIMARY_NAV_ITEMS.map((item) => ({
    ...item,
    current: item.href === activeHref,
  }));

  return (
    <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Navbar
        brandHref={user ? ROUTES.dashboard : ROUTES.home}
        brandLabel={user ? "Trava dashboard" : "Trava home"}
        links={navLinks}
        user={user}
        authReady={authReady}
        signingOut={signingOut}
        onSignOut={handleSignOut}
        showGuestActions
      />

      <main
        id="main-content"
        className={
          mainClassName
            ? `app-main-offset flex-1 ${mainClassName}`
            : "app-main-offset flex-1"
        }
        aria-label={mainLabel}
      >
        {children}
      </main>

      <AppFooter role={user?.role ?? "user"} />
    </div>
  );
}
