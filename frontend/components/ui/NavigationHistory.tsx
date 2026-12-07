"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { ROUTES } from "@/lib/routes";

const HISTORY_STORAGE_KEY = "trava:nav-history:v1";
const SCROLL_STORAGE_KEY = "trava:nav-scroll:v1";
const MAX_HISTORY_ENTRIES = 50;
const MAX_SCROLL_ENTRIES = 50;
const SCROLL_RESTORE_TIMEOUT_MS = 1200;

interface NavigationHistoryContextValue {
  /** Whether there is a previous in-app Trava route to return to. */
  canGoBack: boolean;
  /** The previous in-app route (if any). */
  previousRoute: string | null;
  /**
   * Returns to the previous in-app page (syncing with browser history and
   * restoring scroll position), or falls back safely to `fallbackHref`.
   */
  goBack: (fallbackHref?: string) => void;
}

const NavigationHistoryContext =
  createContext<NavigationHistoryContextValue | null>(null);

function getCurrentRouteKey(pathname: string): string {
  if (typeof window === "undefined") return pathname;
  return `${pathname}${window.location.search}`;
}

function readHistoryStack(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeHistoryStack(stack: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(stack.slice(-MAX_HISTORY_ENTRIES)),
    );
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function readScrollMap(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, number>)
      : {};
  } catch {
    return {};
  }
}

