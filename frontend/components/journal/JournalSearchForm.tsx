import Link from "next/link";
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
  const hasFilters = Boolean(initialQuery || activeTag);
  const clearTagHref = buildQueryHref(ROUTES.journal, {
    q: initialQuery || undefined,
  });

  return (
    <form
      action={ROUTES.journal}
      method="GET"
      role="search"
      aria-label="Search journal stories"
      className="journal-search-bar"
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
            placeholder="Destination, city, or keyword"
          />
        </div>

        <div className="journal-search-actions">
          <Button type="submit" variant="primary">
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
