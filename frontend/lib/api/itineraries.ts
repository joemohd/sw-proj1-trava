import { DESIGN_TOKENS } from "@/lib/design-tokens";
import { apiFetch, apiFetchBlob, type ApiFetchOptions } from "./client";

export const ITINERARY_TITLE_MAX_LENGTH = 100;
export const ITINERARY_MAX_DAYS = 60;
export const DAY_NOTES_MAX_LENGTH = 2000;
export const ACTIVITY_NAME_MAX_LENGTH = 100;
export const ACTIVITY_DESCRIPTION_MAX_LENGTH = 1000;
export const ACTIVITY_MAX_IMAGES = 5;
export const BUDGET_NOTE_MAX_LENGTH = 200;
export const TRANSPORT_MODE_MAX_LENGTH = 50;
export const ITINERARY_SEARCH_MAX_LENGTH = 100;
export const ITINERARY_PAGE_SIZE = DESIGN_TOKENS.DEFAULT_PAGE_SIZE;

export type ItineraryVisibility = "public" | "private";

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

type LinkedBookingType = "flight" | "hotel";

export type ItineraryTripType = "one-way" | "round-trip";

interface CityRef {
  id: string;
  name: string;
}

interface ItineraryAuthor {
  id: string;
  name: string;
}

export interface ItineraryImage {
  id: string;
  url: string;
}

export interface ItineraryActivity {
  id: string;
  name: string;
  description: string;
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

export interface LinkedBooking {
  id: string;
  type: LinkedBookingType;
  name: string;
  reference: string | null;
  status: string;
  amount: number;
  currency: string;
  checkIn: string | null;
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

export interface ItineraryCityGroup {
  index: number;
  city: CityRef;
  firstDayNumber: number;
  lastDayNumber: number;
  dayCount: number;
  startDate: string;
  endDate: string;
}

interface CloneAttribution {
  itineraryId: string;
  author: ItineraryAuthor;
  title: string;
}

export interface ItineraryDetail {
  id: string;
  title: string;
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
  author?: ItineraryAuthor;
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
  activities: number;
  intercityTransport: number;
}

interface DayBudget {
  dayId: string;
  dayNumber: number;
  date: string;
  city: CityRef;
  byCategory: CategoryTotals;
  total: number;
}

interface GroupBudget {
  index: number;
  city: CityRef;
  dayCount: number;
  subtotal: number;
}

interface BookingDayTotal {
  dayNumber: number;
  total: number;
}

interface BookingTotals {
  currency: string;
  flights: number;
  hotels: number;
  total: number;
  byDay: BookingDayTotal[];
}

export interface BudgetSummary {
  currency: string;
  rateDate: string;
  rateSource: "live" | "cached";
  byCategory: CategoryTotals;
  byDay: DayBudget[];
  byCityGroup: GroupBudget[];
  total: number;
  bookings: BookingTotals;
}

export interface PublicItineraryDetail extends ItineraryDetail {
  budget: BudgetSummary;
}

export interface CurrencyOption {
  code: string;
  name: string;
}

interface SearchLink {
  method: string;
  path: string;
  query: Record<string, string | number>;
}

export interface ItineraryHotelSearch {
  group: ItineraryCityGroup;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  search: SearchLink;
}

interface AirportRef {
  id: string;
  iataCode: string;
  name: string;
}

export interface ItineraryFlightPassengers {
  adults: number;
  children: number;
  infants: number;
}

export interface ItineraryFlightSearch {
  origin: AirportRef;
  destinationCity: CityRef;
  destinationAirports: AirportRef[];
  tripType: ItineraryTripType;
  outboundDate: string;
  returnDate: string | null;
  passengers: ItineraryFlightPassengers;
  cabinClass: string | null;
  searches: SearchLink[];
}

export type PublicItinerarySummary = ItinerarySummary;
type PublicItinerariesPage = ItinerariesPage;

export interface SearchPublicItinerariesParams {
  q?: string;
  country?: string;
  cityId?: string;
  minDays?: number;
  maxDays?: number;
  page?: number;
}

export interface CreateItineraryPayload {
  title: string;
  countries: string[];
  startDate: string;
}

export interface UpdateItineraryPayload {
  title?: string;
  countries?: string[];
  startDate?: string;
  visibility?: ItineraryVisibility;
}

export interface CreateDayPayload {
  cityId: string;
  notes?: string;
}

export interface UpdateDayPayload {
  cityId?: string;
  notes?: string;
}

export interface CreateActivityPayload {
  name: string;
  description?: string;
  time?: string;
  cost?: number;
  currency?: string;
}

export interface UpdateActivityPayload {
  name?: string;
  description?: string;
  time?: string | null;
  cost?: number | null;
  currency?: string | null;
}

export interface CreateBudgetPayload {
  category: BudgetCategory;
  amount: number;
  currency: string;
  note?: string;
}

export type UpdateBudgetPayload = Partial<CreateBudgetPayload>;

export interface CreateTransportCostPayload {
  mode: string;
  fromCityId: string;
  toCityId: string;
  amount: number;
  currency: string;
  dayId: string;
}

export type UpdateTransportCostPayload = Partial<CreateTransportCostPayload>;

export interface LinkBookingPayload {
  bookingId: string;
  dayId: string;
}

export interface ItineraryHotelSearchParams {
  groupIndex: number;
  guests: number;
  rooms: number;
}

export interface ItineraryFlightSearchParams {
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

export function listItineraryCurrencies(options?: ApiFetchOptions) {
  return apiFetch<CurrencyOption[]>("/itineraries/currencies", options);
}

export function searchPublicItineraries(
  params?: SearchPublicItinerariesParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<ItinerariesPage>("/itineraries/public/search", {
    ...options,
    params: queryParams,
  });
}

export function getPublicItinerary(
  itineraryId: string,
  currency?: string,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (currency) {
    queryParams = { currency };
  }
  return apiFetch<PublicItineraryDetail>(`/itineraries/public/${enc(itineraryId)}`, {
    ...options,
    params: queryParams,
  });
}

export function cloneItinerary(itineraryId: string, options?: ApiFetchOptions) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/clone`, {
    ...options,
    method: "POST",
  });
}

export function listMyItineraries(page?: number, options?: ApiFetchOptions) {
  let queryParams: ApiFetchOptions["params"];
  if (page) {
    queryParams = { page };
  }
  return apiFetch<ItinerariesPage>("/itineraries", {
    ...options,
    params: queryParams,
  });
}

export function createItinerary(payload: CreateItineraryPayload) {
  return apiFetch<ItineraryDetail>("/itineraries", { method: "POST", body: payload });
}

export function getMyItinerary(itineraryId: string, options?: ApiFetchOptions) {
  return apiFetch<ItineraryDetail>(itineraryPath(itineraryId), options);
}

export function updateItinerary(itineraryId: string, payload: UpdateItineraryPayload) {
  return apiFetch<ItineraryDetail>(itineraryPath(itineraryId), {
    method: "PATCH",
    body: payload,
  });
}

export function deleteItinerary(itineraryId: string) {
  return apiFetch<unknown>(itineraryPath(itineraryId), { method: "DELETE" });
}

export function addItineraryDay(itineraryId: string, payload: CreateDayPayload) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days`, {
    method: "POST",
    body: payload,
  });
}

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

export function deleteItineraryDay(itineraryId: string, dayId: string) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days/${enc(dayId)}`, {
    method: "DELETE",
  });
}

export function reorderItineraryDay(itineraryId: string, dayId: string, newPosition: number) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/days/reorder`, {
    method: "PATCH",
    body: { dayId, newPosition },
  });
}

