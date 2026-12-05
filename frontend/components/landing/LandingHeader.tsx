"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, ButtonLink, Dialog, Wordmark } from "@/components/ui";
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

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
            <Link href="/login" className="landing-signin-link">
              Sign in
            </Link>
            <ButtonLink href="/register" variant="primary" size="sm">
              Create account
            </ButtonLink>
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
