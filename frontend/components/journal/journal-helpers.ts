/**
 * Pure formatting, status, and cache-tag helpers for Journal pages.
 */

import type { BadgeTone } from "@/components/ui";
import type { PostStatus } from "@/lib/api";
import { formatShortDateWithYearUtc, parseDateOnlyUtc } from "@/lib/format";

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

/** Formats an ISO timestamp as "December 7, 2026" in UTC (stable across SSR/hydration). */
export function formatEditorialDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return LONG_DATE_UTC.format(date);
}

/** Formats an ISO date-only or timestamp as "Dec 7, 2026" in UTC. */
export function formatCompactDateUtc(iso: string): string {
  return parseDateOnlyUtc(iso) ? formatShortDateWithYearUtc(iso) : formatEditorialDate(iso);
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
