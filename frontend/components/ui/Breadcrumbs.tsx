import Link from "next/link";
import { cn } from "@/lib/cn";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  ariaLabel?: string;
  className?: string;
}

/**
 * Semantic breadcrumb trail marking the terminal item with `aria-current="page"`.
 */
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
          return (
            <li key={`${item.label}-${index}`} aria-current={isLast ? "page" : undefined}>
              {!isLast && item.href ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                item.label
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
