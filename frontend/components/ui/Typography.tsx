import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type HeadingScale = "display" | "h1" | "h2" | "h3";
export type HeadingElement = "h1" | "h2" | "h3" | "h4";

export interface HeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: HeadingElement;
  scale?: HeadingScale;
  children: ReactNode;
}

const HEADING_SCALE_CLASS: Record<HeadingScale, string> = {
  display: "heading-display",
  h1: "heading-h1",
  h2: "heading-h2",
  h3: "heading-h3",
};

/**
 * Display heading component using Konkhmer Sleokchher and Trava's WCAG 1.4.4 fluid scale.
 * Decouples semantic heading level (`as`) from visual size (`scale`).
 */
export function Heading({
  as: Tag = "h2",
  scale,
  className,
  children,
  ...props
}: HeadingProps) {
  const resolvedScale: HeadingScale =
    scale ?? (Tag === "h1" ? "h1" : Tag === "h2" ? "h2" : "h3");

  return (
    <Tag className={cn(HEADING_SCALE_CLASS[resolvedScale], className)} {...props}>
      {children}
    </Tag>
  );
}

export function Eyebrow({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("eyebrow", className)} {...props}>
      {children}
    </span>
  );
}

export function CardLabel({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("card-label", className)} {...props}>
      {children}
    </span>
  );
}

export interface MetaTextProps extends HTMLAttributes<HTMLSpanElement> {
  tabular?: boolean;
}

export function MetaText({
  tabular = false,
  className,
  children,
  ...props
}: MetaTextProps) {
  return (
    <span className={cn("meta-text", tabular && "tabular-val", className)} {...props}>
      {children}
    </span>
  );
}

export interface ProseProps extends HTMLAttributes<HTMLParagraphElement> {
  variant?: "body" | "lead";
}

export function Prose({
  variant = "body",
  className,
  children,
  ...props
}: ProseProps) {
  return (
    <p
      className={cn(variant === "lead" ? "prose-lead" : "prose-body", className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function PullQuote({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLQuoteElement>) {
  return (
    <blockquote className={cn("editorial-pullquote", className)} {...props}>
      {children}
    </blockquote>
  );
}
