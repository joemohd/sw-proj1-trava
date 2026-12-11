"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  getCurrentUser,
  logout,
  type UserProfile,
  type UserRole,
} from "@/lib/api";
import { Button, ButtonLink, EmptyState, Navbar, SkeletonBlock, SkeletonLine, useToast } from "@/components/ui";
import { setAuthCacheSnapshot, useCachedAuthUser } from "@/lib/auth/session-store";
import { MAIN_CONTENT_ID, SkipToMain } from "./SkipToMain";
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
 * Confirms the session before mounting any protected view.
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
  const cachedUser = useCachedAuthUser();
  const [attempt, retry] = useState(0);
  const [session, setSession] = useState<{
    key: string;
    result: { userId: string } | "unavailable";
  } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const allowedRolesKey = allowedRoles?.join("\0") ?? "";

  const nextPath = loginNextPath || pathname || ROUTES.dashboard;
  const sessionKey = JSON.stringify([pathname, nextPath, allowedRolesKey, attempt]);
  const result = session?.key === sessionKey ? session.result : null;
  const user = result && result !== "unavailable" && result.userId === cachedUser?.id
    ? cachedUser
    : null;
  const denied = user && allowedRoles && !allowedRoles.includes(user.role);

  useEffect(() => {
    let active = true;

    getCurrentUser()
      .then((profile) => {
        if (!active) return;
        if (!profile) {
          setAuthCacheSnapshot(null);
          router.replace(loginWithNext(nextPath));
          return;
        }
        setAuthCacheSnapshot(profile);
        setSession({ key: sessionKey, result: { userId: profile.id } });
      })
      .catch(() => {
        if (active) setSession({ key: sessionKey, result: "unavailable" });
      });

    return () => {
      active = false;
    };
  }, [nextPath, router, sessionKey]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      setAuthCacheSnapshot(null);
      setSession(null);
      toast("You have been signed out.");
      router.replace(ROUTES.login);
    } catch {
      toast("Could not sign out. Please try again.");
      setSigningOut(false);
    }
  };

  if (!user || denied) {
    return (
      <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
        <SkipToMain />
        <Navbar brandHref={ROUTES.dashboard} links={[]} authReady={false} />
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className={
            mainClassName
              ? `app-main-offset flex-1 ${mainClassName}`
              : "app-main-offset flex-1"
          }
          aria-label={mainLabel}
          aria-busy={result === null}
        >
          <div className="app-container py-10">
            {denied ? (
              <EmptyState
                title="This page isn’t available to your role"
                description="Return to your dashboard to continue in your workspace."
                action={<ButtonLink href={ROUTES.dashboard}>Go to dashboard</ButtonLink>}
              />
            ) : result === "unavailable" ? (
              <EmptyState
                title="We couldn’t check your session"
                description="Try again to reopen this page without signing in again."
                action={<Button onClick={() => retry((value) => value + 1)}>Try again</Button>}
              />
            ) : (
              <div className="grid gap-4">
                <SkeletonLine variant="short" />
                <SkeletonBlock className="skeleton-block-md" />
              </div>
            )}
          </div>
        </main>
        <AppFooter />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
      <SkipToMain />
      <Navbar
        brandHref={ROUTES.dashboard}
        links={getNavLinksForRole(user.role, pathname)}
        user={user}
        authReady
        signingOut={signingOut}
        onSignOut={handleSignOut}
      />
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
        {children(user)}
      </main>
      <AppFooter role={user.role} />
    </div>
  );
}
