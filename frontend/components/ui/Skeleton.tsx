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
  loaded: boolean;
  skeleton?: ReactNode;
  loadingLabel?: string;
  children: ReactNode;
}

function SkeletonStage({
  loaded,
  skeleton,
  loadingLabel = "Loading content",
  className,
  children,
  ...props
}: SkeletonStageProps) {
  let dataLoaded: "true" | "false" = "false";
  let skeletonRole: "status" | undefined = "status";
  let skeletonAriaBusy: "true" | undefined = "true";
  let skeletonAriaLabel: string | undefined = loadingLabel;
  let skeletonAriaHidden: "true" | undefined;
  let loadedAriaHidden: "true" | undefined = "true";

  if (loaded) {
    dataLoaded = "true";
    skeletonRole = undefined;
    skeletonAriaBusy = undefined;
    skeletonAriaLabel = undefined;
    skeletonAriaHidden = "true";
    loadedAriaHidden = undefined;
  }

  return (
    <div
      data-loaded={dataLoaded}
      className={cn("skeleton-stage", className)}
      {...props}
    >
      <div
        className="skeleton-card is-skeleton-layer"
        role={skeletonRole}
        aria-busy={skeletonAriaBusy}
        aria-label={skeletonAriaLabel}
        aria-hidden={skeletonAriaHidden}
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
        aria-hidden={loadedAriaHidden}
      >
        {children}
      </div>
    </div>
  );
}
