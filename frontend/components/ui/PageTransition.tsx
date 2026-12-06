"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

const AUTH_ROUTES = new Set(["/login", "/register", "/verify-email"]);

export interface PageTransitionProps {
  /** `"root"` fades full page switches (skipping auth-to-auth); `"panel"` fades inner panel switches. */
  scope?: "root" | "panel";
  className?: string;
  children: ReactNode;
}

/**
 * Lightweight GPU-composited opacity fade on route changes.
 * Avoids full-viewport ViewTransition bitmap captures and keeps persistent
 * layouts (like AuthLayout's frosted backdrop) mounted without flickering.
 */
export function PageTransition({
  scope = "root",
  className,
  children,
}: PageTransitionProps) {
  const pathname = usePathname();
  const prevPathRef = useRef(pathname);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname;

    if (prev === pathname) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const bothAuth = AUTH_ROUTES.has(prev) && AUTH_ROUTES.has(pathname);
    if (scope === "root" && bothAuth) return;

    const el = containerRef.current;
    if (!el || typeof el.animate !== "function") return;

    const animation = el.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      {
        duration: scope === "panel" ? 280 : 320,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );

    return () => animation.cancel();
  }, [pathname, scope]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
