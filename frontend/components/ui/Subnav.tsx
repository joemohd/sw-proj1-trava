"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";

export interface SubnavItem {
  key: string;
  label: string;
  href?: string;
}

export interface SubnavProps {
  items: SubnavItem[];
  activeKey: string;
  onSelect?: (key: string) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Section-level horizontal subnavigation supporting both route links (`href`)
 * and in-page view switches (`onSelect`).
 */
export function Subnav({
  items,
  activeKey,
  onSelect,
  ariaLabel = "Section navigation",
  className,
}: SubnavProps) {
  return (
    <nav className={cn("section-subnav", className)} aria-label={ariaLabel}>
      {items.map((item) => {
        const isCurrent = item.key === activeKey;
        if (item.href && !onSelect) {
          return (
            <Link
              key={item.key}
              href={item.href}
              className="subnav-link"
              aria-current={isCurrent ? "page" : undefined}
            >
              {item.label}
            </Link>
          );
        }
        return (
          <button
            key={item.key}
            type="button"
            className="subnav-link"
            aria-current={isCurrent ? "true" : undefined}
            onClick={() => onSelect?.(item.key)}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