function writeScrollPosition(routeKey: string, y: number): void {
  if (typeof window === "undefined") return;
  try {
    const map = readScrollMap();
    map[routeKey] = Math.max(0, Math.round(y));
    const keys = Object.keys(map);
    if (keys.length > MAX_SCROLL_ENTRIES) {
      for (const oldKey of keys.slice(0, keys.length - MAX_SCROLL_ENTRIES)) {
        delete map[oldKey];
      }
    }
    window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function readScrollPosition(routeKey: string): number | null {
  const map = readScrollMap();
  const value = map[routeKey];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

interface NavState {
  canGoBack: boolean;
  previousRoute: string | null;
}

/**
 * Renders nothing; tracks route transitions (history stack + scroll restore)
 * for NavigationHistoryProvider. Isolated so the pathname read can sit in Suspense.
 */
function RouteTransitionTracker({
  stackRef,
  currentKeyRef,
  isPopNavRef,
  initialMountRef,
  isRestoringScrollRef,
  setNavState,
}: {
  stackRef: RefObject<string[]>;
  currentKeyRef: RefObject<string>;
  isPopNavRef: RefObject<boolean>;
  initialMountRef: RefObject<boolean>;
  isRestoringScrollRef: RefObject<boolean>;
  setNavState: (state: NavState) => void;
}) {
  const pathname = usePathname();

  // Update history stack and restore scroll on route transitions
  useEffect(() => {
    const routeKey = getCurrentRouteKey(pathname);
    const isInitialHardBackForward =
      initialMountRef.current && isHardBackForwardNavigation();
    initialMountRef.current = false;

    const wasPop = isPopNavRef.current || isInitialHardBackForward;
    isPopNavRef.current = false;

    const stack =
      stackRef.current.length > 0 ? [...stackRef.current] : readHistoryStack();

    if (wasPop && stack.length >= 2 && stack[stack.length - 2] === routeKey) {
      stack.pop();
    } else if (stack[stack.length - 1] !== routeKey) {
      stack.push(routeKey);
    }

    stackRef.current = stack;
    currentKeyRef.current = routeKey;
    writeHistoryStack(stack);

    const previousRoute =
      stack.length >= 2 ? (stack[stack.length - 2] ?? null) : null;

    const stateTimer = window.setTimeout(() => {
      setNavState({
        canGoBack: previousRoute !== null,
        previousRoute,
      });
    }, 0);

    if (!wasPop) {
      return () => window.clearTimeout(stateTimer);
    }

    const savedY = readScrollPosition(routeKey);
    if (savedY === null || savedY <= 0) {
      return () => window.clearTimeout(stateTimer);
    }

    // Restore saved scroll position, retrying briefly as async content mounts
    let cancelled = false;
    isRestoringScrollRef.current = true;
    const deadline = Date.now() + SCROLL_RESTORE_TIMEOUT_MS;

    const finishRestore = () => {
      cancelled = true;
      isRestoringScrollRef.current = false;
    };

    const tryRestore = () => {
      if (cancelled) return;
      window.scrollTo({ top: savedY, behavior: "instant" });

      const reachedTarget = Math.abs(window.scrollY - savedY) <= 4;
      if (reachedTarget || Date.now() >= deadline) {
        finishRestore();
      }
    };

    window.addEventListener("wheel", finishRestore, { passive: true, once: true });
    window.addEventListener("touchstart", finishRestore, { passive: true, once: true });
    window.addEventListener("keydown", finishRestore, { once: true });

    const rafId = window.requestAnimationFrame(tryRestore);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && document.body) {
      observer = new ResizeObserver(() => {
        tryRestore();
      });
      observer.observe(document.body);
    }

    const timeoutId = window.setTimeout(() => {
      finishRestore();
      observer?.disconnect();
    }, SCROLL_RESTORE_TIMEOUT_MS);

    return () => {
      finishRestore();
      window.clearTimeout(stateTimer);
      window.clearTimeout(timeoutId);
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("wheel", finishRestore);
      window.removeEventListener("touchstart", finishRestore);
      window.removeEventListener("keydown", finishRestore);
    };
  }, [
    pathname,
    stackRef,
    currentKeyRef,
    isPopNavRef,
    initialMountRef,
    isRestoringScrollRef,
    setNavState,
  ]);

  return null;
}

/**
 * App-wide navigation history & scroll restoration provider.
 *
 * - Tracks visited in-app routes in `sessionStorage` so `<BackButton>` knows
 *   whether to call `router.back()` or fall back to a safe internal route.
 * - Saves and restores `window.scrollY` per route on both browser Back/Forward
 *   (`popstate`) and in-app `goBack()`, retrying briefly while async pages
 *   (like `AuthenticatedShell` + dashboard data) finish expanding height.
 */
function isHardBackForwardNavigation(): boolean {
  if (typeof window === "undefined" || typeof performance === "undefined") {
    return false;
  }
  const entries = performance.getEntriesByType("navigation");
  const nav = entries[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "back_forward";
}

export function NavigationHistoryProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();

  const stackRef = useRef<string[]>([]);
  // Set by RouteTransitionTracker on mount and on every route change
  const currentKeyRef = useRef<string>("");
  const isPopNavRef = useRef(false);
  const initialMountRef = useRef(true);
  const isRestoringScrollRef = useRef(false);

  const [navState, setNavState] = useState<NavState>({
    canGoBack: false,
    previousRoute: null,
  });

  // Detect browser Back/Forward navigations (soft popstate + bfcache pageshow)
  useEffect(() => {
    const handlePopState = () => {
      isPopNavRef.current = true;
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        isPopNavRef.current = true;
      }
    };
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  // Continuously persist scroll position for the active route (throttled)
  useEffect(() => {
    let timer: number | null = null;

    const persistNow = () => {
      if (isRestoringScrollRef.current) return;
      writeScrollPosition(currentKeyRef.current, window.scrollY);
    };

    const handleScroll = () => {
      if (isRestoringScrollRef.current) return;
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        persistNow();
      }, 120);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("pagehide", persistNow);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("pagehide", persistNow);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);


  const goBack = useCallback(
    (fallbackHref: string = ROUTES.home) => {
      const stack =
        stackRef.current.length > 0 ? stackRef.current : readHistoryStack();
      const hasInAppPrevious = stack.length >= 2 && window.history.length > 1;

      if (hasInAppPrevious) {
        isPopNavRef.current = true;
        router.back();
        return;
      }

      router.push(fallbackHref);
    },
    [router],
  );

  const value = useMemo<NavigationHistoryContextValue>(
    () => ({
      canGoBack: navState.canGoBack,
      previousRoute: navState.previousRoute,
      goBack,
    }),
    [goBack, navState.canGoBack, navState.previousRoute],
  );

  return (
    <NavigationHistoryContext.Provider value={value}>
      {/* usePathname() is request data under cacheComponents; reading it inside
          Suspense keeps dynamic routes (e.g. /journal/[id]) prerenderable. */}
      <Suspense fallback={null}>
        <RouteTransitionTracker
          stackRef={stackRef}
          currentKeyRef={currentKeyRef}
          isPopNavRef={isPopNavRef}
          initialMountRef={initialMountRef}
          isRestoringScrollRef={isRestoringScrollRef}
          setNavState={setNavState}
        />
      </Suspense>
      {children}
    </NavigationHistoryContext.Provider>
  );
}

export function useNavigationHistory(): NavigationHistoryContextValue {
  const ctx = useContext(NavigationHistoryContext);
  const router = useRouter();

  return useMemo(
    () =>
      ctx ?? {
        canGoBack: false,
        previousRoute: null,
        goBack: (fallbackHref: string = ROUTES.home) => {
          if (typeof window !== "undefined" && window.history.length > 1) {
            router.back();
          } else {
            router.push(fallbackHref);
          }
        },
      },
    [ctx, router],
  );
}
