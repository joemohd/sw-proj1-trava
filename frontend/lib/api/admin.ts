import { apiFetch, type ApiFetchOptions } from "./client";
import type { MessageResponse, UserRole } from "./auth";

export type AccountStatus = "active" | "suspended" | "inactive";
export type ProviderStatus = "active" | "deactivated";
export type AdminProviderType = "airline" | "hotel";
export type AdminBookingType = "flight" | "hotel";
export type ModeratedContentType = "post" | "comment" | "review" | "itinerary";
export type ReportStatus = "open" | "dismissed" | "hidden" | "deleted";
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

interface AdminBookingUser {
  id: string;
  fullName: string;
  emailAddress: string;
}

interface AdminBookingProvider {
  id: string;
  type: AdminProviderType;
  name: string;
}

interface AdminBookingDates {
  startDate: string | null;
  endDate: string | null;
}

export interface AdminBookingItem {
  id: string;
  type: AdminBookingType;
  reference: string | null;
  userId: string;
  user: AdminBookingUser | null;
  provider: AdminBookingProvider | null;
  dates: AdminBookingDates;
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

export interface AdminReportTarget {
  exists: boolean;
  authorId: string | null;
  summary: string | null;
  parentId?: string;
  isHidden: boolean;
}

export interface AdminReportEntry {
  id: string;
  reporterId: string;
  reporter: AuditActor | null;
  targetType: ModeratedContentType;
  targetId: string;
  target: AdminReportTarget;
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
  targetLabel?: string;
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

interface AdminAnalyticsSummary {
  totalBookings: number;
  totalRevenue: number;
  flightBookings: number;
  flightRevenue: number;
  hotelBookings: number;
  hotelRevenue: number;
}

export interface AdminAnalyticsResponse {
  from: string | null;
  to: string | null;
  summary: AdminAnalyticsSummary;
  airlines: ProviderAnalyticsRow[];
  hotels: ProviderAnalyticsRow[];
}

export function listAdminAccounts(
  params?: ListAdminAccountsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminAccountsPage> {
  return apiFetch<AdminAccountsPage>("/admin/accounts", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

export function createModerator(
  payload: CreateModeratorPayload,
): Promise<AdminAccount> {
  return apiFetch<AdminAccount>("/admin/moderators", {
    method: "POST",
    body: payload,
  });
}

interface ReasonPayload {
  reason?: string;
}

interface ResolveAdminReportBody {
  action: ReportResolution;
  note?: string;
}

export function suspendAccount(
  id: string,
  reason?: string,
): Promise<AdminAccount> {
  const body: ReasonPayload = {};
  if (reason) {
    body.reason = reason;
  }
  return apiFetch<AdminAccount>(`/admin/accounts/${id}/suspend`, {
    method: "PATCH",
    body,
  });
}

export function reactivateAccount(
  id: string,
  reason?: string,
): Promise<AdminAccount> {
  const body: ReasonPayload = {};
  if (reason) {
    body.reason = reason;
  }
  return apiFetch<AdminAccount>(`/admin/accounts/${id}/reactivate`, {
    method: "PATCH",
    body,
  });
}

export function resetAccountPassword(
  id: string,
  temporaryPassword: string,
): Promise<MessageResponse> {
  return apiFetch<MessageResponse>(`/admin/users/${id}/reset-password`, {
    method: "POST",
    body: { temporaryPassword },
  });
}

export function listAdminProviders(
  params?: ListAdminProvidersParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminProvidersPage> {
  return apiFetch<AdminProvidersPage>("/admin/providers", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

export interface CreatedAirlineResponse {
  id: string;
  name: string;
  iataCode: string;
  logoUrl: string;
}

export function createAirline(payload: CreateAirlinePayload) {
  return apiFetch<CreatedAirlineResponse>("/airlines", {
    method: "POST",
    body: payload,
  });
}

export interface CreatedHotelResponse {
  id: string;
  name: string;
  address: string;
}

export function createHotel(payload: CreateHotelPayload) {
  return apiFetch<CreatedHotelResponse>("/hotels", {
    method: "POST",
    body: payload,
  });
}

export function deactivateProvider(
  type: AdminProviderType,
  id: string,
  reason?: string,
): Promise<AdminProviderStatusResponse> {
  const body: ReasonPayload = {};
  if (reason) {
    body.reason = reason;
  }
  return apiFetch<AdminProviderStatusResponse>(
    `/admin/providers/${type}/${id}/deactivate`,
    {
      method: "PATCH",
      body,
    },
  );
}

export function reactivateProvider(
  type: AdminProviderType,
  id: string,
  reason?: string,
): Promise<AdminProviderStatusResponse> {
  const body: ReasonPayload = {};
  if (reason) {
    body.reason = reason;
  }
  return apiFetch<AdminProviderStatusResponse>(
    `/admin/providers/${type}/${id}/reactivate`,
    {
      method: "PATCH",
      body,
    },
  );
}

export function listAdminBookings(
  params?: ListAdminBookingsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminBookingsPage> {
  return apiFetch<AdminBookingsPage>("/admin/bookings", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

export function listAdminReports(
  params?: ListAdminReportsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminReportsPage> {
  return apiFetch<AdminReportsPage>("/admin/reports", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

export function resolveAdminReport(
  id: string,
  action: ReportResolution,
  note?: string,
): Promise<AdminReportEntry> {
  const body: ResolveAdminReportBody = { action };
  if (note) {
    body.note = note;
  }
  return apiFetch<AdminReportEntry>(`/admin/reports/${id}`, {
    method: "PATCH",
    body,
  });
}

export interface AdminContentPreview extends AdminReportTarget {
  author: AuditActor | null;
}

function adminContentPath(type: ModeratedContentType, id: string) {
  return `/admin/content/${type}/${encodeURIComponent(id)}`;
}

export function previewAdminContent(type: ModeratedContentType, id: string) {
  return apiFetch<AdminContentPreview>(adminContentPath(type, id), { cache: "no-store" });
}

export interface DeleteAdminContentResponse {
  deleted: boolean;
  type: ModeratedContentType;
  id: string;
  message: string;
}

export interface HideAdminContentResponse {
  hidden: boolean;
  type: ModeratedContentType;
  id: string;
  message: string;
}

export function hideAdminContent(
  type: ModeratedContentType,
  id: string,
  reason?: string,
): Promise<HideAdminContentResponse> {
  let params: ApiFetchOptions["params"];
  if (reason) {
    params = { reason };
  }
  return apiFetch<HideAdminContentResponse>(`${adminContentPath(type, id)}/hide`, {
    method: "PATCH",
    params,
  });
}

export function deleteAdminContent(
  type: ModeratedContentType,
  id: string,
  reason?: string,
): Promise<DeleteAdminContentResponse> {
  let params: ApiFetchOptions["params"];
  if (reason) {
    params = { reason };
  }
  return apiFetch<DeleteAdminContentResponse>(adminContentPath(type, id), {
    method: "DELETE",
    params,
  });
}

export function listAdminAuditLogs(
  params?: ListAuditLogsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AuditLogsPage> {
  return apiFetch<AuditLogsPage>("/admin/audit-logs", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}

export interface AdminAnalyticsParams {
  from?: string;
  to?: string;
}

export function getAdminAnalytics(
  params?: AdminAnalyticsParams,
  options?: Pick<ApiFetchOptions, "signal">,
): Promise<AdminAnalyticsResponse> {
  return apiFetch<AdminAnalyticsResponse>("/admin/analytics", {
    params: params as ApiFetchOptions["params"],
    signal: options?.signal,
  });
}
