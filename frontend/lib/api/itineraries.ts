import { ApiError, apiFetch, type ApiFetchOptions } from "./client";

/*
 * Itineraries API: mirrors backend/src/itineraries/dto/itinerary-response.dto.ts
 * and the request DTOs in backend/src/itineraries/dto exactly.
 *
 * Conventions the backend guarantees (verified in the services):
 * - Every mutation returns the full ItineraryDetail, so callers replace their
 *   state with the response instead of patching it locally.
 * - Day numbers are array positions and day dates derive from startDate
 *   (ITN-05, ITN-07): they are never sent by the client.
 * - Itinerary money (budget entries, activity costs, transport costs) is in
 *   major units with up to 2 decimals, in any supported currency (ITN-14).
 * - Linked bookings are in the platform currency (USD, PAY-04) and are never
 *   converted (ITN-27).
 * - Dates arrive as YYYY-MM-DD strings; timestamps as ISO strings.
 */

// ----------------------------------------------------------------- limits

/** ITN-01 */
export const ITINERARY_TITLE_MAX_LENGTH = 100;
/** ITN-05 */
export const ITINERARY_MAX_DAYS = 60;
/** ITN-05 */
export const DAY_NOTES_MAX_LENGTH = 2000;
/** ITN-10 */
export const ACTIVITY_NAME_MAX_LENGTH = 100;
/** ITN-10 */
export const ACTIVITY_DESCRIPTION_MAX_LENGTH = 1000;
/** ITN-12, GEN-08 */
export const ACTIVITY_MAX_IMAGES = 5;
/** ITN-14 */
export const BUDGET_NOTE_MAX_LENGTH = 200;
/** ITN-16 */
export const TRANSPORT_MODE_MAX_LENGTH = 50;
/** ITN-21 */
export const ITINERARY_SEARCH_MAX_LENGTH = 100;
/** GEN-05 */
export const ITINERARY_PAGE_SIZE = 10;

// ----------------------------------------------------------------- enums

export type ItineraryVisibility = "public" | "private";

/** ITN-14: categories a budget entry can take. */
export type BudgetCategory =
  | "food"
  | "accommodation"
  | "inCityTransport"
  | "activities";

export const BUDGET_CATEGORIES: readonly BudgetCategory[] = [
  "food",
  "accommodation",
  "inCityTransport",
  "activities",
];

export type LinkedBookingType = "flight" | "hotel";

export type ItineraryTripType = "one-way" | "round-trip";

// ----------------------------------------------------------------- responses

export interface CityRef {
  id: string;
  name: string;
}

export interface ItineraryAuthor {
  id: string;
  name: string;
}

/** ITN-12: images[].id is the id used by DELETE /activities/:id/images/:imageId. */
export interface ItineraryImage {
  id: string;
  url: string;
}

export interface ItineraryActivity {
  id: string;
  name: string;
  description: string;
  /** HH:mm */
  time: string | null;
  cost: number | null;
  currency: string | null;
  images: ItineraryImage[];
}

export interface ItineraryBudgetEntry {
  id: string;
  category: BudgetCategory;
  amount: number;
  currency: string;
  note: string;
}

/** ITN-27 */
export interface LinkedBooking {
  id: string;
  type: LinkedBookingType;
  name: string;
  /** Booking reference (flights). */
  reference: string | null;
  status: string;
  /** Platform currency (PAY-04), not converted. */
  amount: number;
  currency: string;
  /** Hotel check-in date. */
  checkIn: string | null;
  /** Hotel nights. */
  nights: number | null;
}

export interface ItineraryDay {
  id: string;
  dayNumber: number;
  date: string;
  city: CityRef;
  notes: string;
  activities: ItineraryActivity[];
  budgets: ItineraryBudgetEntry[];
  /** Always empty on the public view. */
  bookings: LinkedBooking[];
}

