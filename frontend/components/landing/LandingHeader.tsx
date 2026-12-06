"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getCurrentUser, logout, type UserProfile } from "@/lib/api";
import {
  Button,
  ButtonLink,
  Dialog,
  Wordmark,
  useToast,
} from "@/components/ui";
import { cn } from "@/lib/cn";

const NAV_ITEMS = [
  { label: "Flights", href: "/flights" },
  { label: "Hotels", href: "/hotels" },
  { label: "Itineraries", href: "/itineraries" },
  { label: "Journal", href: "/journal" },
] as const;

export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {
        // Stay in guest state if backend is unreachable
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
      setUser(null);
      setMenuOpen(false);
      toast("You have been signed out.");
    } catch {
      toast("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      <header className={cn("landing-header", scrolled && "is-scrolled")}>
        <div className="app-container landing-header-inner">
          <Link href="/" className="no-underline" aria-label="Trava home">
            <Wordmark showMark markSize={24} />
          </Link>

          <nav className="landing-nav-desktop" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="landing-nav-link"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="landing-header-actions">
            {!authReady ? (
              <div
                className="flex items-center gap-5 opacity-0 pointer-events-none select-none"
                aria-hidden="true"
              >
                <span className="landing-signin-link">Sign in</span>
                <span className="btn btn-primary btn-sm">Create account</span>
              </div>
            ) : user ? (
              <>
                <Link
                  href="/profile"
                  className="landing-username-link"
                  aria-label={`View profile for ${user.username}`}
                >
                  {user.username}
                </Link>
                <button
                  type="button"
                  className="landing-signout-btn"
                  disabled={signingOut}
                  onClick={handleSignOut}
                >
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="landing-signin-link">
                  Sign in
                </Link>
                <ButtonLink href="/register" variant="primary" size="sm">
                  Create account
                </ButtonLink>
              </>
            )}
          </div>

          <Button
            variant="icon"
            className="landing-menu-toggle"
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
        </div>
      </header>

      <Dialog
        open={menuOpen}
        onOpenChange={setMenuOpen}
        variant="drawer"
        title={
          <Link
            href="/"
            className="no-underline"
            aria-label="Trava home"
            onClick={() => setMenuOpen(false)}
          >
            <Wordmark showMark markSize={22} />
          </Link>
        }
        closeLabel="Close navigation menu"
        className="landing-mobile-drawer"
        footer={
          <div className="landing-drawer-actions">
            {user ? (
              <>
                <Link
                  href="/profile"
                  className="landing-drawer-username"
                  onClick={() => setMenuOpen(false)}
                >
                  {user.username}
                </Link>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={handleSignOut}
                  pendingLabel="Signing out…"
                >
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <ButtonLink
                  href="/register"
                  variant="primary"
                  fullWidth
                  onClick={() => setMenuOpen(false)}
                >
                  Create account
                </ButtonLink>
                <ButtonLink
                  href="/login"
                  variant="secondary"
                  fullWidth
                  onClick={() => setMenuOpen(false)}
                >
                  Sign in
                </ButtonLink>
              </>
            )}
          </div>
        }
      >
        <nav className="landing-mobile-nav" aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </Dialog>
    </>
  );
}
