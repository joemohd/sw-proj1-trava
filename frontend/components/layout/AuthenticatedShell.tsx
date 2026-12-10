"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  getCurrentUser,
  logout,
  type UserProfile,
  type UserRole,
} from "@/lib/api";
import { Navbar, SkeletonBlock, SkeletonLine, useToast } from "@/components/ui";
import {
  setAuthCacheSnapshot,
  useCachedAuthUser,
} from "@/lib/auth/session-store";
import { getNavLinksForRole, loginWithNext, ROUTES } from "@/lib/routes";
import { AppFooter } from "./AppFooter";

export interface AuthenticatedShellProps {
  /** Optional role allow-list for role-restricted pages. */
  allowedRoles?: readonly UserRole[];
  /** Accessible label for the `<main>` landmark. */
  mainLabel?: string;
  /** Optional className for `<main>`. */
  mainClassName?: string;
  /** Optional complete in-app return path, including query parameters. */
  loginNextPath?: string;
  /** Render prop receiving the verified current user. */
  children: (user: UserProfile) => ReactNode;
}

/**
 * Shared client shell for authenticated and role-aware pages.
 * Hydrates the cached session user synchronously on the client (avoiding
 * skeleton flashes on Back/Forward navigation) while revalidating the session
 * in the background.
 */
export function AuthenticatedShell({
  allowedRoles,
  mainLabel,
  mainClassName,
  loginNextPath,
  children,
}: AuthenticatedShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const user = useCachedAuthUser();
  const [signingOut, setSigningOut] = useState(false);

  const allowedRolesKey = allowedRoles?.join("\0") ?? "";

  useEffect(() => {
    let active = true;
    const nextPath = loginNextPath || pathname || ROUTES.dashboard;
    const loginTarget = loginWithNext(nextPath);
    const allowedSet = allowedRolesKey
      ? new Set(allowedRolesKey.split("\0"))
      : null;

    getCurrentUser()
      .then((profile) => {
        if (!active) return;
        if (!profile) {
          setAuthCacheSnapshot(null);
          router.replace(loginTarget);
          return;
        }
        if (allowedSet && !allowedSet.has(profile.role)) {
          setAuthCacheSnapshot(profile);
          router.replace(ROUTES.dashboard);
          return;
        }
        setAuthCacheSnapshot(profile);
      })
      .catch(() => {
        if (active) {
          setAuthCacheSnapshot(null);
          router.replace(loginTarget);
        }
      });

    return () => {
      active = false;
    };
  }, [allowedRolesKey, loginNextPath, pathname, router]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      setAuthCacheSnapshot(null);
      toast("You have been signed out.");
      router.replace(ROUTES.login);
    } catch {
      toast("Could not sign out. Please try again.");
      setSigningOut(false);
    }
  };

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col">
        <Navbar brandHref={ROUTES.dashboard} links={[]} authReady={false} />
        <main
          className={
            mainClassName
              ? `app-main-offset flex-1 ${mainClassName}`
              : "app-main-offset flex-1"
          }
          aria-label={mainLabel}
          aria-busy="true"
        >
          <div className="app-container py-10">
            <div className="grid gap-4">
              <SkeletonLine variant="short" />
              <SkeletonBlock style={{ height: "7.5rem" }} />
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar
        brandHref={ROUTES.dashboard}
        links={getNavLinksForRole(user.role, pathname)}
        user={user}
        authReady
        signingOut={signingOut}
        onSignOut={handleSignOut}
      />
      <main
        className={
          mainClassName
            ? `app-main-offset flex-1 ${mainClassName}`
            : "app-main-offset flex-1"
        }
        aria-label={mainLabel}
      >
        {children(user)}
      </main>
      <AppFooter role={user.role} />
    </div>
  );
}