export interface ItineraryTransportCost {
  id: string;
  mode: string;
  fromCity: CityRef;
  toCity: CityRef;
  amount: number;
  currency: string;
  dayId: string;
  dayNumber: number;
}

/** ITN-09: consecutive days in the same city. */
export interface ItineraryCityGroup {
  /** groupIndex for GET /itineraries/:id/hotels (ITN-25). */
  index: number;
  city: CityRef;
  firstDayNumber: number;
  lastDayNumber: number;
  dayCount: number;
  startDate: string;
  endDate: string;
}

export interface CloneAttribution {
  itineraryId: string;
  author: ItineraryAuthor;
  title: string;
}

export interface ItineraryDetail {
  id: string;
  title: string;
  /** ISO 3166-1 alpha-2 codes. */
  countries: string[];
  startDate: string;
  endDate: string | null;
  visibility: ItineraryVisibility;
  dayCount: number;
  author: ItineraryAuthor;
  clonedFrom: CloneAttribution | null;
  days: ItineraryDay[];
  transportCosts: ItineraryTransportCost[];
  cityGroups: ItineraryCityGroup[];
  createdAt: string;
  updatedAt: string;
}

export interface ItinerarySummary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  dayCount: number;
  visibility: ItineraryVisibility;
  updatedAt: string;
  /** Public search only. */
  author?: ItineraryAuthor;
  /** City names visited (public search only). */
  cities?: string[];
}

