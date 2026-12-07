"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  getCurrentUser,
  logout,
  type UserProfile,
  type UserRole,
} from "@/lib/api";
import { Navbar, SkeletonBlock, SkeletonLine, useToast } from "@/components/ui";
import { getNavLinksForRole, ROUTES } from "@/lib/routes";
import {
  invalidateSessionCache,
  readSessionCache,
  writeSessionCache,
} from "@/lib/session-cache";
import { AppFooter } from "./AppFooter";

const AUTH_USER_CACHE_KEY = "auth:user";

const authListeners = new Set<() => void>();
let cachedUserSnapshot: UserProfile | null = null;
let cachedUserLoaded = false;

function subscribeAuthCache(listener: () => void): () => void {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

function getAuthClientSnapshot(): UserProfile | null {
  if (!cachedUserLoaded) {
    cachedUserLoaded = true;
    cachedUserSnapshot = readSessionCache<UserProfile>(AUTH_USER_CACHE_KEY);
  }
  return cachedUserSnapshot;
}

function getAuthServerSnapshot(): UserProfile | null {
  return null;
}

function setAuthCacheSnapshot(user: UserProfile | null): void {
  cachedUserLoaded = true;
  cachedUserSnapshot = user;
  if (user) {
    writeSessionCache(AUTH_USER_CACHE_KEY, user);
  } else {
    invalidateSessionCache(AUTH_USER_CACHE_KEY);
  }
  for (const listener of authListeners) {
    listener();
  }
}

export interface AuthenticatedShellProps {
  /** Optional role allow-list for role-restricted pages. */
  allowedRoles?: readonly UserRole[];
  /** Accessible label for the `<main>` landmark. */
  mainLabel?: string;
  /** Optional className for `<main>`. */
  mainClassName?: string;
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
  children,
}: AuthenticatedShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const user = useSyncExternalStore(
    subscribeAuthCache,
    getAuthClientSnapshot,
    getAuthServerSnapshot,
  );
  const [signingOut, setSigningOut] = useState(false);

  const allowedRolesKey = allowedRoles?.join("\0") ?? "";

  useEffect(() => {
    let active = true;
    const nextPath = pathname || ROUTES.dashboard;
    const loginTarget = `${ROUTES.login}?next=${encodeURIComponent(nextPath)}`;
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
  }, [allowedRolesKey, pathname, router]);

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
