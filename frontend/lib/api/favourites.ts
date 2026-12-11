import { apiFetch, type ApiFetchOptions } from "./client";

export type FavouriteItemType = "hotel" | "itinerary";

export interface FavouriteHotelSummary {
  id: string;
  name: string;
  address?: string;
  starClass: number;
  averageRating: number;
  imageUrl?: string | null;
  cityName?: string | null;
  countryName?: string | null;
}

export interface FavouriteItinerarySummary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  dayCount: number;
  authorName?: string | null;
}

export interface FavouriteItem {
  id: string;
  itemType: FavouriteItemType;
  itemId: string;
  createdAt: string;
  hotel?: FavouriteHotelSummary | null;
  itinerary?: FavouriteItinerarySummary | null;
}

export interface FavouritesPage {
  items: FavouriteItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface FavouriteStatusResponse {
  isFavourite: boolean;
}

export interface RemoveFavouriteResponse {
  removed: boolean;
}

export interface ListFavouritesParams {
  page?: number;
  itemType?: FavouriteItemType;
}

export function listFavourites(
  params?: ListFavouritesParams,
  options?: ApiFetchOptions,
) {
  let queryParams: ApiFetchOptions["params"];
  if (params) {
    queryParams = { ...params };
  }
  return apiFetch<FavouritesPage>("/favourites", {
    ...options,
    params: queryParams,
  });
}

export function checkFavourite(
  itemType: FavouriteItemType,
  itemId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<FavouriteStatusResponse>(
    `/favourites/check/${encodeURIComponent(itemType)}/${encodeURIComponent(itemId)}`,
    options,
  );
}

export function addFavourite(
  itemType: FavouriteItemType,
  itemId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<FavouriteItem>("/favourites", {
    ...options,
    method: "POST",
    body: { itemType, itemId },
  });
}

export function removeFavourite(
  itemType: FavouriteItemType,
  itemId: string,
  options?: ApiFetchOptions,
) {
  return apiFetch<RemoveFavouriteResponse>(
    `/favourites/${encodeURIComponent(itemType)}/${encodeURIComponent(itemId)}`,
    {
      ...options,
      method: "DELETE",
    },
  );
}
