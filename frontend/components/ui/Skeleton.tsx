import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SkeletonLineProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "full" | "short" | "title";
}

export function SkeletonLine({
  variant = "full",
  className,
  ...props
}: SkeletonLineProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "skeleton-line",
        variant === "short" && "is-short",
        variant === "title" && "is-title",
        className,
      )}
      {...props}
    />
  );
}

export function SkeletonBlock({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("skeleton-block", className)} {...props} />;
}

function SkeletonFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("skeleton-footer", className)} {...props}>
      {children}
    </div>
  );
}

interface SkeletonStageProps extends HTMLAttributes<HTMLDivElement> {
  /** When true, crossfades to the loaded children with 0px layout shift (`grid-area: 1 / 1`). */
  loaded: boolean;
  /** Skeleton placeholder layer (defaults to a standard 3-line + footer card skeleton). */
  skeleton?: ReactNode;
  loadingLabel?: string;
  children: ReactNode;
}

/**
 * Zero-CLS Skeleton Parity container stacking skeleton and loaded content in the
 * exact same `grid-area: 1 / 1` cell.
 */
function SkeletonStage({
  loaded,
  skeleton,
  loadingLabel = "Loading content",
  className,
  children,
  ...props
}: SkeletonStageProps) {
  return (
    <div
      data-loaded={loaded ? "true" : "false"}
      className={cn("skeleton-stage", className)}
      {...props}
    >
      <div
        className="skeleton-card is-skeleton-layer"
        role={!loaded ? "status" : undefined}
        aria-busy={!loaded ? "true" : undefined}
        aria-label={!loaded ? loadingLabel : undefined}
        aria-hidden={loaded ? "true" : undefined}
      >
        {skeleton ?? (
          <>
            <SkeletonLine variant="short" />
            <SkeletonLine variant="title" />
            <SkeletonLine />
            <SkeletonFooter>
              <SkeletonBlock />
              <SkeletonBlock />
            </SkeletonFooter>
          </>
        )}
      </div>

      <div
        className="skeleton-card is-loaded-layer"
        aria-hidden={!loaded ? "true" : undefined}
      >
        {children}
      </div>
    </div>
  );
}