export function addActivity(itineraryId: string, dayId: string, payload: CreateActivityPayload) {
  return apiFetch<ItineraryDetail>(
    `${itineraryPath(itineraryId)}/days/${enc(dayId)}/activities`,
    { method: "POST", body: payload },
  );
}

export function updateActivity(activityId: string, payload: UpdateActivityPayload) {
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteActivity(activityId: string) {
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}`, { method: "DELETE" });
}

export function uploadActivityImage(activityId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}/images`, {
    method: "POST",
    body: formData,
  });
}

export function deleteActivityImage(activityId: string, imageId: string) {
  return apiFetch<ItineraryDetail>(`/activities/${enc(activityId)}/images/${enc(imageId)}`, {
    method: "DELETE",
  });
}

export function addBudgetEntry(itineraryId: string, dayId: string, payload: CreateBudgetPayload) {
  return apiFetch<ItineraryDetail>(
    `${itineraryPath(itineraryId)}/days/${enc(dayId)}/budgets`,
    { method: "POST", body: payload },
  );
}

export function updateBudgetEntry(budgetId: string, payload: UpdateBudgetPayload) {
  return apiFetch<ItineraryDetail>(`/budgets/${enc(budgetId)}`, { method: "PATCH", body: payload });
}

export function deleteBudgetEntry(budgetId: string) {
  return apiFetch<ItineraryDetail>(`/budgets/${enc(budgetId)}`, { method: "DELETE" });
}

export function addTransportCost(itineraryId: string, payload: CreateTransportCostPayload) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/transport-costs`, {
    method: "POST",
    body: payload,
  });
}

export function updateTransportCost(costId: string, payload: UpdateTransportCostPayload) {
  return apiFetch<ItineraryDetail>(`/transport-costs/${enc(costId)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteTransportCost(costId: string) {
  return apiFetch<ItineraryDetail>(`/transport-costs/${enc(costId)}`, { method: "DELETE" });
}

export function linkItineraryBooking(itineraryId: string, payload: LinkBookingPayload) {
  return apiFetch<ItineraryDetail>(`${itineraryPath(itineraryId)}/bookings`, {
    method: "POST",
    body: payload,
  });
}

export function unlinkItineraryBooking(itineraryId: string, bookingId: string) {
  return apiFetch<ItineraryDetail>(
    `${itineraryPath(itineraryId)}/bookings/${enc(bookingId)}`,
    { method: "DELETE" },
  );
}

export function getItineraryBudgetSummary(
  itineraryId: string,
  currency?: string,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (currency) {
    queryParams = { currency };
  }
  return apiFetch<BudgetSummary>(`${itineraryPath(itineraryId)}/budget-summary`, {
    ...options,
    params: queryParams,
  });
}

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

export async function downloadItineraryPdf(itineraryId: string): Promise<Blob> {
  return apiFetchBlob(
    `${itineraryPath(itineraryId)}/pdf`,
    {},
    "The PDF could not be created.",
  );
}
