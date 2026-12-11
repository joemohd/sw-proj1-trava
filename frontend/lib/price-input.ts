/**
 * Parses a dollar amount typed by the user into integer cents (PAY-04).
 * Returns undefined for blank input and null for invalid input.
 */
export function dollarsToCents(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (trimmed === "") return undefined;
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed) * 100);
}

/** Integer cents back to a plain dollar string for form inputs ("" when unset). */
export function centsToDollarsInput(cents: number | undefined): string {
  if (cents === undefined || !Number.isFinite(cents)) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
