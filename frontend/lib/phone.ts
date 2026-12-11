export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) {
    return trimmed;
  }
  const grouped = digits.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
  if (hasPlus) {
    return `+${grouped}`;
  }
  return grouped;
}

export function compactPhone(raw: string | undefined): string {
  if (!raw) {
    return "";
  }
  return raw.trim().replace(/[\s()-]/g, "");
}
