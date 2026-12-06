import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import "@/styles/landing.css";
import { LandingHeader } from "@/components/landing/LandingHeader";
import {
  ButtonLink,
  CardLabel,
  Heading,
  LedgerList,
  LinkButton,
  MetaText,
  Prose,
  Wordmark,
} from "@/components/ui";
import {
  getLandingFlights,
  getLandingHotels,
  getLandingItinerary,
  getLandingJournal,
  type LandingListingRow,
} from "@/lib/api/landing";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Trava — A Quieter Way to Travel",
  description:
    "Search flights and independent hotels, browse public itineraries with full budgets, and read travel stories in one calm place.",
};

const PRINCIPLES = [
  {
    title: "Held while you decide",
    copy: "Seats and rooms stay reserved for ten minutes.",
  },
  {
    title: "Local airport times",
    copy: "Every schedule shown in the airport's local time.",
  },
  {
    title: "Clear trip budgets",
    copy: "Track every trip cost in your preferred currency.",
  },
] as const;

function ListingRows({
  rows,
  label,
  isSample,
}: {
  rows: readonly LandingListingRow[];
  label: string;
  isSample?: boolean;
}) {
  return (
    <>
      <ul className="route-list" aria-label={label}>
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={row.href} className="route-row">
              <span className="route-code">{row.code}</span>
              <span className="route-title">{row.title}</span>
              <MetaText tabular className="route-meta">
                {row.meta}
              </MetaText>
              <span className="route-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {isSample && (
        <MetaText className="mt-3 block">
          Illustrative examples shown — live schedules and fares load when
          connected.
        </MetaText>
      )}
    </>
  );
}