export interface ItinerariesPage {
  items: ItinerarySummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CategoryTotals {
  food: number;
  accommodation: number;
  inCityTransport: number;
  /** Activity budget entries plus activity costs (ITN-10). */
  activities: number;
  /** Transport cost entries (ITN-16). */
  intercityTransport: number;
}

export interface DayBudget {
  dayId: string;
  dayNumber: number;
  date: string;
  city: CityRef;
  byCategory: CategoryTotals;
  total: number;
}

export interface GroupBudget {
  index: number;
  city: CityRef;
  dayCount: number;
  subtotal: number;
}

export interface BookingDayTotal {
  dayNumber: number;
  total: number;
}

export interface BookingTotals {
  /** Platform currency (PAY-04). */
  currency: string;
  flights: number;
  hotels: number;
  total: number;
  byDay: BookingDayTotal[];
}

/** ITN-14, ITN-18 */
export interface BudgetSummary {
  currency: string;
  /** Date of the exchange rates used. */
  rateDate: string;
  /** "cached": the rate API was unavailable and the last cached rates were used. */
  rateSource: "live" | "cached";
  byCategory: CategoryTotals;
  byDay: DayBudget[];
  byCityGroup: GroupBudget[];
  /** Own entries, activity costs and transport costs, converted to `currency`. */
  total: number;
  /** Linked bookings, in the platform currency, not converted. */
  bookings: BookingTotals;
}

/** ITN-21 */
export interface PublicItineraryDetail extends ItineraryDetail {
  budget: BudgetSummary;
}

/** ITN-14, ITN-16, ITN-18 */
export interface CurrencyOption {
  code: string;
  name: string;
}

export interface SearchLink {
  method: string;
  path: string;
  query: Record<string, string | number>;
}

/** ITN-25 */
export interface ItineraryHotelSearch {
  group: ItineraryCityGroup;
  checkIn: string;
  /** The day after the last day of the group. */
  checkOut: string;
  guests: number;
  rooms: number;
  search: SearchLink;
}

export interface AirportRef {
  id: string;
  iataCode: string;
  name: string;
}

/** ITN-26 */
export interface ItineraryFlightSearch {
  origin: AirportRef;
  destinationCity: CityRef;
  destinationAirports: AirportRef[];
  tripType: ItineraryTripType;
  outboundDate: string;
  returnDate: string | null;
  passengers: { adults: number; children: number; infants: number };
  cabinClass: string | null;
  /** One flight search per destination airport. */
  searches: SearchLink[];
}

// Backward-compatible names used by the landing page, dashboard and search suggestions.
export type PublicItinerarySummary = ItinerarySummary;
export type PublicItinerariesPage = ItinerariesPage;

// ----------------------------------------------------------------- requests

export interface SearchPublicItinerariesParams {
  q?: string;
  country?: string;
  cityId?: string;
  minDays?: number;
  maxDays?: number;
  page?: number;
}

/** ITN-01 */
export interface CreateItineraryPayload {
  title: string;
  countries: string[];
  /** YYYY-MM-DD */
  startDate: string;
}

/** ITN-01, ITN-20 */
export interface UpdateItineraryPayload {
  title?: string;
  countries?: string[];
  startDate?: string;
  visibility?: ItineraryVisibility;
}

/** ITN-05 */
export interface CreateDayPayload {
  cityId: string;
  notes?: string;
}

/** ITN-05 */
export interface UpdateDayPayload {
  cityId?: string;
  notes?: string;
}

/** ITN-10: a cost needs a currency. */
export interface CreateActivityPayload {
  name: string;
  description?: string;
  time?: string;
  cost?: number;
  currency?: string;
}

/** ITN-10: null clears an optional value. */
export interface UpdateActivityPayload {
  name?: string;
  description?: string;
  time?: string | null;
  cost?: number | null;
  currency?: string | null;
}

/** ITN-14 */
export interface CreateBudgetPayload {
  category: BudgetCategory;
  amount: number;
  currency: string;
  note?: string;
}

export type UpdateBudgetPayload = Partial<CreateBudgetPayload>;

/** ITN-16 */
export interface CreateTransportCostPayload {
  mode: string;
  fromCityId: string;
  toCityId: string;
  amount: number;
  currency: string;
  dayId: string;
}

export type UpdateTransportCostPayload = Partial<CreateTransportCostPayload>;

/** ITN-27 */
export interface LinkBookingPayload {
  bookingId: string;
  dayId: string;
}

/** ITN-25 */
export interface ItineraryHotelSearchParams {
  groupIndex: number;
  guests: number;
  rooms: number;
}

/** ITN-26 */
export interface ItineraryFlightSearchParams {
  /** 3-letter IATA code of the origin airport. */
  origin: string;
  tripType?: ItineraryTripType;
  outboundDate?: string;
  returnDate?: string;
  adults?: number;
  children?: number;
  infants?: number;
  cabinClass?: string;
}

const enc = encodeURIComponent;
const itineraryPath = (id: string) => `/itineraries/${enc(id)}`;

// ----------------------------------------------------------------- public

/** GET /api/itineraries/currencies (ITN-14, ITN-16, ITN-18) */
export function listItineraryCurrencies(options?: ApiFetchOptions) {
  return apiFetch<CurrencyOption[]>("/itineraries/currencies", options);
}

/** GET /api/itineraries/public/search (ITN-20, ITN-21) */
export function searchPublicItineraries(
  params?: SearchPublicItinerariesParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<ItinerariesPage>("/itineraries/public/search", {
    ...options,
    params: params ? { ...params } : undefined,
  });
}

/** GET /api/itineraries/public/:id (ITN-21) */
export function getPublicItinerary(
  itineraryId: string,
  currency?: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<PublicItineraryDetail>(`/itineraries/public/${enc(itineraryId)}`, {
    ...options,
    params: currency ? { currency } : undefined,
  });
}

/** POST /api/itineraries/:id/clone (ITN-21): returns the new private copy. */
export function cloneItinerary(itineraryId: string, options?: ApiFetchOptions) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/clone`, {
    ...options,
    method: "POST",
  });
}

// ----------------------------------------------------------------- own itineraries

/** GET /api/itineraries (ITN-03) */
export function listMyItineraries(page?: number, options?: ApiFetchOptions) {
  return apiFetch<ItinerariesPage>("/itineraries", {
    ...options,
    params: page ? { page } : undefined,
  });
}

/** POST /api/itineraries (ITN-01): created private. */
export function createItinerary(payload: CreateItineraryPayload) {
  return apiFetch<ItineraryDetail>("/itineraries", { method: "POST", body: payload });
}

/** GET /api/itineraries/:id (ITN-03) */
export function getMyItinerary(itineraryId: string, options?: ApiFetchOptions) {
  return apiFetch<ItineraryDetail>(itineraryPath(itineraryId), options);
}

/** PATCH /api/itineraries/:id (ITN-01, ITN-07, ITN-20) */
export function updateItinerary(itineraryId: string, payload: UpdateItineraryPayload) {
  return apiFetch<ItineraryDetail>(itineraryPath(itineraryId), {
    method: "PATCH",
    body: payload,
  });
}

/** DELETE /api/itineraries/:id (ITN-01): clones made by others are not affected. */
export function deleteItinerary(itineraryId: string) {
  return apiFetch<unknown>(itineraryPath(itineraryId), { method: "DELETE" });
}

// ----------------------------------------------------------------- days

/** POST /api/itineraries/:id/days (ITN-05): appended as the last day. */
export function addItineraryDay(itineraryId: string, payload: CreateDayPayload) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days`, {
    method: "POST",
    body: payload,
  });
}

