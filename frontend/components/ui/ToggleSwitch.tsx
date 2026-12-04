"use client";

import type { ChangeEvent, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface ToggleSwitchProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "title"> {
  title: ReactNode;
  description?: ReactNode;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  containerClassName?: string;
}

/**
 * Instant-effect pill toggle switch (reserved for settings that take effect
 * immediately without a Save button, outside submit forms).
 */
export function ToggleSwitch({
  title,
  description,
  onCheckedChange,
  onChange,
  containerClassName,
  className,
  ...props
}: ToggleSwitchProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onCheckedChange?.(event.currentTarget.checked);
    onChange?.(event);
  };

  return (
    <label className={cn("switch-row", containerClassName)}>
      <span className="choice-copy">
        <span className="choice-title">{title}</span>
        {description && <span className="choice-desc">{description}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        {...({ switch: "" } as Record<string, string>)}
        onChange={handleChange}
        className={cn("toggle-switch", className)}
        {...props}
      />
    </label>
  );
}
