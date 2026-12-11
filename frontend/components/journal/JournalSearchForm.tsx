"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import { Button, Input, LinkButton } from "@/components/ui";
import { SEARCH_MAX_LENGTH } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { buildQueryHref } from "@/lib/query";

export interface JournalSearchFormProps {
  initialQuery?: string;
  activeTag?: string;
}

export function JournalSearchForm({
  initialQuery = "",
  activeTag = "",
}: JournalSearchFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const hasFilters = Boolean(initialQuery || activeTag);
  const clearTagHref = buildQueryHref(ROUTES.journal, {
    q: initialQuery || undefined,
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const rawQuery = formData.get("q");
    let nextQuery = "";
    if (typeof rawQuery === "string") {
      nextQuery = rawQuery.trim();
    }
    const target = buildQueryHref(ROUTES.journal, {
      q: nextQuery || undefined,
      tag: activeTag || undefined,
    });
    startTransition(() => {
      router.push(target);
    });
  };

  let submitStatus: "pending" | "idle" = "idle";
  if (isPending) {
    submitStatus = "pending";
  }

  return (
    <form
      action={ROUTES.journal}
      method="GET"
      role="search"
      aria-label="Search journal stories"
      className="journal-search-bar"
      onSubmit={handleSubmit}
    >
      {activeTag && <input type="hidden" name="tag" value={activeTag} />}

      <div className="journal-search-controls">
        <div className="journal-search-input-wrap field">
          <label htmlFor="journal-search-input" className="field-label">
            Search stories
          </label>
          <Input
            id="journal-search-input"
            key={initialQuery}
            name="q"
            type="search"
            defaultValue={initialQuery}
            maxLength={SEARCH_MAX_LENGTH}
            placeholder="Title, tag, or author name"
          />
        </div>

        <div className="journal-search-actions">
          <Button
            type="submit"
            variant="primary"
            disabled={isPending}
            status={submitStatus}
            pendingLabel="Searching…"
          >
            Search
          </Button>
          {hasFilters && (
            <LinkButton href={ROUTES.journal} tone="quiet">
              Clear filters
            </LinkButton>
          )}
        </div>
      </div>

      {(activeTag || initialQuery) && (
        <div className="journal-filter-meta">
          {activeTag && (
            <span className="journal-active-chip">
              <span>Tag: #{activeTag}</span>
              <Link
                href={clearTagHref}
                className="journal-chip-clear"
                aria-label={`Remove tag filter ${activeTag}`}
              >
                ×
              </Link>
            </span>
          )}

          {initialQuery && (
            <p className="journal-ranking-note">
              Ranked by engagement — likes and comments, newest first on ties
            </p>
          )}
        </div>
      )}
    </form>
  );
}