/** PATCH /api/itineraries/:id/days/:dayId (ITN-05) */
export function updateItineraryDay(
  itineraryId: string,
  dayId: string,
  payload: UpdateDayPayload,
) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days/${enc(dayId)}`, {
    method: "PATCH",
    body: payload,
  });
}

/** DELETE /api/itineraries/:id/days/:dayId (ITN-05): removes its activities, budgets and transport costs. */
export function deleteItineraryDay(itineraryId: string, dayId: string) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days/${enc(dayId)}`, {
    method: "DELETE",
  });
}

/** PATCH /api/itineraries/:id/days/reorder (ITN-08): newPosition is 1-based. */
export function reorderItineraryDay(itineraryId: string, dayId: string, newPosition: number) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days/reorder`, {
    method: "PATCH",
    body: { dayId, newPosition },
  });
}

// ----------------------------------------------------------------- activities

/** POST /api/itineraries/:id/days/:dayId/activities (ITN-10) */
export function addActivity(itineraryId: string, dayId: string, payload: CreateActivityPayload) {
  return apiFetch<ItineraryDetail>(
    `${itineraryPath(itineraryId)}/days/${enc(dayId)}/activities`,
    { method: "POST", body: payload },
  );
}

/** PATCH /api/activities/:id (ITN-10) */
export function updateActivity(activityId: string, payload: UpdateActivityPayload) {
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}`, {
    method: "PATCH",
    body: payload,
  });
}

/** DELETE /api/activities/:id (ITN-10) */
export function deleteActivity(activityId: string) {
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}`, { method: "DELETE" });
}

/** POST /api/activities/:id/images (ITN-12, GEN-08): JPG/PNG, max 5 MB, max 5 per activity. */
export function uploadActivityImage(activityId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}/images`, {
    method: "POST",
    body: formData,
  });
}

/** DELETE /api/activities/:id/images/:imageId (ITN-12) */
export function deleteActivityImage(activityId: string, imageId: string) {
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}/images/${enc(imageId)}`, {
    method: "DELETE",
  });
}

// ----------------------------------------------------------------- budgets

/** POST /api/itineraries/:id/days/:dayId/budgets (ITN-14) */
export function addBudgetEntry(itineraryId: string, dayId: string, payload: CreateBudgetPayload) {
  return apiFetch<ItineraryDetail>(
    `${itineraryPath(itineraryId)}/days/${enc(dayId)}/budgets`,
    { method: "POST", body: payload },
  );
}

/** PATCH /api/budgets/:id (ITN-14) */
export function updateBudgetEntry(budgetId: string, payload: UpdateBudgetPayload) {
  return apiFetch<ItineraryDetail>(`/budgets/${enc(budgetId)}`, { method: "PATCH", body: payload });
}

/** DELETE /api/budgets/:id (ITN-14) */
export function deleteBudgetEntry(budgetId: string) {
  return apiFetch<ItineraryDetail>(`/budgets/${enc(budgetId)}`, { method: "DELETE" });
}

// ----------------------------------------------------------------- transport costs

/** POST /api/itineraries/:id/transport-costs (ITN-16) */
export function addTransportCost(itineraryId: string, payload: CreateTransportCostPayload) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/transport-costs`, {
    method: "POST",
    body: payload,
  });
}

