/**
 * Single source of truth for airline and hotel provider validation & form options (FLT-01, HTL-01).
 */

export const IATA_CODE_PATTERN = /^(?:[A-Z0-9]{2}|[A-Z]{3})$/;

export function validateIataCode(raw: string): string | undefined {
  const code = raw.trim().toUpperCase();
  if (!IATA_CODE_PATTERN.test(code)) {
    return "Enter a 2-character alphanumeric or 3-letter airline code (e.g. MS).";
  }
  return undefined;
}

export const STAR_CLASS_OPTIONS = [1, 2, 3, 4, 5].map((n) => ({
  value: String(n),
  label: `${n} Star${n > 1 ? "s" : ""}`,
}));

export function parseAmenitiesInput(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
