"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import { supportsAnchoredPopover, toAnchorName } from "@/lib/css-features";
import type { SearchSuggestion } from "@/lib/search-suggestions";
import { FormField } from "./FormField";

export interface SearchComboboxProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  onSelectSuggestion?: (suggestion: SearchSuggestion) => void;
  loadSuggestions: (
    query: string,
    signal: AbortSignal,
  ) => Promise<SearchSuggestion[]>;
  getInstantSuggestions?: (query: string) => SearchSuggestion[];
  recentSuggestions?: SearchSuggestion[];
  placeholder?: string;
  error?: string;
  requireSelection?: boolean;
  debounceMs?: number;
  className?: string;
  fieldClassName?: string;
}

function highlightMatch(text: string, query: string): ReactNode {
  const trimmed = query.trim();
  if (!trimmed) {
    return text;
  }
  const idx = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) {
    return text;
  }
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
    if (!open) {
      return;
    }

    const controller = new AbortController();
    const hasInstant = (getInstantSuggestions?.(value).length ?? 0) > 0;

    let delayMs = 0;
    if (value.trim()) {
      delayMs = debounceMs;
    }

    let loadingTimer: number | null = null;
    const fetchTimer = window.setTimeout(() => {
      if (!hasInstant) {
        loadingTimer = window.setTimeout(() => {
          if (!controller.signal.aborted) {
            setLoading(true);
          }
        }, 220);
      }

      loadSuggestions(value, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) {
            return;
          }
          setSuggestions(items);
          setHasLoaded(true);
          setLoading(false);
          setActiveIndex(-1);
        })
        .catch(() => {
          if (controller.signal.aborted) {
            return;
          }
          setLoading(false);
          setHasLoaded(true);
        })
        .finally(() => {
          if (loadingTimer !== null) {
            window.clearTimeout(loadingTimer);
          }
        });
    }, delayMs);

    return () => {
      controller.abort();
      window.clearTimeout(fetchTimer);
      if (loadingTimer !== null) {
        window.clearTimeout(loadingTimer);
      }
    };
  }, [debounceMs, getInstantSuggestions, loadSuggestions, open, value]);

  useEffect(() => {
    if (!open) {
      return;
    }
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
    if (!open) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (displayedSuggestions.length === 0) {
        return;
      }
      setActiveIndex((prev) => (prev + 1) % displayedSuggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (displayedSuggestions.length === 0) {
        return;
      }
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

  useEffect(() => {
    if (!open || activeIndex < 0) {
      return;
    }
    const activeEl = document.getElementById(`${listboxId}-opt-${activeIndex}`);
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, listboxId]);

  let activeOptionId: string | undefined;
  if (activeIndex >= 0 && displayedSuggestions[activeIndex]) {
    activeOptionId = `${listboxId}-opt-${activeIndex}`;
  }

  const listboxRef = useRef<HTMLDivElement>(null);
  const anchorStyle = { "--popover-anchor": toAnchorName("cb", inputId) } as CSSProperties;
  const nativePopover = open && supportsAnchoredPopover();

  useLayoutEffect(() => {
    const listbox = listboxRef.current;
    if (!open || !listbox || !nativePopover) {
      return;
    }
    try {
      listbox.showPopover();
    } catch {
    }
  }, [open, nativePopover]);

  let ariaInvalid: true | undefined;
  let ariaDescribedBy: string | undefined;
  if (error) {
    ariaInvalid = true;
    ariaDescribedBy = `${inputId}-error`;
  }

  let popoverMode: "manual" | undefined;
  if (nativePopover) {
    popoverMode = "manual";
  }

  let popoverContent: ReactNode;
  if (loading && displayedSuggestions.length === 0) {
    popoverContent = <div className="combobox-empty">Searching…</div>;
  } else if (displayedSuggestions.length === 0 && hasLoaded) {
    let emptyMessage = "Start typing to see suggestions.";
    if (value.trim()) {
      let guidance = "Press Enter to search anyway.";
      if (requireSelection) {
        guidance = "Try another name or code.";
      }
      emptyMessage = `No matches for "${value.trim()}". ${guidance}`;
    }
    popoverContent = <div className="combobox-empty">{emptyMessage}</div>;
  } else {
    popoverContent = displayedSuggestions.map((item, index) => {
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
          <div
            id={`${listboxId}-opt-${index}`}
            role="option"
            tabIndex={-1}
            aria-selected={isActive}
            className={cn("combobox-option", isActive && "is-active")}
            onMouseEnter={() => setActiveIndex(index)}
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={() => handleSelect(item)}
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
          </div>
        </div>
      );
    });
  }

  return (
    <div ref={containerRef} className={cn("combobox-root", fieldClassName)}>
      <FormField label={label} htmlFor={inputId} error={error} errorId={`${inputId}-error`}>
        <input
          ref={inputRef}
          id={inputId}
          style={anchorStyle}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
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
            if (!open) {
              setOpen(true);
            }
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className={cn("input combobox-input", error && "is-invalid", className)}
        />
      </FormField>

      <div className="visually-hidden" role="status" aria-live="polite">
        {open && loading && displayedSuggestions.length === 0 && "Searching…"}
        {open && !loading && hasLoaded && displayedSuggestions.length === 0 && "No matches found."}
        {open && !loading && displayedSuggestions.length > 0 && `${displayedSuggestions.length} suggestions available.`}
      </div>

      {open && (
        <div
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          popover={popoverMode}
          style={anchorStyle}
          className="combobox-popover"
        >
          {popoverContent}
        </div>
      )}
    </div>
  );
}
