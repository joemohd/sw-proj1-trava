import type { HTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

function ChoiceStack({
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
  type: "radio" | "checkbox";
  title: ReactNode;
  description?: ReactNode;
  containerClassName?: string;
}

export function ChoiceCard({
  type,
  title,
  description,
  containerClassName,
  className,
  ...props
}: ChoiceCardProps) {
  let inputClass = "choice-check";
  if (type === "radio") {
    inputClass = "choice-radio";
  }

  return (
    <label className={cn("choice-item", containerClassName)}>
      <input
        type={type}
        className={cn(inputClass, className)}
        {...props}
      />
      <span className="choice-copy">
        <span className="choice-title">{title}</span>
        {description && <span className="choice-desc">{description}</span>}
      </span>
    </label>
  );
}
