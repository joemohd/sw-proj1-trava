"use client";

import { usePathname } from "next/navigation";
import {
  Suspense,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { MAIN_CONTENT_ID } from "@/components/layout/SkipToMain";
import { AUTH_ROUTES } from "@/lib/routes";

export interface PageTransitionProps {
  scope?: "root" | "panel";
  className?: string;
  children: ReactNode;
}

export function PageTransition({
  scope = "root",
  className,
  children,
}: PageTransitionProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={containerRef} className={className}>
      <Suspense fallback={null}>
        <RouteFade scope={scope} containerRef={containerRef} />
      </Suspense>
      {children}
    </div>
  );
}

export function MainContentTransition() {
  return (
    <Suspense fallback={null}>
      <RouteFade scope="root" />
    </Suspense>
  );
}

interface RouteFadeProps {
  scope: "root" | "panel";
  containerRef?: RefObject<HTMLDivElement | null>;
}

function RouteFade({
  scope,
  containerRef,
}: RouteFadeProps) {
  const pathname = usePathname();
  const prevPathRef = useRef(pathname);

  useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname;

    if (prev === pathname) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const bothAuth = AUTH_ROUTES.has(prev) && AUTH_ROUTES.has(pathname);
    if (scope === "root" && bothAuth) {
      return;
    }

    let el: HTMLElement | null = document.getElementById(MAIN_CONTENT_ID);
    if (containerRef) {
      el = containerRef.current;
    }
    if (!el || typeof el.animate !== "function") {
      return;
    }

    const styles = getComputedStyle(el);
    let durationToken = "--duration-page";
    if (scope === "panel") {
      durationToken = "--duration-slow";
    }
    const duration = styles.getPropertyValue(durationToken).trim();
    let unitMultiplier = 1000;
    if (duration.endsWith("ms")) {
      unitMultiplier = 1;
    }
    const milliseconds = Number.parseFloat(duration) * unitMultiplier;
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
      return;
    }

    const animation = el.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      {
        duration: milliseconds,
        easing: styles.getPropertyValue("--ease-calm").trim(),
      },
    );

    return () => animation.cancel();
  }, [pathname, scope, containerRef]);

  return null;
}