/** PATCH /api/transport-costs/:id (ITN-16) */
export function updateTransportCost(costId: string, payload: UpdateTransportCostPayload) {
  return apiFetch<ItineraryDetail>(`/transport-costs/${enc(costId)}`, {
    method: "PATCH",
    body: payload,
  });
}

/** DELETE /api/transport-costs/:id (ITN-16) */
export function deleteTransportCost(costId: string) {
  return apiFetch<ItineraryDetail>(`/transport-costs/${enc(costId)}`, { method: "DELETE" });
}

// ----------------------------------------------------------------- linked bookings

/** POST /api/itineraries/:id/bookings (ITN-27): own Confirmed or Completed bookings only. */
export function linkItineraryBooking(itineraryId: string, payload: LinkBookingPayload) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/bookings`, {
    method: "POST",
    body: payload,
  });
}

/** DELETE /api/itineraries/:id/bookings/:bookingId (ITN-27) */
export function unlinkItineraryBooking(itineraryId: string, bookingId: string) {
  return apiFetch<ItineraryDetail>(
    `${itineraryPath(itineraryId)}/bookings/${enc(bookingId)}`,
    { method: "DELETE" },
  );
}

// ----------------------------------------------------------------- budget summary

/**
 * GET /api/itineraries/:id/budget-summary (ITN-14, ITN-18).
 * Without `currency` the backend uses the user's preferred currency, else USD.
 */
export function getItineraryBudgetSummary(
  itineraryId: string,
  currency?: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<BudgetSummary>(`${itineraryPath(itineraryId)}/budget-summary`, {
    ...options,
    params: currency ? { currency } : undefined,
  });
}

// ----------------------------------------------------------------- contextual search

/** GET /api/itineraries/:id/hotels (ITN-25) */
export function getItineraryHotelSearch(
  itineraryId: string,
  params: ItineraryHotelSearchParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<ItineraryHotelSearch>(`${itineraryPath(itineraryId)}/hotels`, {
    ...options,
    params: { ...params },
  });
}

/** GET /api/itineraries/:id/flights (ITN-26) */
export function getItineraryFlightSearch(
  itineraryId: string,
  params: ItineraryFlightSearchParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<ItineraryFlightSearch>(`${itineraryPath(itineraryId)}/flights`, {
    ...options,
    params: { ...params },
  });
}

// ----------------------------------------------------------------- PDF export

/**
 * GET /api/itineraries/:id/pdf (ITN-28). apiFetch reads bodies as JSON or text,
 * which would corrupt a binary file, so this reads the response as a Blob.
 * Same-origin (/api rewrite) with cookies; retries once after a session refresh.
 */
export async function downloadItineraryPdf(itineraryId: string): Promise<Blob> {
  const url = `/api${itineraryPath(itineraryId)}/pdf`;
  const request = () => fetch(url, { credentials: "include" });

  let response = await request();
  if (response.status === 401) {
    const refreshed = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    })
      .then((res) => res.ok)
      .catch(() => false);
    if (refreshed) response = await request();
  }

  if (!response.ok) {
    const contentType = response.headers.get("content-type") ?? "";
    const data: unknown = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;
    const message =
      data && typeof data === "object" && "message" in data && typeof data.message === "string"
        ? data.message
        : response.statusText || "The PDF could not be created.";
    throw new ApiError(response.status, message, data);
  }
  return response.blob();
}
