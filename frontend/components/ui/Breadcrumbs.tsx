import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  ariaLabel?: string;
  className?: string;
}

export function Breadcrumbs({
  items,
  ariaLabel = "Breadcrumb",
  className,
}: BreadcrumbsProps) {
  return (
    <nav className={cn("breadcrumbs", className)} aria-label={ariaLabel}>
      <ol>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          let ariaCurrent: "page" | undefined;
          if (isLast) {
            ariaCurrent = "page";
          }
          let content: ReactNode = item.label;
          if (!isLast && item.href) {
            content = <Link href={item.href}>{item.label}</Link>;
          }
          return (
            <li key={`${item.label}-${index}`} aria-current={ariaCurrent}>
              {content}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
