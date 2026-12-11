const IATA_CODE_PATTERN = /^(?:[A-Z0-9]{2}|[A-Z]{3})$/;

export function validateIataCode(raw: string): string | undefined {
  const code = raw.trim().toUpperCase();
  if (!IATA_CODE_PATTERN.test(code)) {
    return "Enter a 2-character alphanumeric or 3-letter airline code (e.g. MS).";
  }
  return undefined;
}

export const STAR_CLASS_OPTIONS = [1, 2, 3, 4, 5].map((n) => {
  let suffix = "";
  if (n > 1) {
    suffix = "s";
  }
  return {
    value: String(n),
    label: `${n} Star${suffix}`,
  };
});

export function parseAmenitiesInput(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
