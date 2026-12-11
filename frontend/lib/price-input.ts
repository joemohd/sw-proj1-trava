export function dollarsToCents(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (trimmed === "") {
    return undefined;
  }
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) {
    return null;
  }
  return Math.round(Number(trimmed) * 100);
}

export function centsToDollarsInput(cents: number | undefined): string {
  if (cents === undefined || !Number.isFinite(cents)) {
    return "";
  }
  if (cents % 100 === 0) {
    return String(cents / 100);
  }
  return (cents / 100).toFixed(2);
}
