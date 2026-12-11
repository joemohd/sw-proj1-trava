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

interface VerifiedSessionResult {
  userId: string;
}

interface AuthSessionState {
  key: string;
  result: VerifiedSessionResult | "unavailable";
}

export interface AuthenticatedShellProps {
  allowedRoles?: readonly UserRole[];
  mainLabel?: string;
  mainClassName?: string;
  loginNextPath?: string;
  children: (user: UserProfile) => ReactNode;
}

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
  const [session, setSession] = useState<AuthSessionState | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const allowedRolesKey = allowedRoles?.join("\0") ?? "";

  const nextPath = loginNextPath || pathname || ROUTES.dashboard;
  const sessionKey = JSON.stringify([pathname, nextPath, allowedRolesKey, attempt]);
  let result: VerifiedSessionResult | "unavailable" | null;
  if (session?.key === sessionKey) {
    result = session.result;
  } else {
    result = null;
  }
  let user: UserProfile | null;
  if (result && result !== "unavailable" && result.userId === cachedUser?.id) {
    user = cachedUser;
  } else {
    user = null;
  }
  const denied = user && allowedRoles && !allowedRoles.includes(user.role);

  let resolvedMainClassName: string;
  if (mainClassName) {
    resolvedMainClassName = `app-main-offset flex-1 ${mainClassName}`;
  } else {
    resolvedMainClassName = "app-main-offset flex-1";
  }

  useEffect(() => {
    let active = true;
    const loginTarget = loginWithNext(
      loginNextPath || (pathname ? `${pathname}${window.location.search}` : ROUTES.dashboard),
    );

    getCurrentUser()
      .then((profile) => {
        if (!active) {
          return;
        }
        if (!profile) {
          setAuthCacheSnapshot(null);
          router.replace(loginTarget);
          return;
        }
        setAuthCacheSnapshot(profile);
        setSession({ key: sessionKey, result: { userId: profile.id } });
      })
      .catch(() => {
        if (active) {
          setSession({ key: sessionKey, result: "unavailable" });
        }
      });

    return () => {
      active = false;
    };
  }, [loginNextPath, pathname, router, sessionKey]);

  const handleSignOut = async () => {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await logout();
      setAuthCacheSnapshot(null);
      setSession(null);
      toast("You have been signed out");
      router.replace(ROUTES.login);
    } catch {
      toast("Could not sign out. Please try again.");
      setSigningOut(false);
    }
  };

  if (!user || denied) {
    let fallbackContent: ReactNode;
    if (denied) {
      fallbackContent = (
        <EmptyState
          as="h1"
          title="This page isn’t available to your role"
          description="Return to your dashboard to continue in your workspace."
          action={<ButtonLink href={ROUTES.dashboard}>Go to dashboard</ButtonLink>}
        />
      );
    } else if (result === "unavailable") {
      fallbackContent = (
        <EmptyState
          as="h1"
          title="We couldn’t check your session"
          description="Your destination is unchanged. Try again when your connection is available."
          action={<Button onClick={() => retry((value) => value + 1)}>Try again</Button>}
        />
      );
    } else {
      fallbackContent = (
        <div className="grid gap-4">
          <SkeletonLine variant="short" />
          <SkeletonBlock className="skeleton-block-md" />
        </div>
      );
    }
    return (
      <div className="flex min-h-dvh flex-col bg-bg-primary text-text-primary">
        <SkipToMain />
        <Navbar brandHref={ROUTES.dashboard} links={[]} authReady={false} />
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className={resolvedMainClassName}
          aria-label={mainLabel}
          aria-busy={result === null}
        >
          <div className="app-container py-10">
            {fallbackContent}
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
        user={{ username: user.username, role: user.role, profileHref: ROUTES.profile }}
        authReady
        signingOut={signingOut}
        onSignOut={handleSignOut}
      />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={resolvedMainClassName}
        aria-label={mainLabel}
      >
        {children(user)}
      </main>
      <AppFooter role={user.role} />
    </div>
  );
}