export default async function HomePage() {
  const [flights, stays, itinerary, journal] = await Promise.all([
    getLandingFlights(),
    getLandingHotels(),
    getLandingItinerary(),
    getLandingJournal(),
  ]);

  return (
    <div className="landing-shell flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <LandingHeader />

      <main id="main-content" className="flex-1">
        {/* Split magazine cover hero */}
        <section className="magazine-hero" aria-labelledby="hero-heading">
          <div className="hero-photo-panel">
            <Image
              src="/images/landing/diving.jpg"
              alt="Two travellers leaping off a sunlit coastal cliff into deep Mediterranean water"
              fill
              priority
              fetchPriority="high"
              sizes="(min-width: 58rem) 54vw, 100vw"
              className="hero-photo-image"
            />
            <div className="hero-photo-scrim" aria-hidden="true" />

            <div className="hero-photo-content">
              <h1 id="hero-heading" className="hero-photo-headline">
                <span className="hero-headline-cursive">dive into the</span>
                <span className="hero-headline-bold">UNSEEN</span>
              </h1>

              <div className="hero-photo-actions">
                <ButtonLink href={ROUTES.register} variant="ghost" tone="on-dark">
                  Create account
                </ButtonLink>
                <LinkButton href={ROUTES.login} tone="on-dark">
                  Sign in
                </LinkButton>
              </div>
            </div>
          </div>

          <div className="hero-editorial-panel">
            <div className="hero-editorial-inner">
              <Heading as="h2" className="hero-editorial-headline">
                A quieter way to travel
              </Heading>
              <Prose variant="lead" className="hero-editorial-deck">
                Plan, book, and remember every journey in one calm place.
              </Prose>
            </div>
          </div>
        </section>

        {/* Flights spread */}
        <section
          id="flights"
          className="editorial-band"
          aria-labelledby="flights-heading"
        >
          <div className="app-container">
            <div className="spread-split">
              <figure className="spread-stage">
                <Image
                  src="/images/landing/flight-ticket.webp"
                  alt="Paper folder holding boarding passes, a day rail travel card, handwritten notes, and a folded European map"
                  width={632}
                  height={616}
                  sizes="(min-width: 58rem) 15rem, 42vw"
                  className="object-shadow object-ticket"
                />
              </figure>

              <div>
                <CardLabel>Flights</CardLabel>
                <Heading
                  as="h2"
                  scale="h1"
                  id="flights-heading"
                  className="mt-3 mb-4"
                >
                  Flights without the noise
                </Heading>

                <Prose className="mb-5 text-text-secondary">
                  Compare fares, baggage, and local airport times upfront.
                </Prose>

                <LinkButton href={ROUTES.flights} className="px-0">
                  Search flights
                </LinkButton>
              </div>
            </div>

            <ListingRows
              rows={flights.items}
              label="Featured upcoming flights"
              isSample={flights.isSample}
            />
          </div>
        </section>

        {/* Hotels spread */}
        <section
          id="hotels"
          className="editorial-band editorial-band-linen"
          aria-labelledby="hotels-heading"
        >
          <div className="app-container">
            <div className="spread-split spread-split-reverse">
              <div>
                <CardLabel>Hotels</CardLabel>
                <Heading
                  as="h2"
                  scale="h1"
                  id="hotels-heading"
                  className="mt-3 mb-4"
                >
                  Stays worth arriving for
                </Heading>

                <Prose className="mb-5 text-text-secondary">
                  Independent rooms, full stay totals, and verified guest reviews.
                </Prose>

                <LinkButton href={ROUTES.hotels} className="px-0">
                  Browse hotels
                </LinkButton>
              </div>

              <figure className="spread-stage-open">
                <Image
                  src="/images/landing/tray.webp"
                  alt="Silver hotel breakfast tray with coffee cup, toast rack, creamer, and folded morning newspaper"
                  width={771}
                  height={458}
                  sizes="(min-width: 58rem) 18.5rem, 52vw"
                  className="object-shadow object-tray"
                />
              </figure>
            </div>

            <ListingRows
              rows={stays.items}
              label="Highest-rated independent stays"
              isSample={stays.isSample}
            />
          </div>
        </section>

        {/* Itineraries spread */}
        <section
          id="itineraries"
          className="editorial-band"
          aria-labelledby="itinerary-heading"
        >
          <div className="app-container">
            <div className="spread-split">
              <figure className="spread-stage">
                <Image
                  src="/images/landing/itinerary.webp"
                  alt="Open cream ruled travel notebook titled Day 3 Santorini Greece with a taped Polaroid of blue domes and packing notes"
                  width={949}
                  height={710}
                  sizes="(min-width: 58rem) 19rem, 50vw"
                  className="object-shadow object-notebook"
                />
              </figure>

              <div>
                <CardLabel>Itineraries</CardLabel>
                <Heading
                  as="h2"
                  scale="h1"
                  id="itinerary-heading"
                  className="mt-3 mb-4"
                >
                  Every day, mapped and budgeted
                </Heading>

                <Prose className="text-text-secondary">
                  Browse public day-by-day plans with built-in currency conversion.
                </Prose>

                <div
                  className="budget-ledger"
                  aria-label={`Trip budget for ${itinerary.title}`}
                >
                  <div className="budget-ledger-head">
                    <span>{itinerary.headingMeta}</span>
                    <span>{itinerary.currencyLabel}</span>
                  </div>

                  <LedgerList rows={itinerary.rows} />
                  {itinerary.isSample && (
                    <MetaText className="mt-3 block">
                      Illustrative trip budget — live public itineraries load
                      when connected.
                    </MetaText>
                  )}
                </div>

                <div className="mt-6">
                  <LinkButton href={itinerary.href} className="px-0">
                    Browse public itineraries
                  </LinkButton>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Journal spread */}
        <section
          id="journal"
          className="editorial-band editorial-band-linen"
          aria-labelledby="journal-heading"
        >
          <div className="app-container">
            <div className="journal-head">
              <div>
                <CardLabel>Journal</CardLabel>
                <Heading
                  as="h2"
                  scale="h1"
                  id="journal-heading"
                  className="mt-2"
                >
                  Stories from the road
                </Heading>
              </div>
              <LinkButton href={ROUTES.journal} className="px-0">
                Read all stories
              </LinkButton>
            </div>

            <div className="journal-split">
              <article>
                <Image
                  src="/images/landing/post-card.webp"
                  alt="Handwritten vintage French postcard from Annecy with blue postage stamp"
                  width={583}
                  height={372}
                  sizes="(min-width: 58rem) 19.5rem, 52vw"
                  className="journal-postcard"
                />

                <MetaText tabular className="journal-list-meta">
                  {journal.featured.meta}
                </MetaText>
                <Heading as="h3" scale="h2" className="mt-1 mb-3">
                  {journal.featured.title}
                </Heading>
                <Prose className="mb-4 text-text-secondary">
                  {journal.featured.excerpt}
                </Prose>
                <LinkButton href={journal.featured.href} className="px-0">
                  Read story
                </LinkButton>
              </article>

              <ul className="journal-list">
                {journal.list.map((story) => (
                  <li key={story.id} className="journal-list-item">
                    <Link href={story.href} className="journal-list-link">
                      <MetaText tabular className="journal-list-meta">
                        {story.meta}
                      </MetaText>
                      <Heading as="h3" className="journal-list-title">
                        {story.title}
                      </Heading>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            {journal.isSample && (
              <MetaText className="mt-4 block">
                Illustrative stories shown — community posts load when
                connected.
              </MetaText>
            )}
          </div>
        </section>

        {/* Principles band */}
        <section
          id="principles"
          className="editorial-band"
          aria-labelledby="principles-heading"
        >
          <div className="app-container">
            <div className="principles-grid">
              <div>
                <Heading as="h2" scale="h2" id="principles-heading">
                  Built for unhurried travel
                </Heading>
              </div>

              <ul className="principles-list">
                {PRINCIPLES.map((item) => (
                  <li key={item.title}>
                    <Heading as="h3" className="principles-title">
                      {item.title}
                    </Heading>
                    <Prose className="principles-copy">{item.copy}</Prose>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Closing invitation */}
        <section className="closing-band" aria-labelledby="closing-heading">
          <div className="app-container closing-inner">
            <div>
              <Heading as="h2" scale="h1" id="closing-heading" className="mb-3">
                Go somewhere worth remembering
              </Heading>
              <Prose variant="lead" className="m-0">
                Explore freely, or create an account when you are ready to book.
              </Prose>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <ButtonLink href={ROUTES.register} variant="primary">
                Create account
              </ButtonLink>
              <ButtonLink href={ROUTES.flights} variant="secondary">
                Search flights
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="app-container">
          <div className="landing-footer-grid">
            <div>
              <Link href={ROUTES.home} className="no-underline" aria-label="Trava home">
                <Wordmark showMark markSize={24} />
              </Link>
              <p className="mt-4 max-w-[30ch] text-sm leading-relaxed text-text-secondary">
                Flights, stays, itineraries, and travel stories in one calm
                workspace.
              </p>
            </div>

            <div>
              <h3 className="footer-col-title">Search</h3>
              <ul className="footer-links">
                <li>
                  <Link href={ROUTES.flights}>Search flights</Link>
                </li>
                <li>
                  <Link href={ROUTES.hotels}>Browse hotels</Link>
                </li>
                <li>
                  <Link href={ROUTES.itineraries}>Public itineraries</Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Community</h3>
              <ul className="footer-links">
                <li>
                  <Link href={ROUTES.journal}>Travel journal</Link>
                </li>
                <li>
                  <Link href={ROUTES.login}>Sign in</Link>
                </li>
                <li>
                  <Link href={ROUTES.register}>Create account</Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">On this page</h3>
              <ul className="footer-links">
                <li>
                  <a href="#flights">Local airport schedules</a>
                </li>
                <li>
                  <a href="#hotels">Upfront stay policies</a>
                </li>
                <li>
                  <a href="#itineraries">Automatic budget conversion</a>
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>Trava</span>
            <span>Travel planning and booking</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
