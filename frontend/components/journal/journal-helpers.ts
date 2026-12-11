import type { BadgeTone } from "@/components/ui";
import type { PostStatus } from "@/lib/api";
import { formatShortDateWithYearUtc, parseDateOnlyUtc } from "@/lib/format";

export const JOURNAL_CACHE_TAGS = {
  postAll: "journal-post",
  post: (postId: string) => `journal-post:${postId}`,
  authorAll: "journal-author",
  author: (authorId: string) => `journal-author:${authorId}`,
} as const;

export interface PostStatusBadgeMeta {
  label: string;
  tone: BadgeTone;
}

export const POST_STATUS_BADGE: Record<PostStatus, PostStatusBadgeMeta> = {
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

export function formatEditorialDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return LONG_DATE_UTC.format(date);
}

export function formatCompactDateUtc(iso: string): string {
  if (parseDateOnlyUtc(iso)) {
    return formatShortDateWithYearUtc(iso);
  }
  return formatEditorialDate(iso);
}

export function formatJoinedMonthYear(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return MONTH_YEAR_UTC.format(date);
}

export function hasMeaningfulUpdate(
  createdAt: string,
  updatedAt: string,
  thresholdMs = 60_000,
): boolean {
  const createdMs = Date.parse(createdAt);
  const updatedMs = Date.parse(updatedAt);
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs)) {
    return false;
  }
  return updatedMs - createdMs > thresholdMs;
}

export function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function buildMetaDescription(body: string, maxLength = 160): string {
  const normalized = body.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  const slice = normalized.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  let clipped: string;
  if (lastSpace > maxLength * 0.6) {
    clipped = slice.slice(0, lastSpace);
  } else {
    clipped = slice;
  }
  return `${clipped.trimEnd()}…`;
}

const WORDS_PER_MINUTE = 220;

export function estimateReadingTime(body: string): string {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return `${minutes} min read`;
}
