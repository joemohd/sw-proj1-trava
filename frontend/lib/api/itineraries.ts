import { apiFetch, type ApiFetchOptions } from "./client";

export interface PublicItinerarySummary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  dayCount: number;
  visibility: string;
  updatedAt: string;
  author?: { id: string; name: string };
  cities?: string[];
}

export interface PublicItinerariesPage {
  items: PublicItinerarySummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SearchPublicItinerariesParams {
  q?: string;
  country?: string;
  cityId?: string;
  minDays?: number;
  maxDays?: number;
  page?: number;
}

export interface BudgetSummary {
  currency: string;
  rateDate: string;
  rateSource: "live" | "cached";
  byCategory: {
    food: number;
    accommodation: number;
    inCityTransport: number;
    activities: number;
    intercityTransport: number;
  };
  total: number;
  bookings: {
    currency: string;
    flights: number;
    hotels: number;
    total: number;
  };
}

export interface PublicItineraryDetail extends PublicItinerarySummary {
  endDate: string | null;
  author: { id: string; name: string };
  budget: BudgetSummary;
}

/** GET /api/itineraries/public/search (ITN-20, ITN-21) */
export function searchPublicItineraries(
  params?: SearchPublicItinerariesParams,
  options?: ApiFetchOptions,
) {
  return apiFetch<PublicItinerariesPage>("/itineraries/public/search", {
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
  return apiFetch<PublicItineraryDetail>(
    `/itineraries/public/${encodeURIComponent(itineraryId)}`,
    {
      ...options,
      params: currency ? { currency } : undefined,
    },
  );
}

/** GET /api/itineraries (ITN-03) */
export function listMyItineraries(page?: number, options?: ApiFetchOptions) {
  return apiFetch<PublicItinerariesPage>("/itineraries", {
    ...options,
    params: page ? { page } : undefined,
  });
}

/** GET /api/itineraries/:id/budget-summary (ITN-14, ITN-18) */
export function getItineraryBudgetSummary(
  itineraryId: string,
  currency?: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<BudgetSummary>(
    `/itineraries/${encodeURIComponent(itineraryId)}/budget-summary`,
    {
      ...options,
      params: currency ? { currency } : undefined,
    },
  );
}

/** POST /api/itineraries/:id/clone (ITN-21) */
export function cloneItinerary(
  itineraryId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<PublicItinerarySummary>(
    `/itineraries/${encodeURIComponent(itineraryId)}/clone`,
    {
      ...options,
      method: "POST",
    },
  );
}
