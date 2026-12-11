import type { ReactNode } from "react";
import { Card, Eyebrow, Heading, Prose } from "@/components/ui";
import "./search-presentation.css";

interface TripSearchHeaderProps {
  eyebrow?: string;
  title: string;
  description: string;
  headingId?: string;
  action?: ReactNode;
  bordered?: boolean;
}

export function TripSearchHeader({
  eyebrow,
  title,
  description,
  headingId,
  action,
  bordered = false,
}: TripSearchHeaderProps) {
  let headerClass = "app-container trip-search-header";
  if (bordered) {
    headerClass = "trip-search-header-band";
  }

  if (bordered) {
    return (
      <header className={headerClass} aria-labelledby={headingId}>
        <div className="app-container trip-search-header-row">
          <div className="trip-search-header-copy">
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            <Heading as="h1" id={headingId}>{title}</Heading>
            <Prose variant="lead" className="m-0">{description}</Prose>
          </div>
          {action}
        </div>
      </header>
    );
  }

  return (
    <header className={headerClass} aria-labelledby={headingId}>
      <div className="trip-search-header-row">
        <div className="trip-search-header-copy">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <Heading as="h1" id={headingId}>{title}</Heading>
          <Prose variant="lead" className="m-0">{description}</Prose>
        </div>
        {action}
      </div>
    </header>
  );
}

interface SearchResultsHeaderProps {
  id: string;
  title: string;
  description?: string;
  count?: string;
  action?: ReactNode;
}

export function SearchResultsHeader({
  id,
  title,
  description,
  count,
  action,
}: SearchResultsHeaderProps) {
  return (
    <header className="search-results-header">
      <div className="search-results-heading">
        <Heading as="h2" id={id} scale="h3">{title}</Heading>
        {description && <p className="meta-text tabular-val">{description}</p>}
      </div>
      {count && <p className="search-results-count tabular-val" role="status">{count}</p>}
      {action}
    </header>
  );
}

interface SearchErrorProps {
  title: string;
  description: string;
  action: ReactNode;
}

export function SearchError({
  title,
  description,
  action,
}: SearchErrorProps) {
  return (
    <Card as="div" className="search-error" role="alert">
      <Heading as="h2" scale="h3">{title}</Heading>
      <p>{description}</p>
      {action}
    </Card>
  );
}
