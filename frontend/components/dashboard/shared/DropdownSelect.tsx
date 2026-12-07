"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { CheckIcon, FormField, type SelectOption } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface DropdownSelectProps {
  id?: string;
  label?: string;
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

/**
 * Trava-branded editorial dropdown select replacing native OS `<select>` menus.
 * Built on canonical `.input`, `.ui-popover-menu`, and `.popover-menu-item` styles
 * with full keyboard navigation (`ArrowUp/Down/Home/End/Enter/Escape`).
 */
export function DropdownSelect({
  id: providedId,
  label,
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
  const hintId = hint ? `${triggerId}-hint` : undefined;
  const errorId = `${triggerId}-error`;

  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const [isOpen, setIsOpen] = useState(false);

  const selectedOption = options.find((opt) => opt.value === value);

  const getOptionButtons = useCallback(() => {
    if (!listRef.current) return [];
    return Array.from(
      listRef.current.querySelectorAll<HTMLButtonElement>(
        '[role="option"]:not(:disabled)',
      ),
    );
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setIsOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = useCallback(
    (focusSelected = false) => {
      if (disabled) return;
      setIsOpen(true);
      if (focusSelected) {
        window.requestAnimationFrame(() => {
          const items = getOptionButtons();
          const current = items.find(
            (el) => el.getAttribute("aria-selected") === "true",
          );
          (current ?? items[0])?.focus();
        });
      }
    },
    [disabled, getOptionButtons],
  );

  useEffect(() => {
    if (!isOpen) return;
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
  }, [closeMenu, isOpen]);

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
      closeMenu(true);
    }
  };

  const handleListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const items = getOptionButtons();
    if (items.length === 0) return;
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
      closeMenu(true);
    } else if (event.key === "Tab") {
      closeMenu(false);
    }
  };

  const describedBy =
    cn(hintId, error ? errorId : undefined) || undefined;

  const control = (
    <div ref={anchorRef} className={cn("role-dropdown-anchor", className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-describedby={describedBy}
        onClick={() => (isOpen ? closeMenu(false) : openMenu(true))}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "input role-dropdown-trigger",
          !selectedOption && "is-placeholder",
          error && "is-invalid",
        )}
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : placeholder}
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
          aria-labelledby={triggerId}
          data-open="true"
          onKeyDown={handleListKeyDown}
          className={cn(
            "ui-popover-menu role-dropdown-menu",
            align === "end" && "is-align-end",
          )}
        >
          {options.length === 0 ? (
            <li className="px-4 py-3 text-xs text-text-muted">
              No options available
            </li>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value} role="none">
                  <button
                    type="button"
                    role="option"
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
            })
          )}
        </ul>
      )}
    </div>
  );

  if (!label) return control;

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
