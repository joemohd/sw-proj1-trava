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

interface ToastItem {
  id: number;
  message: string;
  duration: number;
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastContextValue {
  toast: (message: string, options?: ToastOptions) => void;
  dismiss: (id?: number) => void;
}

const MAX_VISIBLE_TOASTS = 3;

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastBanner({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, Math.max(200, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      if (startedAtRef.current !== null) {
        remainingRef.current = Math.max(
          0,
          remainingRef.current - (Date.now() - startedAtRef.current),
        );
        startedAtRef.current = null;
      }
    };
  }, [item.id, onDismiss, paused]);

  return (
    <div
      className="toast"
      role="status"
      data-visible="true"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <span className="toast-message">{item.message}</span>
      {item.onUndo && (
        <button
          type="button"
          className="toast-undo-btn"
          onClick={() => {
            const fn = item.onUndo;
            onDismiss(item.id);
            fn?.();
          }}
        >
          {item.undoLabel ?? "Undo"}
        </button>
      )}
      <button
        type="button"
        className="toast-dismiss-btn"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(item.id)}
      >
        ✕
      </button>
    </div>
  );
}

/**
 * Provides a polite `aria-live="polite"` toast notification stack supporting
 * queued passive confirmations, protected Undo actions, Escape/button dismissal,
 * and WCAG 2.2.1 hover/focus timer pausing.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);

  const dismiss = useCallback((id?: number) => {
    if (id === undefined) {
      setItems([]);
      return;
    }
    setItems((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    const duration =
      options.duration ??
      (options.onUndo
        ? DESIGN_TOKENS.TOAST_UNDO_DURATION_MS
        : DESIGN_TOKENS.TOAST_DURATION_MS);

    const entry: ToastItem = {
      id: nextIdRef.current++,
      message,
      duration,
      undoLabel: options.undoLabel ?? "Undo",
      onUndo: options.onUndo,
    };

    setItems((prev) => {
      const next = [...prev, entry];
      if (next.length <= MAX_VISIBLE_TOASTS) return next;
      // Drop the oldest non-undo toast first so active Undo actions are preserved
      const evictIndex = next.findIndex((t) => !t.onUndo);
      const idx = evictIndex >= 0 ? evictIndex : 0;
      return [...next.slice(0, idx), ...next.slice(idx + 1)];
    });
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setItems((prev) => prev.slice(0, -1));
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [items.length]);

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {items.map((item) => (
          <ToastBanner key={item.id} item={item} onDismiss={dismiss} />
        ))}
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
