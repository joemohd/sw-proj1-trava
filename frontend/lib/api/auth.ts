import { clearAllSessionState } from "@/lib/session-cache";
import { ApiError, apiFetch, type ApiFetchOptions } from "./client";

export type UserRole =
  | "user"
  | "airline moderator"
  | "hotel moderator"
  | "admin";

export interface UserProfile {
  id: string;
  fullName: string;
  emailAddress: string;
  username: string;
  role: UserRole;
  isVerified: boolean;
}

export interface MyProfile extends UserProfile {
  phoneNumber: string | null;
  preferredCurrency: string | null;
  countryOfOriginId: string;
  profileImageUrl: string;
  status: string;
}

export interface CountryOption {
  id: string;
  code: string;
  name: string;
}

export interface LoginPayload {
  emailAddress: string;
  password: string;
  newPassword?: string;
}

export interface RegisterPayload {
  fullName: string;
  emailAddress: string;
  username: string;
  password: string;
  acceptedTerms: boolean;
  phoneNumber?: string;
  countryOfOriginId: string;
}

export interface AuthUserResponse {
  user: UserProfile;
}

export interface MessageResponse {
  message: string;
}

/** POST /api/auth/login (ACC-04, ACC-05) */
export async function login(body: LoginPayload, options?: ApiFetchOptions) {
  const res = await apiFetch<AuthUserResponse>("/auth/login", {
    ...options,
    method: "POST",
    body,
  });
  clearAllSessionState();
  return res;
}

/** POST /api/auth/register (ACC-01) */
export function register(body: RegisterPayload, options?: ApiFetchOptions) {
  return apiFetch<AuthUserResponse>("/auth/register", {
    ...options,
    method: "POST",
    body,
  });
}

/** GET /api/auth/countries (ACC-01) */
export function getCountries(options?: ApiFetchOptions) {
  return apiFetch<CountryOption[]>("/auth/countries", options);
}

/** GET /api/auth/verify-email?token=... (ACC-02) */
export function verifyEmail(token: string, options?: ApiFetchOptions) {
  return apiFetch<MessageResponse>("/auth/verify-email", {
    ...options,
    params: { token },
  });
}

/** POST /api/auth/resend-verification (ACC-02) */
export function resendVerification(
  emailAddress: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<MessageResponse>("/auth/resend-verification", {
    ...options,
    method: "POST",
    body: { emailAddress: emailAddress.trim() },
  });
}

/** POST /api/auth/refresh (ACC-06) */
export function refreshSession(options?: ApiFetchOptions) {
  return apiFetch<AuthUserResponse>("/auth/refresh", {
    ...options,
    method: "POST",
  });
}

/** POST /api/auth/logout (ACC-06) */
export async function logout(options?: ApiFetchOptions) {
  const res = await apiFetch<MessageResponse>("/auth/logout", {
    ...options,
    method: "POST",
  });
  clearAllSessionState();
  return res;
}

/** GET /api/auth/me (ACC-19) */
export function getAuthMe(options?: ApiFetchOptions) {
  return apiFetch<UserProfile>("/auth/me", options);
}

/** GET /api/users/me (ACC-11) */
export function getMyProfile(options?: ApiFetchOptions) {
  return apiFetch<MyProfile>("/users/me", options);
}

/**
 * Returns the signed-in user, or null when no valid session exists.
 * On a 401 (expired 15m access cookie), retries once through POST /api/auth/refresh.
 */
export async function getCurrentUser(): Promise<UserProfile | null> {
  try {
    return await getAuthMe();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }

  try {
    const { user } = await refreshSession();
    return user;
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      return null;
    }
    throw error;
  }
}
