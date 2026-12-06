/**
 * Postel's Law phone number normalizer: accepts arbitrary spaces/dashes and
 * formats cleanly on blur without scolding the user.
 */
export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return trimmed;
  const grouped = digits.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
  return hasPlus ? `+${grouped}` : grouped;
}

/**
 * Strips spaces, dashes, and parentheses out of a phone number before E.164
 * validation and backend submission.
 */
export function compactPhone(raw: string | undefined): string {
  if (!raw) return "";
  return raw.trim().replace(/[\s()-]/g, "");
}
