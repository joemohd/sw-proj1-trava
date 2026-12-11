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
  canGoBack: boolean;
  previousRoute: string | null;
  goBack: (fallbackHref?: string) => void;
}

const NavigationHistoryContext =
  createContext<NavigationHistoryContextValue | null>(null);

function getCurrentRouteKey(pathname: string): string {
  if (typeof window === "undefined") {
    return pathname;
  }
  return `${pathname}${window.location.search}`;
}

function readHistoryStack(): string[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
    return [];
  } catch {
    return [];
  }
}

function writeHistoryStack(stack: string[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(stack.slice(-MAX_HISTORY_ENTRIES)),
    );
  } catch {
  }
}

function readScrollMap(): Record<string, number> {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, number>;
    }
    return {};
  } catch {
    return {};
  }
}

function writeScrollPosition(routeKey: string, y: number): void {
  if (typeof window === "undefined") {
    return;
  }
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
  }
}

function readScrollPosition(routeKey: string): number | null {
  const map = readScrollMap();
  const value = map[routeKey];
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return null;
}

interface NavState {
  canGoBack: boolean;
  previousRoute: string | null;
}

interface RouteTransitionTrackerProps {
  stackRef: RefObject<string[]>;
  currentKeyRef: RefObject<string>;
  isPopNavRef: RefObject<boolean>;
  initialMountRef: RefObject<boolean>;
  isRestoringScrollRef: RefObject<boolean>;
  setNavState: (state: NavState) => void;
}

function RouteTransitionTracker({
  stackRef,
  currentKeyRef,
  isPopNavRef,
  initialMountRef,
  isRestoringScrollRef,
  setNavState,
}: RouteTransitionTrackerProps) {
  const pathname = usePathname();

  useEffect(() => {
    const routeKey = getCurrentRouteKey(pathname);
    const isInitialHardBackForward =
      initialMountRef.current && isHardBackForwardNavigation();
    initialMountRef.current = false;

    const wasPop = isPopNavRef.current || isInitialHardBackForward;
    isPopNavRef.current = false;

    let stack: string[];
    if (stackRef.current.length > 0) {
      stack = [...stackRef.current];
    } else {
      stack = readHistoryStack();
    }

    if (wasPop && stack.length >= 2 && stack[stack.length - 2] === routeKey) {
      stack.pop();
    } else if (stack[stack.length - 1] !== routeKey) {
      stack.push(routeKey);
    }

    stackRef.current = stack;
    currentKeyRef.current = routeKey;
    writeHistoryStack(stack);

    let previousRoute: string | null = null;
    if (stack.length >= 2) {
      previousRoute = stack[stack.length - 2] ?? null;
    }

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

    let cancelled = false;
    isRestoringScrollRef.current = true;
    const deadline = Date.now() + SCROLL_RESTORE_TIMEOUT_MS;

    const finishRestore = () => {
      cancelled = true;
      isRestoringScrollRef.current = false;
    };

    const tryRestore = () => {
      if (cancelled) {
        return;
      }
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

function isHardBackForwardNavigation(): boolean {
  if (typeof window === "undefined" || typeof performance === "undefined") {
    return false;
  }
  const entries = performance.getEntriesByType("navigation");
  const nav = entries[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "back_forward";
}

interface NavigationHistoryProviderProps {
  children: ReactNode;
}

export function NavigationHistoryProvider({
  children,
}: NavigationHistoryProviderProps) {
  const router = useRouter();

  const stackRef = useRef<string[]>([]);
  const currentKeyRef = useRef<string>("");
  const isPopNavRef = useRef(false);
  const initialMountRef = useRef(true);
  const isRestoringScrollRef = useRef(false);

  const [navState, setNavState] = useState<NavState>({
    canGoBack: false,
    previousRoute: null,
  });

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

  useEffect(() => {
    let timer: number | null = null;

    const persistNow = () => {
      if (isRestoringScrollRef.current) {
        return;
      }
      writeScrollPosition(currentKeyRef.current, window.scrollY);
    };

    const handleScroll = () => {
      if (isRestoringScrollRef.current) {
        return;
      }
      if (timer !== null) {
        return;
      }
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
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  const goBack = useCallback(
    (fallbackHref: string = ROUTES.home) => {
      let stack: string[];
      if (stackRef.current.length > 0) {
        stack = stackRef.current;
      } else {
        stack = readHistoryStack();
      }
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
