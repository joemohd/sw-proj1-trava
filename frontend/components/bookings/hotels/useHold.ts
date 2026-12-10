import { useCallback, useEffect, useState } from "react";
import { holdSecondsLeft } from "@/lib/hotels/reservations";

interface Hold {
  deadline: string;
  /** Seconds left when the deadline was last read; HoldBanner counts down from here. */
  remaining: number;
}

function readHold(deadline: string | null | undefined): Hold | null {
  const remaining = holdSecondsLeft(deadline);
  return deadline && remaining !== null ? { deadline, remaining } : null;
}

/**
 * HTL-18: the 10-minute hold behind HoldBanner. Browsers slow timers in
 * background tabs, so the time left is re-read from the deadline whenever the
 * tab becomes visible again. The backend still decides whether a hold is valid.
 */
export function useHold(initialDeadline: string | null | undefined) {
  const [hold, setHold] = useState<Hold | null>(() => readHold(initialDeadline));
  const [expired, setExpired] = useState(hold?.remaining === 0);
  const deadline = hold?.deadline;

  /** Takes a deadline from a response; ignores null (older backends omit it). */
  const applyDeadline = useCallback((next: string | null | undefined) => {
    const read = readHold(next);
    if (!read) return;
    setHold((prev) => (prev?.deadline === read.deadline ? prev : read));
    if (read.remaining === 0) setExpired(true);
  }, []);

  const expire = useCallback(() => setExpired(true), []);

  useEffect(() => {
    if (!deadline) return;
    const resync = () => {
      if (document.visibilityState !== "visible") return;
      const read = readHold(deadline);
      setHold(read);
      if (read?.remaining === 0) setExpired(true);
    };
    document.addEventListener("visibilitychange", resync);
    return () => document.removeEventListener("visibilitychange", resync);
  }, [deadline]);

  return { remaining: hold?.remaining ?? null, expired, applyDeadline, expire };
}
