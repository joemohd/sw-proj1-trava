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
  next?: string;
}

export interface AuthUserResponse {
  user: UserProfile;
}

export interface MessageResponse {
  message: string;
}

export async function login(body: LoginPayload, options?: ApiFetchOptions) {
  const res = await apiFetch<AuthUserResponse>("/auth/login", {
    ...options,
    method: "POST",
    body,
  });
  clearAllSessionState();
  return res;
}

export function register(body: RegisterPayload, options?: ApiFetchOptions) {
  return apiFetch<AuthUserResponse>("/auth/register", {
    ...options,
    method: "POST",
    body,
  });
}

export function getCountries(options?: ApiFetchOptions) {
  return apiFetch<CountryOption[]>("/auth/countries", options);
}

export function verifyEmail(token: string, options?: ApiFetchOptions) {
  return apiFetch<MessageResponse>("/auth/verify-email", {
    ...options,
    params: { token },
  });
}

export function resendVerification(
  emailAddress: string,
  options?: ApiFetchOptions,
  next?: string,
) {
  return apiFetch<MessageResponse>("/auth/resend-verification", {
    ...options,
    method: "POST",
    body: { emailAddress: emailAddress.trim(), ...(next ? { next } : {}) },
  });
}

function refreshSession(options?: ApiFetchOptions) {
  return apiFetch<AuthUserResponse>("/auth/refresh", {
    ...options,
    method: "POST",
  });
}

export async function logout(options?: ApiFetchOptions) {
  const res = await apiFetch<MessageResponse>("/auth/logout", {
    ...options,
    method: "POST",
  });
  clearAllSessionState();
  return res;
}

function getAuthMe(options?: ApiFetchOptions) {
  return apiFetch<UserProfile>("/auth/me", options);
}

export function getMyProfile(options?: ApiFetchOptions) {
  return apiFetch<MyProfile>("/users/me", options);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  try {
    return await getAuthMe({ surfaceRefreshFailure: true });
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

export function requestPasswordReset(emailAddress: string) {
  return apiFetch<MessageResponse>("/auth/forgot-password", {
    method: "POST", body: { emailAddress: emailAddress.trim() },
  });
}

export function resetPassword(token: string, newPassword: string) {
  return apiFetch<MessageResponse>("/auth/reset-password", {
    method: "POST", body: { token, newPassword },
  });
}

export function changePassword(currentPassword: string, newPassword: string) {
  return apiFetch<MessageResponse>("/auth/change-password", {
    method: "PATCH", body: { currentPassword, newPassword },
  });
}

export function updateMyProfile(body: { fullName?: string; phoneNumber?: string; preferredCurrency?: string }) {
  return apiFetch<MyProfile>("/users/me", { method: "PATCH", body });
}

export async function deactivateMyAccount() {
  const response = await apiFetch<MessageResponse>("/users/me", { method: "DELETE", body: { confirm: true } });
  clearAllSessionState();
  return response;
}
