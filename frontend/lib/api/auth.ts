import { apiFetch, type ApiFetchOptions } from "./client";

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
  acceptedTerms: true;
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
export function login(body: LoginPayload, options?: ApiFetchOptions) {
  return apiFetch<AuthUserResponse>("/auth/login", {
    ...options,
    method: "POST",
    body,
  });
}

/** POST /api/auth/register (ACC-01) */
export function register(body: RegisterPayload, options?: ApiFetchOptions) {
  return apiFetch<AuthUserResponse>("/auth/register", {
    ...options,
    method: "POST",
    body,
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
export function logout(options?: ApiFetchOptions) {
  return apiFetch<MessageResponse>("/auth/logout", {
    ...options,
    method: "POST",
  });
}

/** GET /api/users/me (ACC-11) */
export function getMyProfile(options?: ApiFetchOptions) {
  return apiFetch<UserProfile>("/users/me", options);
}
