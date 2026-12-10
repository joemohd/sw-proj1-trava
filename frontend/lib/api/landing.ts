import { cacheLife, cacheTag } from "next/cache";
import type { LedgerRow } from "@/components/ui/LedgerList";
import { ROUTES } from "@/lib/routes";
import {
  listAirports,
  searchFlights,
  type AirportItem,
  type FlightSearchItem,
} from "./flights";
import { searchHotels, type HotelSearchItem } from "./hotels";
import {
  getPublicItinerary,
  searchPublicItineraries,
  type PublicItineraryDetail,
} from "./itineraries";
import { listPosts, type PublicPostSummary } from "./journal";

export interface LandingListingRow {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly meta: string;
  readonly href: string;
}

export type LandingBudgetRow = LedgerRow;

export interface LandingListingShowcase {
  readonly items: readonly LandingListingRow[];
  readonly isSample: boolean;
}

export interface LandingItineraryShowcase {
  readonly id: string;
  readonly headingMeta: string;
  readonly currencyLabel: string;
  readonly title: string;
  readonly rows: LandingBudgetRow[];
  readonly href: string;
  readonly isSample: boolean;
}

export interface LandingStoryItem {
  readonly id: string;
  readonly meta: string;
  readonly title: string;
  readonly excerpt: string;
  readonly href: string;
}

export interface LandingJournalShowcase {
  readonly featured: LandingStoryItem;
  readonly list: LandingStoryItem[];
  readonly isSample: boolean;
}

const FALLBACK_FLIGHTS: readonly LandingListingRow[] = [
  {
    id: "fallback-cph-lis",
    code: "CPH → LIS",
    title: "Copenhagen to Lisbon",
    meta: "08:40 local · Direct · Cabin and checked bag",
    href: ROUTES.flights,
  },
  {
    id: "fallback-nce-fco",
    code: "NCE → FCO",
    title: "Nice to Rome Fiumicino",
    meta: "11:15 local · Direct · Cabin bag included",
    href: ROUTES.flights,
  },
  {
    id: "fallback-ath-jtr",
    code: "ATH → JTR",
    title: "Athens to Santorini",
    meta: "14:25 local · Direct · Flexible cancellation",
    href: ROUTES.flights,
  },
];

const FALLBACK_STAYS: readonly LandingListingRow[] = [
  {
    id: "fallback-santorini",
    code: "Santorini",
    title: "Caldera Limestone Suites",
    meta: "3 nights · Breakfast included · Free cancellation",
    href: ROUTES.hotels,
  },
  {
    id: "fallback-copenhagen",
    code: "Copenhagen",
    title: "Bredgade Courtyard Hotel",
    meta: "2 nights · Check-in 15:00 · 4.9 guest rating",
    href: ROUTES.hotels,
  },
  {
    id: "fallback-lisbon",
    code: "Lisbon",
    title: "Casa da Estrela",
    meta: "4 nights · Quiet garden rooms · Upfront policies",
    href: ROUTES.hotels,
  },
];

const FALLBACK_ITINERARY: LandingItineraryShowcase = {
  id: "fallback-santorini-itinerary",
  headingMeta: "Santorini · 4 days",
  currencyLabel: "EUR to USD",
  title: "Four slow days across Santorini",
  rows: [
    { label: "Return flights · CPH to JTR", value: "€420" },
    { label: "Hotel stay · 4 nights", value: "€780" },
    { label: "Ferry and dining estimate", value: "€260" },
    { label: "Total estimate", value: "€1,460 · $1,591", tone: "total" },
  ],
  href: ROUTES.itineraries,
  isSample: true,
};

const FALLBACK_JOURNAL: LandingJournalShowcase = {
  featured: {
    id: "fallback-annecy",
    meta: "Annecy, France · 6 min read",
    title: "Postcards from the lake: five unhurried mornings in Haute-Savoie",
    excerpt: "Real notes and destination guides from fellow travellers.",
    href: ROUTES.journal,
  },
  list: [
    {
      id: "fallback-kyoto",
      meta: "Kyoto · 7 min read",
      title: "Early trains, wet cedar, and six quiet coffee counters before nine",
      excerpt: "",
      href: ROUTES.journal,
    },
    {
      id: "fallback-lisbon",
      meta: "Lisbon · 5 min read",
      title: "Packing one linen weekender for four days along the Tagus",
      excerpt: "",
      href: ROUTES.journal,
    },
    {
      id: "fallback-oaxaca",
      meta: "Oaxaca · 8 min read",
      title: "Keeping a travel budget across markets, small kitchens, and buses",
      excerpt: "",
      href: ROUTES.journal,
    },
  ],
  isSample: true,
};

