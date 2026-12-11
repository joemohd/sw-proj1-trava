"use client";

import { useEffect, useState } from "react";
import { readUiState, writeUiState } from "./session-cache";

/**
 * Drop-in replacement for `useState` that persists UI state (active tabs,
 * filters, draft form inputs) in `sessionStorage` for the current tab so
 * returning via Back/Forward restores the exact UI state.
 */
export function usePersistedState<T>(
  key: string | undefined,
  initialValue: T,
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => key ? readUiState(key, initialValue) : initialValue);

  useEffect(() => {
    if (key) writeUiState(key, value);
  }, [key, value]);

  return [value, setValue];
}
