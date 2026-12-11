"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Delay valid edits; submitting explicitly cancels the delay. */
export function useLiveSearch(liveHref: string | null) {
  const router = useRouter();
  const timer = useRef<number | undefined>(undefined);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!liveHref) return;
    timer.current = window.setTimeout(() => {
      startTransition(() => router.push(liveHref, { scroll: false }));
    }, 450);
    return () => window.clearTimeout(timer.current);
  }, [liveHref, router]);

  const submit = (href: string, scroll = false) => {
    window.clearTimeout(timer.current);
    startTransition(() => router.push(href, { scroll }));
  };

  return { isPending, submit };
}
