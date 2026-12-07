/**
 * Pure formatting, URL, status, and cache-tag helpers for Journal pages.
 */

import type { BadgeTone } from "@/components/ui";
import type { PostStatus } from "@/lib/api";

/** Single source of truth for Next.js `'use cache'` / `updateTag` keys. */
export const JOURNAL_CACHE_TAGS = {
  postAll: "journal-post",
  post: (postId: string) => `journal-post:${postId}`,
  authorAll: "journal-author",
  author: (authorId: string) => `journal-author:${authorId}`,
} as const;

/** Single source of truth for PostStatus badge labels and semantic tones. */
export const POST_STATUS_BADGE: Record<
  PostStatus,
  { label: string; tone: BadgeTone }
> = {
  published: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  archived: { label: "Archived", tone: "error" },
};

const LONG_DATE_UTC = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const MONTH_YEAR_UTC = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const SHORT_DATE_YEAR_UTC = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** Formats an ISO timestamp as "December 7, 2026" in UTC (stable across SSR/hydration). */
export function formatEditorialDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return LONG_DATE_UTC.format(date);
}

/** Formats an ISO date-only or timestamp as "Dec 7, 2026" in UTC. */
export function formatCompactDateUtc(iso: string): string {
  const dateOnly = iso.slice(0, 10);
  const [y, m, d] = dateOnly.split("-").map(Number);
  if (!y || !m || !d) return formatEditorialDate(iso);
  return SHORT_DATE_YEAR_UTC.format(new Date(Date.UTC(y, m - 1, d)));
}

/** Formats an ISO join date as "December 2026" in UTC (BLG-12). */
export function formatJoinedMonthYear(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return MONTH_YEAR_UTC.format(date);
}

/** Returns true when `updatedAt` is meaningfully later than `createdAt`. */
export function hasMeaningfulUpdate(
  createdAt: string,
  updatedAt: string,
  thresholdMs = 60_000,
): boolean {
  const createdMs = Date.parse(createdAt);
  const updatedMs = Date.parse(updatedAt);
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs)) return false;
  return updatedMs - createdMs > thresholdMs;
}

/** Parses a query parameter into a positive 1-indexed page number. */
export function parsePositivePage(
  raw: string | string[] | null | undefined,
): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return 1;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

/** Extracts a single trimmed string from a Next.js searchParam value. */
export function readQueryString(
  raw: string | string[] | undefined,
  maxLength?: number,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return "";
  const trimmed = value.trim();
  return maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

/** Safely decodes a URL path segment without throwing on malformed percent-encoding. */
export function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Builds a clean plain-text description excerpt (~160 chars) for SEO metadata. */
export function buildMetaDescription(body: string, maxLength = 160): string {
  const normalized = body.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const slice = normalized.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const clipped = lastSpace > maxLength * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${clipped.trimEnd()}…`;
}

const WORDS_PER_MINUTE = 220;

/** Estimates human-friendly reading time for long-form stories (e.g. "4 min read"). */
export function estimateReadingTime(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return `${minutes} min read`;
}

/** Builds a URL with non-empty query parameters. */
export function buildQueryHref(
  basePath: string,
  params: Record<string, string | number | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}
