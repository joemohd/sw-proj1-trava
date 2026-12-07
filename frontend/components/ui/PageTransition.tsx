"use client";

import { usePathname } from "next/navigation";
import {
  Suspense,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { AUTH_ROUTES } from "@/lib/routes";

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
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={containerRef} className={className}>
      {/* usePathname() is request data under cacheComponents; reading it inside
          Suspense keeps dynamic routes (e.g. /journal/[id]) prerenderable. */}
      <Suspense fallback={null}>
        <RouteFade scope={scope} containerRef={containerRef} />
      </Suspense>
      {children}
    </div>
  );
}

/** Renders nothing; fades `containerRef` in whenever the pathname changes. */
function RouteFade({
  scope,
  containerRef,
}: {
  scope: "root" | "panel";
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  const pathname = usePathname();
  const prevPathRef = useRef(pathname);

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
        duration:
          scope === "panel"
            ? DESIGN_TOKENS.PANEL_TRANSITION_MS
            : DESIGN_TOKENS.PAGE_TRANSITION_MS,
        easing: DESIGN_TOKENS.EASE_CALM,
      },
    );

    return () => animation.cancel();
  }, [pathname, scope, containerRef]);

  return null;
}
