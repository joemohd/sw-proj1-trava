export type ClassValue = string | false | null | undefined;

/**
 * Joins truthy CSS class names cleanly without external runtime dependencies.
 */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(" ");
}
