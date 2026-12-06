import { ApiError } from "@/lib/api";
import {
  AUTH_VALIDATION_MESSAGES,
  type FieldErrors,
  type RegisterField,
} from "./validation";

export type AlertTone = "error" | "warning" | "info" | "success";

export interface LoginFailure {
  tone: AlertTone;
  messages: string[];
  /** ACC-07a / ACC-13: account has a temporary password and must set a new one to finish logging in. */
  mustChangePassword: boolean;
}

export interface RegisterFailure {
  messages: string[];
  fieldErrors: FieldErrors<RegisterField>;
}

const GENERIC_ERROR = "Something went wrong. Please try again.";
const SERVICE_UNAVAILABLE =
  "We are having trouble reaching Trava right now. Please try again in a moment.";
const RATE_LIMITED = "Too many attempts. Please wait a minute and try again.";

function hasMustChangePasswordFlag(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "mustChangePassword" in data &&
    (data as { mustChangePassword: unknown }).mustChangePassword === true
  );
}

/**
 * Translates technical HTTP or backend validation strings into plain,
 * real-world language (Nielsen #2: Match between system and real world).
 */
function humanizeErrorMessage(message: string, status?: number): string {
  const lower = message.trim().toLowerCase();

  if (status !== undefined && status >= 500) return SERVICE_UNAVAILABLE;
  if (
    status === 429 ||
    lower.includes("throttl") ||
    lower.includes("too many requests")
  ) {
    return RATE_LIMITED;
  }

  if (
    lower === "unauthorized" ||
    lower === "invalid credentials" ||
    lower.includes("invalid email or password")
  ) {
    return "That email and password did not match. Check your details and try again.";
  }

  if (
    lower === "bad request" ||
    lower === "request failed" ||
    lower === "internal server error" ||
    lower === "bad gateway" ||
    lower === "service unavailable" ||
    lower.includes("failed to fetch")
  ) {
    return status !== undefined && status >= 500
      ? SERVICE_UNAVAILABLE
      : GENERIC_ERROR;
  }

  if (lower.includes("emailaddress") || lower.includes("must be an email")) {
    return AUTH_VALIDATION_MESSAGES.emailInvalid;
  }
  if (lower.includes("phonenumber") || lower.includes("e.164")) {
    return AUTH_VALIDATION_MESSAGES.phoneInvalid;
  }
  if (lower.includes("countryoforiginid") || lower.includes("mongodb")) {
    return AUTH_VALIDATION_MESSAGES.countryRequired;
  }
  if (lower.includes("acceptedterms")) {
    return AUTH_VALIDATION_MESSAGES.termsRequired;
  }
  if (lower.includes("fullname")) {
    return AUTH_VALIDATION_MESSAGES.fullNameRequired;
  }

  return message;
}

function humanizeMessages(messages: string[], status?: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of messages) {
    const clean = humanizeErrorMessage(raw, status);
    if (!seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result.length > 0 ? result : [GENERIC_ERROR];
}

/** Maps any auth API error into plain-language messages. */
export function describeAuthError(error: unknown): string[] {
  if (!(error instanceof ApiError)) {
    return [GENERIC_ERROR];
  }
  return humanizeMessages(error.messages, error.status);
}

/** Maps backend login errors (ACC-04, ACC-05, ACC-07a, ACC-13) to UI feedback. */
export function describeLoginError(error: unknown): LoginFailure {
  if (!(error instanceof ApiError)) {
    return { tone: "error", messages: [GENERIC_ERROR], mustChangePassword: false };
  }

  if (error.status === 403 && hasMustChangePasswordFlag(error.data)) {
    return {
      tone: "info",
      messages: [
        "Your password was reset by an administrator. Choose a new password to finish signing in.",
      ],
      mustChangePassword: true,
    };
  }

  if (error.status === 423) {
    return {
      tone: "warning",
      messages: humanizeMessages(error.messages, error.status),
      mustChangePassword: false,
    };
  }

  return {
    tone: "error",
    messages: humanizeMessages(error.messages, error.status),
    mustChangePassword: false,
  };
}

/** Maps backend registration errors (ACC-01), pinning field conflicts to their inputs. */
export function describeRegisterError(error: unknown): RegisterFailure {
  if (!(error instanceof ApiError)) {
    return { messages: [GENERIC_ERROR], fieldErrors: {} };
  }

  if (error.status >= 500) {
    return { messages: [SERVICE_UNAVAILABLE], fieldErrors: {} };
  }

  const fieldErrors: FieldErrors<RegisterField> = {};
  const messages: string[] = [];

  for (const message of error.messages) {
    const lower = message.toLowerCase();
    if (lower.includes("email is already registered")) {
      fieldErrors.emailAddress = "An account with this email already exists.";
    } else if (lower.includes("username is already taken")) {
      fieldErrors.username = "That username is already taken. Try another one.";
    } else if (lower.includes("countryoforiginid")) {
      fieldErrors.countryOfOriginId = AUTH_VALIDATION_MESSAGES.countryRequired;
    } else {
      const clean = humanizeErrorMessage(message, error.status);
      if (!messages.includes(clean)) {
        messages.push(clean);
      }
    }
  }

  return { messages, fieldErrors };
}
