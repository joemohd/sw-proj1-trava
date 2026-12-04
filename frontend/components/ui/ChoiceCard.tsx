import type { HTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function ChoiceStack({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("choice-stack", className)} {...props}>
      {children}
    </div>
  );
}

export interface ChoiceCardProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "title"> {
  /** Strictly round `radio` for mutually exclusive options; strictly square `checkbox` for independent add-ons (Jakob's Law). */
  type: "radio" | "checkbox";
  title: ReactNode;
  description?: ReactNode;
  containerClassName?: string;
}

/**
 * Selectable choice card pairing honest control geometry (round radio / square checkbox)
 * with generous 44px+ hit targets and tonal selection highlighting.
 */
export function ChoiceCard({
  type,
  title,
  description,
  containerClassName,
  className,
  ...props
}: ChoiceCardProps) {
  return (
    <label className={cn("choice-item", containerClassName)}>
      <input
        type={type}
        className={cn(type === "radio" ? "choice-radio" : "choice-check", className)}
        {...props}
      />
      <span className="choice-copy">
        <span className="choice-title">{title}</span>
        {description && <span className="choice-desc">{description}</span>}
      </span>
    </label>
  );
}
