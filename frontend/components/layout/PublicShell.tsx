"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { getCurrentUser, logout, type UserRole } from "@/lib/api";
import { Navbar, useToast, type NavbarProps, type NavbarUser } from "@/components/ui";
import {
  setAuthCacheSnapshot,
  useCachedAuthUser,
} from "@/lib/auth/session-store";
import { getNavLinksForRole, ROUTES } from "@/lib/routes";
import { AppFooter } from "./AppFooter";
import { MAIN_CONTENT_ID, SkipToMain } from "./SkipToMain";

export interface PublicShellProps {
  mainLabel?: string;
  mainClassName?: string;
  children: ReactNode;
}

interface PublicNavbarProps extends NavbarProps {
  userRole: UserRole | null;
}

function PublicNavbar({ userRole, ...props }: PublicNavbarProps) {
  const pathname = usePathname();
  return <Navbar {...props} links={getNavLinksForRole(userRole, pathname)} />;
}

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
        if (!active) {
          return;
        }
        setAuthCacheSnapshot(profile ?? null);
      })
      .catch(() => {
      })
      .finally(() => {
        if (active) {
          setAuthReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await logout();
      setAuthCacheSnapshot(null);
      toast("You have been signed out");
    } catch {
      toast("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const role = user?.role ?? null;
  let brandHref: string;
  let brandLabel: string;
  if (user) {
    brandHref = ROUTES.dashboard;
    brandLabel = "Trava dashboard";
  } else {
    brandHref = ROUTES.home;
    brandLabel = "Trava home";
  }

  let resolvedMainClassName: string;
  if (mainClassName) {
    resolvedMainClassName = `app-main-offset flex-1 ${mainClassName}`;
  } else {
    resolvedMainClassName = "app-main-offset flex-1";
  }

  let navbarUser: NavbarUser | null = null;
  if (user) {
    navbarUser = {
      username: user.username,
      role: user.role,
      profileHref: ROUTES.profile,
    };
  }

  const navbarProps = {
    brandHref,
    brandLabel,
    user: navbarUser,
    authReady,
    signingOut,
    onSignOut: handleSignOut,
    showGuestActions: true,
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <SkipToMain />

      <Suspense fallback={<Navbar {...navbarProps} links={getNavLinksForRole(role)} />}>
        <PublicNavbar {...navbarProps} userRole={role} />
      </Suspense>

      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={resolvedMainClassName}
        aria-label={mainLabel}
      >
        {children}
      </main>

      <AppFooter role={user?.role} />
    </div>
  );
}
