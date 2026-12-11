import { apiFetch, type ApiFetchOptions } from "./client";
import type { MessageResponse, UserRole } from "./auth";

export type AccountStatus = "active" | "suspended" | "deactivated";
export type ProviderStatus = "active" | "deactivated";
export type AdminProviderType = "airline" | "hotel";
export type AdminBookingType = "flight" | "hotel";
export type ModeratedContentType = "post" | "comment" | "review" | "itinerary";
export type ReportStatus = "open" | "resolved" | "dismissed";
export type ReportResolution = "dismiss" | "hide" | "delete";

export interface AdminAccount {
  id: string;
  fullName: string;
  emailAddress: string;
  username: string;
  role: UserRole;
  status: AccountStatus;
  isVerified: boolean;
  mustChangePassword: boolean;
  providerId: string | null;
  createdAt: string;
  message?: string;
}

export interface AdminAccountsPage {
  items: AdminAccount[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListAdminAccountsParams {
  page?: number;
  search?: string;
  role?: UserRole;
  status?: AccountStatus;
}

export interface CreateModeratorPayload {
  fullName: string;
  emailAddress: string;
  role: "hotel moderator" | "airline moderator";
  temporaryPassword: string;
  providerId?: string;
  username?: string;
  phoneNumber?: string;
  countryOfOriginId?: string;
}

interface AdminProviderModerator {
  id: string;
  fullName: string;
  emailAddress: string;
}

export interface AdminProviderItem {
  id: string;
  type: AdminProviderType;
  name: string;
  status: ProviderStatus;
  moderatorId: string;
  moderator: AdminProviderModerator | null;
  iataCode?: string;
  logoUrl?: string;
  address?: string;
  starClass?: number;
  cityId?: string;
  averageRating?: number;
  createdAt: string | null;
}

export interface AdminProvidersPage {
  items: AdminProviderItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListAdminProvidersParams {
  page?: number;
  type?: AdminProviderType;
  status?: ProviderStatus;
  search?: string;
}

export interface CreateAirlinePayload {
  name: string;
  iataCode: string;
  logoUrl: string;
  moderatorId: string;
}

export interface CreateHotelPayload {
  name: string;
  address: string;
  cityId: string;
  countryId: string;
  moderatorId: string;
  description?: string;
  imageUrls?: string[];
  starClass: number;
  amenities?: string[];
}

export interface AdminProviderStatusResponse {
  id: string;
  type: AdminProviderType;
  name: string;
  status: ProviderStatus;
  moderatorId: string;
  message: string;
}

export interface AdminBookingItem {
  id: string;
  type: AdminBookingType;
  reference: string | null;
  userId: string;
  user: { id: string; fullName: string; emailAddress: string } | null;
  provider: { id: string; type: AdminProviderType; name: string } | null;
  dates: { startDate: string | null; endDate: string | null };
  amount: number;
  status: string;
  createdAt: string;
}

export interface AdminBookingsPage {
  items: AdminBookingItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListAdminBookingsParams {
  page?: number;
  type?: AdminBookingType;
  status?: string;
  from?: string;
  to?: string;
}

interface AuditActor {
  id: string;
  fullName: string;
  email: string;
}

export interface AdminReportEntry {
  id: string;
  reporterId: string;
  reporter: AuditActor | null;
  targetType: ModeratedContentType;
  targetId: string;
  target: {
    exists: boolean;
    authorId: string | null;
    summary: string | null;
    isHidden: boolean;
  };
  reason: string;
  status: ReportStatus;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

export interface AdminReportsPage {
  items: AdminReportEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListAdminReportsParams {
  page?: number;
  status?: ReportStatus;
  targetType?: ModeratedContentType;
}

export interface AuditLogEntry {
  id: string;
  adminId: string;
  admin: AuditActor | null;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogsPage {
  items: AuditLogEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ListAuditLogsParams {
  page?: number;
  action?: string;
  targetType?: string;
  from?: string;
  to?: string;
}

export interface ProviderAnalyticsRow {
  providerId: string;
  name: string;
  iataCode?: string;
  bookingsCount: number;
  revenue: number;
}

export interface AdminAnalyticsResponse {
  from: string | null;
  to: string | null;
  summary: {
    totalBookings: number;
    totalRevenue: number;
    flightBookings: number;
    flightRevenue: number;
    hotelBookings: number;
    hotelRevenue: number;
  };
  airlines: ProviderAnalyticsRow[];
  hotels: ProviderAnalyticsRow[];
}

// ACC-14
export function listAdminAccounts(
  params?: ListAdminAccountsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminAccountsPage> {
  return apiFetch<AdminAccountsPage>("/admin/accounts", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

// ACC-13
export function createModerator(
  payload: CreateModeratorPayload,
): Promise<AdminAccount> {
  return apiFetch<AdminAccount>("/admin/moderators", {
    method: "POST",
    body: payload,
  });
}

// ACC-15, ACC-16
export function suspendAccount(
  id: string,
  reason?: string,
): Promise<AdminAccount> {
  return apiFetch<AdminAccount>(`/admin/accounts/${id}/suspend`, {
    method: "PATCH",
    body: reason ? { reason } : {},
  });
}

// ACC-15, ACC-16
export function reactivateAccount(
  id: string,
  reason?: string,
): Promise<AdminAccount> {
  return apiFetch<AdminAccount>(`/admin/accounts/${id}/reactivate`, {
    method: "PATCH",
    body: reason ? { reason } : {},
  });
}

// ACC-07a
export function resetAccountPassword(
  id: string,
  temporaryPassword: string,
): Promise<MessageResponse> {
  return apiFetch<MessageResponse>(`/admin/users/${id}/reset-password`, {
    method: "POST",
    body: { temporaryPassword },
  });
}

// ACC-15, FLT-01, HTL-01
export function listAdminProviders(
  params?: ListAdminProvidersParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminProvidersPage> {
  return apiFetch<AdminProvidersPage>("/admin/providers", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

// FLT-01
export function createAirline(payload: CreateAirlinePayload) {
  return apiFetch<{ id: string; name: string; iataCode: string; logoUrl: string }>(
    "/airlines",
    {
      method: "POST",
      body: payload,
    },
  );
}

// HTL-01
export function createHotel(payload: CreateHotelPayload) {
  return apiFetch<{ id: string; name: string; address: string }>("/hotels", {
    method: "POST",
    body: payload,
  });
}

// ACC-15
export function deactivateProvider(
  type: AdminProviderType,
  id: string,
  reason?: string,
): Promise<AdminProviderStatusResponse> {
  return apiFetch<AdminProviderStatusResponse>(
    `/admin/providers/${type}/${id}/deactivate`,
    {
      method: "PATCH",
      body: reason ? { reason } : {},
    },
  );
}

// ACC-15
export function reactivateProvider(
  type: AdminProviderType,
  id: string,
  reason?: string,
): Promise<AdminProviderStatusResponse> {
  return apiFetch<AdminProviderStatusResponse>(
    `/admin/providers/${type}/${id}/reactivate`,
    {
      method: "PATCH",
      body: reason ? { reason } : {},
    },
  );
}

// ACC-17
export function listAdminBookings(
  params?: ListAdminBookingsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminBookingsPage> {
  return apiFetch<AdminBookingsPage>("/admin/bookings", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

// GEN-09, GEN-10
export function listAdminReports(
  params?: ListAdminReportsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminReportsPage> {
  return apiFetch<AdminReportsPage>("/admin/reports", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

// GEN-10
export function resolveAdminReport(
  id: string,
  action: ReportResolution,
  note?: string,
): Promise<AdminReportEntry> {
  return apiFetch<AdminReportEntry>(`/admin/reports/${id}`, {
    method: "PATCH",
    body: note ? { action, note } : { action },
  });
}

export type AdminContentPreview = AdminReportEntry["target"] & { author: AuditActor | null };

function adminContentPath(type: ModeratedContentType, id: string) {
  return `/admin/content/${type}/${encodeURIComponent(id)}`;
}

// GEN-10: resolve the exact item before presenting an irreversible action.
export function previewAdminContent(type: ModeratedContentType, id: string) {
  return apiFetch<AdminContentPreview>(adminContentPath(type, id), { cache: "no-store" });
}

// GEN-10
export function deleteAdminContent(
  type: ModeratedContentType,
  id: string,
  reason?: string,
): Promise<{ deleted: boolean; type: ModeratedContentType; id: string; message: string }> {
  return apiFetch(adminContentPath(type, id), {
    method: "DELETE",
    params: reason ? { reason } : undefined,
  });
}

// GEN-07
export function listAdminAuditLogs(
  params?: ListAuditLogsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AuditLogsPage> {
  return apiFetch<AuditLogsPage>("/admin/audit-logs", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

// BON-01
export function getAdminAnalytics(
  params?: { from?: string; to?: string },
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminAnalyticsResponse> {
  return apiFetch<AdminAnalyticsResponse>("/admin/analytics", {
    params,
    signal: options?.signal,
  });
}
