import type { LoginPayload, RegisterPayload } from "@/lib/api";
import { compactPhone } from "@/lib/phone";

export { compactPhone };

export const AUTH_VALIDATION_MESSAGES = {
  fullNameRequired: "Enter your full name.",
  emailRequired: "Enter your email address.",
  emailInvalid: "Enter a valid email address.",
  countryRequired: "Choose your country of origin.",
  phoneInvalid: "Include your country code, e.g. +20 12 3456 7890.",
  termsRequired: "You must accept the Terms of Service and Privacy Policy.",
} as const;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // bcrypt only uses the first 72 bytes
export const EMAIL_MAX = 254;
export const FULL_NAME_MAX = 100;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._]+$/;
const PHONE_PATTERN = /^\+[1-9]\d{1,14}$/; // E.164

export interface PasswordRule {
  label: string;
  ok: boolean;
}

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export type LoginField = "emailAddress" | "password" | "newPassword";
export type RegisterField =
  | "fullName"
  | "emailAddress"
  | "username"
  | "password"
  | "countryOfOriginId"
  | "phoneNumber"
  | "acceptedTerms";

/** ACC-01 password rules, shown beneath the password field. */
export function passwordRules(password: string): PasswordRule[] {
  return [
    {
      label: `At least ${PASSWORD_MIN} characters`,
      ok: password.length >= PASSWORD_MIN,
    },
    { label: "At least one letter", ok: /[A-Za-z]/.test(password) },
    { label: "At least one number", ok: /\d/.test(password) },
  ];
}

/** Error for a new password, or undefined when it meets every rule. */
export function newPasswordError(password: string): string | undefined {
  if (password.length > PASSWORD_MAX) {
    return `Password must be at most ${PASSWORD_MAX} characters.`;
  }
  const failed = passwordRules(password).find((rule) => !rule.ok);
  return failed ? `Password needs: ${failed.label.toLowerCase()}.` : undefined;
}

export function validateEmail(email: string): string | undefined {
  const value = email.trim();
  if (!value) return AUTH_VALIDATION_MESSAGES.emailRequired;
  if (value.length > EMAIL_MAX || !EMAIL_PATTERN.test(value)) {
    return AUTH_VALIDATION_MESSAGES.emailInvalid;
  }
  return undefined;
}

export function validateLogin(
  values: LoginPayload,
  needsNewPassword = false,
): FieldErrors<LoginField> {
  const errors: FieldErrors<LoginField> = {};
  const email = validateEmail(values.emailAddress);
  if (email) errors.emailAddress = email;

  if (!values.password) {
    errors.password = "Enter your password.";
  } else if (values.password.length > PASSWORD_MAX) {
    errors.password = `Password must be at most ${PASSWORD_MAX} characters.`;
  }

  if (needsNewPassword) {
    const newPassword = newPasswordError(values.newPassword ?? "");
    if (newPassword) {
      errors.newPassword = newPassword;
    } else if (values.newPassword === values.password) {
      errors.newPassword = "New password must be different from the current one.";
    }
  }

  return errors;
}

export function validateRegister(
  values: RegisterPayload,
): FieldErrors<RegisterField> {
  const errors: FieldErrors<RegisterField> = {};

  const fullName = values.fullName.trim();
  if (!fullName) {
    errors.fullName = AUTH_VALIDATION_MESSAGES.fullNameRequired;
  } else if (fullName.length > FULL_NAME_MAX) {
    errors.fullName = `Full name must be at most ${FULL_NAME_MAX} characters.`;
  }

  const email = validateEmail(values.emailAddress);
  if (email) errors.emailAddress = email;

  const username = values.username.trim();
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    errors.username = `Username must be ${USERNAME_MIN}–${USERNAME_MAX} characters.`;
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username = "Use only letters, numbers, dots and underscores.";
  }

  const password = newPasswordError(values.password);
  if (password) errors.password = password;

  if (!values.countryOfOriginId) {
    errors.countryOfOriginId = AUTH_VALIDATION_MESSAGES.countryRequired;
  }

  const phone = compactPhone(values.phoneNumber);
  if (phone && !PHONE_PATTERN.test(phone)) {
    errors.phoneNumber = AUTH_VALIDATION_MESSAGES.phoneInvalid;
  }

  if (!values.acceptedTerms) {
    errors.acceptedTerms = AUTH_VALIDATION_MESSAGES.termsRequired;
  }

  return errors;
}

/** Trims text fields and strips optional phone formatting so the body passes backend validation. */
export function toRegisterPayload(values: RegisterPayload): RegisterPayload {
  const phoneNumber = compactPhone(values.phoneNumber);
  return {
    fullName: values.fullName.trim(),
    emailAddress: values.emailAddress.trim(),
    username: values.username.trim(),
    password: values.password,
    acceptedTerms: values.acceptedTerms,
    countryOfOriginId: values.countryOfOriginId,
    ...(phoneNumber ? { phoneNumber } : {}),
  };
}

/** Only allows same-site relative paths so `?next=` cannot redirect externally. */
export function safeRedirectPath(
  next: string | undefined | null,
  fallback = "/",
): string {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\")
  ) {
    return fallback;
  }
  return next;
}
