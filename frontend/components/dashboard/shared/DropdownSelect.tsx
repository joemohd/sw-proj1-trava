"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { CheckIcon, FormField, type SelectOption } from "@/components/ui";
import { cn } from "@/lib/cn";
import { supportsAnchoredPopover, toAnchorName } from "@/lib/css-features";

export interface DropdownSelectProps {
  id?: string;
  label?: string;
  ariaLabel?: string;
  hint?: string;
  error?: string;
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  align?: "start" | "end";
  className?: string;
  fieldClassName?: string;
}

const TYPEAHEAD_RESET_MS = 600;

export function DropdownSelect({
  id: providedId,
  label,
  ariaLabel,
  hint,
  error,
  options,
  value,
  onChange,
  placeholder = "Select an option",
  disabled = false,
  align = "start",
  className,
  fieldClassName,
}: DropdownSelectProps) {
  const generatedId = useId();
  const triggerId = providedId ?? generatedId;
  const listboxId = `${triggerId}-listbox`;
  const anchorStyle = { "--popover-anchor": toAnchorName("dd", triggerId) } as CSSProperties;
  let hintId: string | undefined;
  if (hint) {
    hintId = `${triggerId}-hint`;
  }
  const errorId = `${triggerId}-error`;

  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const wasOpenOnPointerDownRef = useRef(false);
  const typeaheadBufferRef = useRef("");
  const typeaheadTimeoutRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    return () => {
      if (typeaheadTimeoutRef.current !== null) {
        window.clearTimeout(typeaheadTimeoutRef.current);
      }
    };
  }, []);

  const getOptionButtons = useCallback(() => {
    if (!listRef.current) {
      return [];
    }
    return Array.from(
      listRef.current.querySelectorAll<HTMLButtonElement>(
        '[role="option"]:not(:disabled)',
      ),
    );
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setIsOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenu = useCallback(
    (focusSelected = false, focusValue?: string) => {
      if (disabled) {
        return;
      }
      setIsOpen(true);
      if (focusSelected || focusValue !== undefined) {
        window.requestAnimationFrame(() => {
          const items = getOptionButtons();
          if (focusValue !== undefined) {
            const matched = items.find(
              (el) => el.dataset.optionValue === focusValue,
            );
            if (matched) {
              matched.focus();
              return;
            }
          }
          const current = items.find(
            (el) => el.getAttribute("aria-selected") === "true",
          );
          (current ?? items[0])?.focus();
        });
      }
    },
    [disabled, getOptionButtons],
  );

  const advanceTypeahead = useCallback(
    (char: string): string => {
      const next = `${typeaheadBufferRef.current}${char.toLowerCase()}`;
      typeaheadBufferRef.current = next;
      if (typeaheadTimeoutRef.current !== null) {
        window.clearTimeout(typeaheadTimeoutRef.current);
      }
      typeaheadTimeoutRef.current = window.setTimeout(() => {
        typeaheadBufferRef.current = "";
        typeaheadTimeoutRef.current = null;
      }, TYPEAHEAD_RESET_MS);
      return next;
    },
    [],
  );

  const findTypeaheadMatch = useCallback(
    (
      candidates: readonly string[],
      query: string,
      singleChar: string,
      startIndex: number,
    ): number => {
      if (candidates.length === 0) {
        return -1;
      }
      for (let offset = 0; offset < candidates.length; offset += 1) {
        const idx = (startIndex + offset) % candidates.length;
        if (candidates[idx].trim().toLowerCase().startsWith(query)) {
          return idx;
        }
      }
      if (query.length > 1) {
        const lowerChar = singleChar.toLowerCase();
        for (let offset = 1; offset <= candidates.length; offset += 1) {
          const idx = (startIndex + offset) % candidates.length;
          if (candidates[idx].trim().toLowerCase().startsWith(lowerChar)) {
            typeaheadBufferRef.current = lowerChar;
            return idx;
          }
        }
      }
      return -1;
    },
    [],
  );

  const nativePopover = isOpen && supportsAnchoredPopover();

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!isOpen || !list || !nativePopover) {
      return;
    }
    try {
      list.showPopover();
    } catch {
    }
  }, [isOpen, nativePopover]);

  useEffect(() => {
    if (!isOpen || nativePopover) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (
        anchorRef.current &&
        !anchorRef.current.contains(event.target as Node)
      ) {
        closeMenu(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [closeMenu, isOpen, nativePopover]);

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      openMenu(true);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    } else if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const enabledOptions = options.filter((opt) => !opt.disabled);
      if (enabledOptions.length === 0) {
        return;
      }
      const query = advanceTypeahead(event.key);
      const currentIdx = enabledOptions.findIndex((opt) => opt.value === value);
      let startIdx = 0;
      if (currentIdx >= 0 && query.length === 1) {
        startIdx = (currentIdx + 1) % enabledOptions.length;
      } else if (currentIdx >= 0) {
        startIdx = currentIdx;
      }
      const matchIdx = findTypeaheadMatch(
        enabledOptions.map((opt) => opt.label),
        query,
        event.key,
        startIdx,
      );
      if (matchIdx >= 0) {
        event.preventDefault();
        openMenu(true, enabledOptions[matchIdx].value);
      }
    }
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const items = getOptionButtons();
    if (items.length === 0) {
      return;
    }
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    } else if (event.key === "Tab") {
      closeMenu(false);
    } else if (
      event.key.length === 1 &&
      event.key !== " " &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      const query = advanceTypeahead(event.key);
      let startIdx = 0;
      if (idx >= 0 && query.length === 1) {
        startIdx = (idx + 1) % items.length;
      } else if (idx >= 0) {
        startIdx = idx;
      }
      const matchIdx = findTypeaheadMatch(
        items.map((el) => el.textContent ?? ""),
        query,
        event.key,
        startIdx,
      );
      if (matchIdx >= 0) {
        event.preventDefault();
        items[matchIdx]?.focus();
      }
    }
  };

  let activeErrorId: string | undefined;
  if (error) {
    activeErrorId = errorId;
  }
  const describedBy = cn(hintId, activeErrorId) || undefined;

  let triggerLabel = placeholder;
  if (selectedOption) {
    triggerLabel = selectedOption.label;
  }

  let popoverAttr: "auto" | undefined;
  if (nativePopover) {
    popoverAttr = "auto";
  }

  const listboxLabel = ariaLabel ?? label ?? placeholder;

  let listContent: ReactNode;
  if (options.length === 0) {
    listContent = (
      <li className="px-4 py-3 text-xs text-text-muted">
        No options available
      </li>
    );
  } else {
    listContent = options.map((opt) => {
      const isSelected = opt.value === value;
      return (
        <li key={opt.value} role="none">
          <button
            type="button"
            role="option"
            data-option-value={opt.value}
            aria-selected={isSelected}
            disabled={opt.disabled}
            className="popover-menu-item role-dropdown-item"
            onClick={() => {
              onChange(opt.value);
              closeMenu(true);
            }}
          >
            <span className="truncate">{opt.label}</span>
            {isSelected && <CheckIcon size={14} />}
          </button>
        </li>
      );
    });
  }

  const control = (
    <div ref={anchorRef} className={cn("role-dropdown-anchor", className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        style={anchorStyle}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-describedby={describedBy}
        onPointerDown={() => {
          wasOpenOnPointerDownRef.current = isOpen;
        }}
        onClick={() => {
          if (wasOpenOnPointerDownRef.current) {
            wasOpenOnPointerDownRef.current = false;
            closeMenu(false);
            return;
          }
          if (isOpen) {
            closeMenu(false);
          } else {
            openMenu(true);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "input role-dropdown-trigger",
          !selectedOption && "is-placeholder",
          error && "is-invalid",
        )}
      >
        <span className="truncate">
          {triggerLabel}
        </span>
        <span className="role-dropdown-chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      {isOpen && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={listboxLabel}
          data-open="true"
          popover={popoverAttr}
          style={anchorStyle}
          onToggle={(event) => {
            if ((event.nativeEvent as ToggleEvent).newState === "closed") {
              setIsOpen(false);
            }
          }}
          onKeyDown={handleListKeyDown}
          className={cn(
            "ui-popover-menu role-dropdown-menu",
            align === "end" && "is-align-end",
          )}
        >
          {listContent}
        </ul>
      )}
    </div>
  );

  if (!label) {
    return control;
  }

  return (
    <FormField
      label={label}
      htmlFor={triggerId}
      hint={hint}
      hintId={hintId}
      error={error}
      errorId={errorId}
      className={fieldClassName}
    >
      {control}
    </FormField>
  );
}
