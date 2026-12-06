"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/cn";
import type { ButtonSize, ButtonVariant } from "./Button";

export type PopoverMenuEntry =
  | {
      type?: "item";
      id: string;
      label: ReactNode;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      type: "divider";
      id: string;
    };

export interface PopoverMenuProps {
  /** Trigger button label or content. */
  triggerLabel: ReactNode;
  triggerVariant?: Exclude<ButtonVariant, "icon">;
  triggerSize?: ButtonSize;
  triggerClassName?: string;
  items: PopoverMenuEntry[];
  align?: "start" | "end";
  className?: string;
}

const TRIGGER_VARIANT_CLASS: Record<Exclude<ButtonVariant, "icon">, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  ghost: "btn-ghost",
  destructive: "btn-destructive",
};

/**
 * Accessible anchored popover menu (`role="menu"`) with ArrowUp/ArrowDown/Home/End/Escape
 * keyboard navigation, outside-click dismissal, and focus restoration.
 */
export function PopoverMenu({
  triggerLabel,
  triggerVariant = "ghost",
  triggerSize = "md",
  triggerClassName,
  items,
  align = "start",
  className,
}: PopoverMenuProps) {
  const triggerId = useId();
  const menuId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const [isOpen, setIsOpen] = useState(false);

  const getMenuItems = useCallback(() => {
    if (!menuRef.current) return [];
    return Array.from(
      menuRef.current.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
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
    (focusFirst = false) => {
      setIsOpen(true);
      if (focusFirst) {
        window.requestAnimationFrame(() => {
          getMenuItems()[0]?.focus();
        });
      }
    },
    [getMenuItems],
  );

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(event.target as Node)) {
        closeMenu(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [closeMenu, isOpen]);

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openMenu(true);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      closeMenu(true);
    }
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const menuItems = getMenuItems();
    if (menuItems.length === 0) return;

    const activeIndex = menuItems.indexOf(
      document.activeElement as HTMLButtonElement,
    );

    if (event.key === "ArrowDown") {
      event.preventDefault();
      menuItems[(activeIndex + 1) % menuItems.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      menuItems[(activeIndex - 1 + menuItems.length) % menuItems.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      menuItems[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      menuItems[menuItems.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
    } else if (event.key === "Tab") {
      closeMenu(false);
    }
  };

  return (
    <div ref={anchorRef} className={cn("popover-anchor", className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => (isOpen ? closeMenu(false) : openMenu(false))}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "btn",
          TRIGGER_VARIANT_CLASS[triggerVariant],
          triggerSize === "sm" && "btn-sm",
          triggerClassName,
        )}
      >
        {triggerLabel}
      </button>

      {isOpen && (
        <ul
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-labelledby={triggerId}
          data-open="true"
          onKeyDown={handleMenuKeyDown}
          className={cn("ui-popover-menu", align === "end" && "is-align-end")}
        >
          {items.map((entry) => {
            if (entry.type === "divider") {
              return (
                <li
                  key={entry.id}
                  role="separator"
                  className="popover-menu-divider"
                />
              );
            }
            return (
              <li key={entry.id} role="none">
                <button
                  type="button"
                  role="menuitem"
                  disabled={entry.disabled}
                  className={cn(
                    "popover-menu-item",
                    entry.danger && "is-danger",
                  )}
                  onClick={() => {
                    closeMenu(true);
                    entry.onSelect();
                  }}
                >
                  {entry.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
