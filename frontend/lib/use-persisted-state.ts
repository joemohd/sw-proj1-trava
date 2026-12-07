"use client";

import { useCallback, useEffect, useState } from "react";
import { readUiState, writeUiState } from "./session-cache";

/**
 * Drop-in replacement for `useState` that persists UI state (active tabs,
 * filters, draft form inputs) in `sessionStorage` for the current tab so
 * returning via Back/Forward restores the exact UI state.
 */
export function usePersistedState<T>(
  key: string,
  initialValue: T,
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readUiState(key, initialValue));

  const setPersistedValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved =
          typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        writeUiState(key, resolved);
        return resolved;
      });
    },
    [key],
  );

  useEffect(() => {
    writeUiState(key, value);
  }, [key, value]);

  return [value, setPersistedValue];
}
