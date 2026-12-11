"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { getCurrentUser, logout, type UserRole } from "@/lib/api";
import { Navbar, useToast, type NavbarProps } from "@/components/ui";
import {
  setAuthCacheSnapshot,
  useCachedAuthUser,
} from "@/lib/auth/session-store";
import { getNavLinksForRole, ROUTES } from "@/lib/routes";
import { AppFooter } from "./AppFooter";
import { MAIN_CONTENT_ID, SkipToMain } from "./SkipToMain";

export interface PublicShellProps {
  /** Accessible label for the `<main>` landmark. */
  mainLabel?: string;
  /** Optional className appended to `<main>`. */
  mainClassName?: string;
  children: ReactNode;
}

function PublicNavbar({ role, ...props }: NavbarProps & { role: UserRole }) {
  const pathname = usePathname();
  return <Navbar {...props} links={getNavLinksForRole(role, pathname)} />;
}

/**
 * Auth-aware public page shell (Navbar + `<main>` + AppFooter).
 * Revalidates the current session on mount without redirecting signed-in users.
 */
export function PublicShell({
  mainLabel,
  mainClassName,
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

  const role = user?.role ?? "user";
  const navbarProps = {
    brandHref: user ? ROUTES.dashboard : ROUTES.home,
    brandLabel: user ? "Trava dashboard" : "Trava home",
    user,
    authReady,
    signingOut,
    onSignOut: handleSignOut,
    showGuestActions: true,
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <SkipToMain />

      <Suspense fallback={<Navbar {...navbarProps} links={getNavLinksForRole(role)} />}>
        <PublicNavbar {...navbarProps} role={role} />
      </Suspense>

      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={
          mainClassName
            ? `app-main-offset flex-1 ${mainClassName}`
            : "app-main-offset flex-1"
        }
        aria-label={mainLabel}
      >
        {children}
      </main>

      <AppFooter role={user?.role} />
    </div>
  );
}
