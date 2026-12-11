"use client";

import { useEffect, useState } from "react";
import { readUiState, writeUiState } from "./session-cache";

export function usePersistedState<T>(
  key: string | undefined,
  initialValue: T,
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    if (key) {
      return readUiState(key, initialValue);
    }
    return initialValue;
  });

  useEffect(() => {
    if (key) {
      writeUiState(key, value);
    }
  }, [key, value]);

  return [value, setValue];
}
