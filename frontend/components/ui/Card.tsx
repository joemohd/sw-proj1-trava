import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type CardSurface = "elevated" | "linen" | "frosted";
export type CardElement = "article" | "section" | "aside" | "div";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: CardElement;
  surface?: CardSurface;
  /** Removes the 1px hairline border on recessed Warm Linen cards. */
  borderless?: boolean;
  /** Enables hover lift, focus-visible ring via `:has()`, and stretched-link affordance. */
  interactive?: boolean;
  children: ReactNode;
}

/**
 * Editorial surface container supporting hairline containment, recessed Warm Linen
 * tonal offset, and accessible stretched-link interactivity.
 */
export function Card({
  as: Tag = "article",
  surface = "elevated",
  borderless = false,
  interactive = false,
  className,
  children,
  ...props
}: CardProps) {
  return (
    <Tag
      className={cn(
        "ui-card",
        surface === "linen" && "ui-card-linen",
        surface === "frosted" && "ui-card-frosted",
        borderless && "is-borderless",
        interactive && "ui-card-interactive",
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Optional small label displayed above the title. */
  label?: ReactNode;
  /** Optional display title inside the header. */
  title?: ReactNode;
  /** Optional right-aligned accessory (e.g. Tag, Badge, or action button). */
  accessory?: ReactNode;
  children?: ReactNode;
}

export function CardHeader({
  label,
  title,
  accessory,
  className,
  children,
  ...props
}: CardHeaderProps) {
  return (
    <header className={cn("ui-card-header", className)} {...props}>
      {children ?? (
        <>
          <div>
            {label && <span className="card-label">{label}</span>}
            {title && <h4 className="ui-card-title">{title}</h4>}
          </div>
          {accessory}
        </>
      )}
    </header>
  );
}

export interface CardMediaProps extends HTMLAttributes<HTMLDivElement> {
  /** Removes internal padding when rendering full-bleed photography (`<img>` / `<Image>`). */
  bleed?: boolean;
  children?: ReactNode;
}

export function CardMedia({
  bleed = false,
  className,
  children,
  ...props
}: CardMediaProps) {
  return (
    <div className={cn("card-media-frame", bleed && "is-bleed", className)} {...props}>
      {children}
    </div>
  );
}

export function CardBody({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("ui-card-body", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h4 className={cn("ui-card-title", className)} {...props}>
      {children}
    </h4>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <footer className={cn("ui-card-footer", className)} {...props}>
      {children}
    </footer>
  );
}

export interface CardStretchedLinkProps
  extends LinkProps,
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> {
  children: ReactNode;
}

/**
 * Stretched-link anchor placed inside a `CardTitle` within an `interactive` `Card`.
 * Expands the click target to the entire card while keeping valid HTML semantics.
 */
export function CardStretchedLink({
  className,
  children,
  ...props
}: CardStretchedLinkProps) {
  return (
    <Link className={cn("card-stretched-link", className)} {...props}>
      {children}
    </Link>
  );
}

export function CardArrow({ className }: { className?: string }) {
  return (
    <span className={cn("card-arrow", className)} aria-hidden="true">
      →
    </span>
  );
}
