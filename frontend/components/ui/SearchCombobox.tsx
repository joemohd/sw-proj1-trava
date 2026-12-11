"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import type { SearchSuggestion } from "@/lib/search-suggestions";
import { FormField } from "./FormField";

export interface SearchComboboxProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onSelectSuggestion?: (suggestion: SearchSuggestion) => void;
  /** Called to load suggestions for the current query. */
  loadSuggestions: (
    query: string,
    signal: AbortSignal,
  ) => Promise<SearchSuggestion[]>;
  /** Optional synchronous cache lookup for instant (<10ms) suggestions before debounce. */
  getInstantSuggestions?: (query: string) => SearchSuggestion[];
  /** Optional recent suggestions prepended when the input is empty. */
  recentSuggestions?: SearchSuggestion[];
  placeholder?: string;
  error?: string;
  /** The form accepts a suggestion, not arbitrary text. */
  requireSelection?: boolean;
  debounceMs?: number;
  className?: string;
  fieldClassName?: string;
}

function highlightMatch(text: string, query: string): ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const idx = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <strong className="combobox-match">
        {text.slice(idx, idx + trimmed.length)}
      </strong>
      {text.slice(idx + trimmed.length)}
    </>
  );
}

/**
 * Accessible typeahead combobox (`role="combobox"` + `role="listbox"`) with:
 * - Instant cached matches + debounced async lookup (Doherty Threshold <400ms)
 * - Empty-focus recent/curated suggestions (Nielsen #6)
 * - Substring match highlighting (Gestalt Figure-Ground)
 * - Keyboard navigation (ArrowUp/Down, Home/End, Enter, Escape)
 * - Zero-result recovery copy (Nielsen #9, Postel's Law)
 */
export function SearchCombobox({
  label,
  value,
  onValueChange,
  onSelectSuggestion,
  loadSuggestions,
  getInstantSuggestions,
  recentSuggestions = [],
  placeholder,
  error,
  requireSelection = false,
  debounceMs = 180,
  className,
  fieldClassName,
}: SearchComboboxProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Merge recent searches when input is empty (deduplicated against remote suggestions)
  const displayedSuggestions: SearchSuggestion[] = (() => {
    if (!value.trim() && recentSuggestions.length > 0) {
      const recentVals = new Set(
        recentSuggestions.map((r) => r.value.trim().toLowerCase()),
      );
      const rest = suggestions.filter(
        (s) => !recentVals.has(s.value.trim().toLowerCase()),
      );
      return [...recentSuggestions, ...rest].slice(0, 7);
    }
    return suggestions;
  })();

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    const hasInstant = (getInstantSuggestions?.(value).length ?? 0) > 0;

    // Delay loading indicator slightly so fast (<250ms) cached responses never flash
    let loadingTimer: number | null = null;
    const fetchTimer = window.setTimeout(() => {
      if (!hasInstant) {
        loadingTimer = window.setTimeout(() => {
          if (!controller.signal.aborted) setLoading(true);
        }, 220);
      }

      loadSuggestions(value, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) return;
          setSuggestions(items);
          setHasLoaded(true);
          setLoading(false);
          setActiveIndex(-1);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setLoading(false);
          setHasLoaded(true);
        })
        .finally(() => {
          if (loadingTimer !== null) window.clearTimeout(loadingTimer);
        });
    }, value.trim() ? debounceMs : 0);

    return () => {
      controller.abort();
      window.clearTimeout(fetchTimer);
      if (loadingTimer !== null) window.clearTimeout(loadingTimer);
    };
  }, [debounceMs, getInstantSuggestions, loadSuggestions, open, value]);

  // Dismiss on outside pointerdown
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const handleSelect = (item: SearchSuggestion) => {
    onValueChange(item.value);
    onSelectSuggestion?.(item);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (displayedSuggestions.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % displayedSuggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (displayedSuggestions.length === 0) return;
      setActiveIndex(
        (prev) =>
          (prev - 1 + displayedSuggestions.length) % displayedSuggestions.length,
      );
    } else if (event.key === "Home" && displayedSuggestions.length > 0) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && displayedSuggestions.length > 0) {
      event.preventDefault();
      setActiveIndex(displayedSuggestions.length - 1);
    } else if (event.key === "Enter" && activeIndex >= 0) {
      const selected = displayedSuggestions[activeIndex];
      if (selected) {
        event.preventDefault();
        handleSelect(selected);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  const activeOptionId =
    activeIndex >= 0 && displayedSuggestions[activeIndex]
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div ref={containerRef} className={cn("combobox-root", fieldClassName)}>
      <FormField label={label} htmlFor={inputId} error={error} errorId={`${inputId}-error`}>
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            const instant = getInstantSuggestions?.(value) ?? [];
            if (instant.length > 0) {
              setSuggestions(instant);
              setHasLoaded(true);
            }
            setOpen(true);
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            onValueChange(nextVal);
            const instant = getInstantSuggestions?.(nextVal) ?? [];
            if (instant.length > 0) {
              setSuggestions(instant);
              setHasLoaded(true);
            }
            if (!open) setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className={cn("input", error && "is-invalid", className)}
        />
      </FormField>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="combobox-popover"
        >
          {loading && displayedSuggestions.length === 0 ? (
            <div className="combobox-empty">Searching…</div>
          ) : displayedSuggestions.length === 0 && hasLoaded ? (
            <div className="combobox-empty">
              {value.trim()
                ? `No matches for "${value.trim()}". ${requireSelection ? "Try another name or code." : "Press Enter to search anyway."}`
                : "Start typing to see suggestions."}
            </div>
          ) : (
            displayedSuggestions.map((item, index) => {
              const showGroupHeader =
                index === 0 ||
                displayedSuggestions[index - 1]?.group !== item.group;
              const isActive = index === activeIndex;

              return (
                <div key={item.id}>
                  {showGroupHeader && (
                    <div className="combobox-group" aria-hidden="true">
                      {item.group}
                    </div>
                  )}
                  <button
                    id={`${listboxId}-opt-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    className={cn("combobox-option", isActive && "is-active")}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(e) => {
                      // Keep focus from blurring before click fires
                      e.preventDefault();
                      handleSelect(item);
                    }}
                  >
                    {item.code && (
                      <span className="combobox-code">{item.code}</span>
                    )}
                    <span className="combobox-option-text">
                      <span className="combobox-option-label">
                        {highlightMatch(item.label, value)}
                      </span>
                      {item.sublabel && (
                        <span className="combobox-option-sublabel">
                          {highlightMatch(item.sublabel, value)}
                        </span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