function formatIsoDateOffset(daysFromNow: number): string {
  const now = new Date();
  const target = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromNow),
  );
  return target.toISOString().slice(0, 10);
}

function formatCentsUsd(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("en-US")}`;
  }
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function extractLocalClock(localTime: string): string {
  const match = localTime.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : localTime;
}

function formatFlightRow(
  flight: FlightSearchItem,
  airportMap: Map<string, AirportItem>,
): LandingListingRow {
  const depAirport = airportMap.get(flight.departure.iataCode);
  const arrAirport = airportMap.get(flight.arrival.iataCode);
  const fromLabel = depAirport?.city?.name ?? flight.departure.airportName;
  const toLabel = arrAirport?.city?.name ?? flight.arrival.airportName;
  const bagWeight = flight.cabins[0]?.freeBagWeight;

  const metaParts = [
    `${extractLocalClock(flight.departure.localTime)} local`,
    formatDuration(flight.durationMinutes),
    `From ${formatCentsUsd(flight.lowestSeatPrice)}`,
  ];
  if (bagWeight !== undefined) {
    metaParts.push(`${bagWeight}kg bag included`);
  }

  return {
    id: flight.id,
    code: `${flight.departure.iataCode} → ${flight.arrival.iataCode}`,
    title: `${fromLabel} to ${toLabel}`,
    meta: metaParts.join(" · "),
    href: `/flights?from=${flight.departure.iataCode}&to=${flight.arrival.iataCode}`,
  };
}

function formatHotelRow(hotel: HotelSearchItem): LandingListingRow {
  const metaParts = [
    `${hotel.nights} nights`,
    `${formatCentsUsd(hotel.totalStayPrice)} total`,
  ];
  if (hotel.averageRating > 0) {
    metaParts.push(`${hotel.averageRating.toFixed(1)} guest rating`);
  }

  return {
    id: hotel.id,
    code: hotel.city ?? hotel.country ?? "Featured",
    title: hotel.name,
    meta: metaParts.join(" · "),
    href: `/hotels/${hotel.id}`,
  };
}

function formatItineraryShowcase(
  itinerary: PublicItineraryDetail,
): LandingItineraryShowcase {
  const { budget } = itinerary;
  const { byCategory } = budget;
  const transportTotal = byCategory.inCityTransport + byCategory.intercityTransport;
  const rows: LandingBudgetRow[] = [];

  if (byCategory.accommodation > 0) {
    rows.push({
      label: `Accommodation · ${itinerary.dayCount} days`,
      value: formatAmount(byCategory.accommodation, budget.currency),
    });
  }
  if (byCategory.food > 0) {
    rows.push({
      label: "Dining & cafés",
      value: formatAmount(byCategory.food, budget.currency),
    });
  }
  if (byCategory.activities > 0) {
    rows.push({
      label: "Activities & entries",
      value: formatAmount(byCategory.activities, budget.currency),
    });
  }
  if (transportTotal > 0) {
    rows.push({
      label: "Local & intercity transport",
      value: formatAmount(transportTotal, budget.currency),
    });
  }

  rows.push({
    label: "Total estimate",
    value: formatAmount(budget.total, budget.currency),
    tone: "total",
  });

  const cityNames = [...new Set(itinerary.cityGroups.map((group) => group.city.name))];
  const placeLabel =
    cityNames.length > 0
      ? cityNames.slice(0, 2).join(" & ")
      : itinerary.countries.join(", ");

  return {
    id: itinerary.id,
    headingMeta: `${placeLabel} · ${itinerary.dayCount} ${itinerary.dayCount === 1 ? "day" : "days"}`,
    currencyLabel: `Converted to ${budget.currency}`,
    title: itinerary.title,
    rows,
    href: `/itineraries/${itinerary.id}`,
    isSample: false,
  };
}

function formatPostItem(post: PublicPostSummary): LandingStoryItem {
  const primaryTag = post.tags[0]
    ? post.tags[0].replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase())
    : "Journal";
  const engagement =
    post.likeCount > 0
      ? `${post.likeCount} ${post.likeCount === 1 ? "like" : "likes"}`
      : post.author.name;

  return {
    id: post.id,
    meta: `${primaryTag} · ${engagement}`,
    title: post.title,
    excerpt: post.excerpt,
    href: `/journal/${post.id}`,
  };
}

/**
 * Featured upcoming flights across signature corridors, sorted by lowest fare.
 * Cached with Next.js `use cache` (`minutes` profile) so seat availability stays fresh.
 */
export async function getLandingFlights(): Promise<LandingListingShowcase> {
  "use cache";
  cacheTag("landing-flights");

  try {
    const [page1, page2] = await Promise.all([
      listAirports({ page: 1 }),
      listAirports({ page: 2 }),
    ]);
    const airports = [...page1.items, ...page2.items];
    const airportMap = new Map(airports.map((a) => [a.iataCode, a]));

    const featuredCorridors: ReadonlyArray<{
      from: string;
      to: string;
      daysAhead: number;
    }> = [
      { from: "CPH", to: "LIS", daysAhead: 3 },
      { from: "NCE", to: "FCO", daysAhead: 4 },
      { from: "ATH", to: "JTR", daysAhead: 5 },
      { from: "CAI", to: "LHR", daysAhead: 4 },
    ];

    const searches = await Promise.all(
      featuredCorridors.map(async ({ from, to, daysAhead }) => {
        const dep = airportMap.get(from);
        const arr = airportMap.get(to);
        if (!dep || !arr) return null;
        const result = await searchFlights({
          departureAirportId: dep.id,
          arrivalAirportId: arr.id,
          departureDate: formatIsoDateOffset(daysAhead),
          passengers: 1,
          sortBy: "price",
          sortOrder: "asc",
          page: 1,
        });
        return result.outbound.items[0] ?? null;
      }),
    );

    const rows = searches
      .filter((item): item is FlightSearchItem => item !== null)
      .slice(0, 3)
      .map((flight) => formatFlightRow(flight, airportMap));

    if (rows.length === 0) {
      cacheLife({ stale: 300, revalidate: 30, expire: 300 });
      return { items: FALLBACK_FLIGHTS, isSample: true };
    }

    cacheLife("minutes");
    return { items: rows, isSample: false };
  } catch {
    cacheLife({ stale: 300, revalidate: 30, expire: 300 });
    return { items: FALLBACK_FLIGHTS, isSample: true };
  }
}

/**
 * Highest-rated available independent hotels for a 3-night stay next week.
 * Cached with `hours` profile since hotel ratings and catalogues change gradually.
 */
export async function getLandingHotels(): Promise<LandingListingShowcase> {
  "use cache";
  cacheTag("landing-hotels");

  try {
    const response = await searchHotels({
      checkIn: formatIsoDateOffset(7),
      checkOut: formatIsoDateOffset(10),
      guests: 2,
      rooms: 1,
      sortBy: "rating",
      sortOrder: "desc",
      limit: 3,
      page: 1,
    });

    if (response.items.length === 0) {
      cacheLife({ stale: 300, revalidate: 30, expire: 300 });
      return { items: FALLBACK_STAYS, isSample: true };
    }

    cacheLife("hours");
    return { items: response.items.slice(0, 3).map(formatHotelRow), isSample: false };
  } catch {
    cacheLife({ stale: 300, revalidate: 30, expire: 300 });
    return { items: FALLBACK_STAYS, isSample: true };
  }
}

/**
 * Most recently updated public itinerary with live converted USD budget breakdown.
 * Cached with `hours` profile to protect FXRatesAPI quota while staying current.
 */
export async function getLandingItinerary(): Promise<LandingItineraryShowcase> {
  "use cache";
  cacheTag("landing-itinerary");

  try {
    const page = await searchPublicItineraries({ page: 1 });
    const candidate = page.items.find((item) => item.dayCount > 0) ?? page.items[0];
    if (!candidate) {
      cacheLife({ stale: 300, revalidate: 30, expire: 300 });
      return FALLBACK_ITINERARY;
    }

    const detail = await getPublicItinerary(candidate.id, "USD");
    cacheLife("hours");
    return formatItineraryShowcase(detail);
  } catch {
    cacheLife({ stale: 300, revalidate: 30, expire: 300 });
    return FALLBACK_ITINERARY;
  }
}

/**
 * Most-engaged published story as the lead postcard feature, plus the next 3
 * stories for the editorial reading list.
 * Cached with `minutes` profile so new posts and likes surface promptly.
 */
export async function getLandingJournal(): Promise<LandingJournalShowcase> {
  "use cache";
  cacheTag("landing-journal");

  try {
    const page = await listPosts({ page: 1 });
    if (page.items.length === 0) {
      cacheLife({ stale: 300, revalidate: 30, expire: 300 });
      return FALLBACK_JOURNAL;
    }

    const ranked = [...page.items].sort(
      (a, b) =>
        b.likeCount + b.commentCount - (a.likeCount + a.commentCount) ||
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    const [lead, ...rest] = ranked;
    cacheLife("minutes");
    return {
      featured: formatPostItem(lead),
      list: rest.slice(0, 3).map(formatPostItem),
      isSample: false,
    };
  } catch {
    cacheLife({ stale: 300, revalidate: 30, expire: 300 });
    return FALLBACK_JOURNAL;
  }
}
