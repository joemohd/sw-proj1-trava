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
  type LedgerRow,
} from "@/components/ui";

export const metadata: Metadata = {
  title: "Trava — A Quieter Way to Travel",
  description:
    "Search flights and independent hotels, browse public itineraries with full budgets, and read travel stories in one calm place.",
};

interface ListingRow {
  readonly code: string;
  readonly title: string;
  readonly meta: string;
  readonly href: string;
}

const SAMPLE_FLIGHTS: readonly ListingRow[] = [
  {
    code: "CPH → LIS",
    title: "Copenhagen to Lisbon",
    meta: "08:40 local · Direct · Cabin and checked bag",
    href: "/flights",
  },
  {
    code: "NCE → FCO",
    title: "Nice to Rome Fiumicino",
    meta: "11:15 local · Direct · Cabin bag included",
    href: "/flights",
  },
  {
    code: "ATH → JTR",
    title: "Athens to Santorini",
    meta: "14:25 local · Direct · Flexible cancellation",
    href: "/flights",
  },
];

const SAMPLE_STAYS: readonly ListingRow[] = [
  {
    code: "Santorini",
    title: "Caldera Limestone Suites",
    meta: "3 nights · Breakfast included · Free cancellation",
    href: "/hotels",
  },
  {
    code: "Copenhagen",
    title: "Bredgade Courtyard Hotel",
    meta: "2 nights · Check-in 15:00 · 4.9 guest rating",
    href: "/hotels",
  },
  {
    code: "Lisbon",
    title: "Casa da Estrela",
    meta: "4 nights · Quiet garden rooms · Upfront policies",
    href: "/hotels",
  },
];

const BUDGET_ROWS: LedgerRow[] = [
  { label: "Return flights · CPH to JTR", value: "€420" },
  { label: "Hotel stay · 4 nights", value: "€780" },
  { label: "Ferry and dining estimate", value: "€260" },
  { label: "Total estimate", value: "€1,460 · $1,591", tone: "total" },
];

const STORIES = [
  {
    meta: "Kyoto · 7 min read",
    title: "Early trains, wet cedar, and six quiet coffee counters before nine",
    href: "/journal",
  },
  {
    meta: "Lisbon · 5 min read",
    title: "Packing one linen weekender for four days along the Tagus",
    href: "/journal",
  },
  {
    meta: "Oaxaca · 8 min read",
    title: "Keeping a travel budget across markets, small kitchens, and buses",
    href: "/journal",
  },
] as const;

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
}: {
  rows: readonly ListingRow[];
  label: string;
}) {
  return (
    <div className="route-list" aria-label={label}>
      {rows.map((row) => (
        <Link key={row.code} href={row.href} className="route-row">
          <span className="route-code">{row.code}</span>
          <span className="route-title">{row.title}</span>
          <MetaText tabular className="route-meta">
            {row.meta}
          </MetaText>
          <span className="route-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      ))}
    </div>
  );
}

export default function HomePage() {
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
                <Link href="/register" className="hero-btn-signup">
                  sign up
                </Link>
                <Link href="/login" className="hero-btn-login">
                  log in
                </Link>
              </div>
            </div>
          </div>

          <div className="hero-editorial-panel">
            <div className="hero-editorial-inner">
              <h2 className="hero-editorial-headline">A quieter way to travel</h2>
              <p className="hero-editorial-deck">
                Plan, book, and remember every journey in one calm place.
              </p>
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
                  sizes="(min-width: 58rem) 19rem, 76vw"
                  className="object-shadow object-ticket h-auto w-full max-w-[19rem]"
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

                <LinkButton href="/flights" className="px-0">
                  Search flights
                </LinkButton>
              </div>
            </div>

            <ListingRows rows={SAMPLE_FLIGHTS} label="Sample flights" />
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

                <LinkButton href="/hotels" className="px-0">
                  Browse hotels
                </LinkButton>
              </div>

              <figure className="spread-stage-open">
                <Image
                  src="/images/landing/tray.webp"
                  alt="Silver hotel breakfast tray with coffee cup, toast rack, creamer, and folded morning newspaper"
                  width={771}
                  height={458}
                  sizes="(min-width: 58rem) 24rem, 80vw"
                  className="object-shadow object-tray h-auto w-full max-w-[24rem]"
                />
              </figure>
            </div>

            <ListingRows rows={SAMPLE_STAYS} label="Sample stays" />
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
                  sizes="(min-width: 58rem) 25rem, 80vw"
                  className="object-shadow object-notebook h-auto w-full max-w-[25rem]"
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

                <div className="budget-ledger" aria-label="Example trip budget">
                  <div className="budget-ledger-head">
                    <span>Santorini · 4 days</span>
                    <span>EUR to USD</span>
                  </div>

                  <LedgerList rows={BUDGET_ROWS} />
                </div>

                <div className="mt-6">
                  <LinkButton href="/itineraries" className="px-0">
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
              <LinkButton href="/journal" className="px-0">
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
                  sizes="(min-width: 58rem) 26rem, 86vw"
                  className="journal-postcard"
                />

                <MetaText tabular className="journal-list-meta">
                  Annecy, France · 6 min read
                </MetaText>
                <Heading as="h3" scale="h2" className="mt-1 mb-3">
                  Postcards from the lake: five unhurried mornings in Haute-Savoie
                </Heading>
                <Prose className="mb-4 text-text-secondary">
                  Real notes and destination guides from fellow travellers.
                </Prose>
                <LinkButton href="/journal" className="px-0">
                  Read story
                </LinkButton>
              </article>

              <ul className="journal-list">
                {STORIES.map((story) => (
                  <li key={story.title} className="journal-list-item">
                    <Link href={story.href} className="journal-list-link">
                      <MetaText tabular className="journal-list-meta">
                        {story.meta}
                      </MetaText>
                      <h3 className="journal-list-title">{story.title}</h3>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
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
                    <h3 className="principles-title">{item.title}</h3>
                    <p className="principles-copy">{item.copy}</p>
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
              <ButtonLink href="/register" variant="primary">
                Create an account
              </ButtonLink>
              <ButtonLink href="/flights" variant="secondary">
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
              <Link href="/" className="no-underline" aria-label="Trava home">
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
                  <Link href="/flights">Search flights</Link>
                </li>
                <li>
                  <Link href="/hotels">Browse hotels</Link>
                </li>
                <li>
                  <Link href="/itineraries">Public itineraries</Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Community</h3>
              <ul className="footer-links">
                <li>
                  <Link href="/journal">Travel journal</Link>
                </li>
                <li>
                  <Link href="/login">Sign in</Link>
                </li>
                <li>
                  <Link href="/register">Create an account</Link>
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
