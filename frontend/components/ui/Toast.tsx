"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DESIGN_TOKENS } from "@/lib/design-tokens";

export interface ToastOptions {
  duration?: number;
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastState {
  message: string;
  visible: boolean;
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastContextValue {
  toast: (message: string, options?: ToastOptions) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Provides the single polite `aria-live="polite"` toast notification region
 * supporting both passive confirmations and timed Undo actions.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ToastState>({
    message: "",
    visible: false,
  });
  const timerRef = useRef<number | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setState((prev) => ({ ...prev, visible: false }));
  }, []);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    const duration =
      options.duration ??
      (options.onUndo
        ? DESIGN_TOKENS.TOAST_UNDO_DURATION_MS
        : DESIGN_TOKENS.TOAST_DURATION_MS);

    setState({
      message,
      visible: true,
      undoLabel: options.undoLabel ?? "Undo",
      onUndo: options.onUndo,
    });

    timerRef.current = window.setTimeout(() => {
      setState((prev) => ({ ...prev, visible: false }));
      timerRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        className="toast"
        role="status"
        aria-live="polite"
        data-visible={state.visible ? "true" : undefined}
      >
        <span>{state.message}</span>
        {state.onUndo && state.visible && (
          <button
            type="button"
            className="toast-undo-btn"
            onClick={() => {
              const fn = state.onUndo;
              dismiss();
              fn?.();
            }}
          >
            {state.undoLabel}
          </button>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
