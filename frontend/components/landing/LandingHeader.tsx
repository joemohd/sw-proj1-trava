"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getCurrentUser, logout } from "@/lib/api";
import { Navbar, useToast, type NavLinkItem, type NavbarUser } from "@/components/ui";
import {
  setAuthCacheSnapshot,
  useCachedAuthUser,
} from "@/lib/auth/session-store";
import { getNavLinksForRole, GUEST_NAV_ITEMS, ROUTES } from "@/lib/routes";

export function LandingHeader() {
  const router = useRouter();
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
        if (profile) {
          setAuthCacheSnapshot(profile);
          router.replace(ROUTES.dashboard);
          return;
        }
        setAuthCacheSnapshot(null);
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
  }, [router]);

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

  let navbarUser: NavbarUser | null = null;
  if (user) {
    navbarUser = {
      username: user.username,
      role: user.role,
      profileHref: ROUTES.profile,
    };
  }

  let navLinks: NavLinkItem[] = GUEST_NAV_ITEMS.map((item) => ({
    label: item.label,
    href: item.href,
    current: false,
  }));
  if (user) {
    navLinks = getNavLinksForRole(user.role, ROUTES.home);
  }

  return (
    <Navbar
      links={navLinks}
      user={navbarUser}
      authReady={authReady}
      signingOut={signingOut}
      onSignOut={handleSignOut}
      showGuestActions
    />
  );
}
