"use client";

import { CloseIcon } from "./Icons";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { supportsPopover } from "@/lib/css-features";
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

interface ToastBannerProps {
  item: ToastItem;
  onDismiss: (id: number) => void;
}

function ToastBanner({
  item,
  onDismiss,
}: ToastBannerProps) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (paused) {
      return;
    }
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
        <CloseIcon />
      </button>
    </div>
  );
}

interface ToastProviderProps {
  children: ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const stackRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack || !supportsPopover()) {
      return;
    }
    if (items.length > 0) {
      if (!stack.matches(":popover-open")) {
        try {
          stack.showPopover();
        } catch {
        }
      }
    } else if (stack.matches(":popover-open")) {
      try {
        stack.hidePopover();
      } catch {
      }
    }
  }, [items.length]);

  const dismiss = useCallback((id?: number) => {
    if (id === undefined) {
      setItems([]);
      return;
    }
    setItems((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    let defaultDuration: number = DESIGN_TOKENS.TOAST_DURATION_MS;
    if (options.onUndo) {
      defaultDuration = DESIGN_TOKENS.TOAST_UNDO_DURATION_MS;
    }
    const duration = options.duration ?? defaultDuration;

    const entry: ToastItem = {
      id: nextIdRef.current++,
      message,
      duration,
      undoLabel: options.undoLabel ?? "Undo",
      onUndo: options.onUndo,
    };

    setItems((prev) => {
      const next = [...prev, entry];
      if (next.length <= MAX_VISIBLE_TOASTS) {
        return next;
      }
      const evictIndex = next.findIndex((t) => !t.onUndo);
      let idx = 0;
      if (evictIndex >= 0) {
        idx = evictIndex;
      }
      return [...next.slice(0, idx), ...next.slice(idx + 1)];
    });
  }, []);

  useEffect(() => {
    if (items.length === 0) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      if (
        document.querySelector(
          "dialog[open], [popover]:popover-open:not(.toast-stack)",
        )
      ) {
        return;
      }
      setItems((prev) => prev.slice(0, -1));
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [items.length]);

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        ref={stackRef}
        popover="manual"
        className="toast-stack"
        aria-live="polite"
        aria-atomic="false"
      >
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
