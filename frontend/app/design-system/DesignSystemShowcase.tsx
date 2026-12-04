"use client";

import { useState, type FormEvent } from "react";
import {
  AvatarChip,
  Badge,
  Breadcrumbs,
  Button,
  ButtonLink,
  Card,
  CardArrow,
  CardBody,
  CardFooter,
  CardHeader,
  CardLabel,
  CardMedia,
  CardStretchedLink,
  CardTitle,
  ChoiceCard,
  ChoiceStack,
  DataTable,
  Dialog,
  EmptyState,
  Eyebrow,
  FlightRoute,
  Heading,
  HoldBanner,
  IconToggleButton,
  Input,
  KpiDeck,
  LedgerList,
  LinkButton,
  MetaText,
  Navbar,
  Pagination,
  PopoverMenu,
  Prose,
  PullQuote,
  SegmentedControl,
  Select,
  SkeletonFooter,
  SkeletonStage,
  Subnav,
  Tag,
  Textarea,
  ToggleSwitch,
  Tooltip,
  useToast,
  type DataTableColumn,
  type HoldState,
} from "@/components/ui";

interface BookingRow {
  ref: string;
  traveller: string;
  route: string;
  dateUtc: string;
  status: "Confirmed" | "Pending";
  total: string;
}

const BOOKINGS: BookingRow[] = [
  {
    ref: "TRV-84K2",
    traveller: "Elena Rostova",
    route: "NA 412 · CPH → KIX",
    dateUtc: "2026-11-14",
    status: "Confirmed",
    total: "$1,640",
  },
  {
    ref: "TRV-79M1",
    traveller: "Henrik Solberg",
    route: "NA 208 · OSL → FCO",
    dateUtc: "2026-11-16",
    status: "Pending",
    total: "$620",
  },
];

function BookmarkIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M3.5 2.5h9v11l-4.5-3-4.5 3v-11Z" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5V8l2.5 1.5" />
    </svg>
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function DesignSystemShowcase() {
  const { toast } = useToast();

  // Interactive component states
  const [navMode, setNavMode] = useState<"guest" | "auth">("guest");
  const [subnavKey, setSubnavKey] = useState("overview");
  const [page, setPage] = useState(2);
  const [cabin, setCabin] = useState("business");
  const [modalOpen, setModalOpen] = useState(false);
  const [inspectedBooking, setInspectedBooking] = useState<BookingRow | null>(null);
  const [skeletonLoaded, setSkeletonLoaded] = useState(false);
  const [holdDemo, setHoldDemo] = useState<HoldState>("normal");

  const holdSeconds =
    holdDemo === "normal" ? 582 : holdDemo === "warning" ? 108 : 0;

  const bookingColumns: DataTableColumn<BookingRow>[] = [
    { key: "ref", header: "Reference", isRowHeader: true, render: (r) => r.ref },
    { key: "traveller", header: "Traveller", render: (r) => r.traveller },
    { key: "route", header: "Route", render: (r) => r.route },
    { key: "date", header: "Date (UTC)", tabular: true, render: (r) => r.dateUtc },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Badge tone={r.status === "Confirmed" ? "success" : "warning"}>
          {r.status}
        </Badge>
      ),
    },
    { key: "total", header: "Total", align: "numeric", render: (r) => r.total },
    {
      key: "action",
      header: "Action",
      align: "actions",
      render: (r) => (
        <LinkButton onClick={() => setInspectedBooking(r)}>Inspect</LinkButton>
      ),
    },
  ];

  const handleDemoSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) {
      toast("Check the highlighted field.");
      return;
    }
    toast("Traveller details validated.");
  };

  return (
    <main className="app-container py-12 grid gap-16">
      <header className="grid gap-3 border-b border-border-default pb-8">
        <Eyebrow>Next.js Component Library</Eyebrow>
        <Heading as="h1" scale="display">
          Trava Design System
        </Heading>
        <Prose variant="lead">
          All primitives, interactive states, and domain compositions built from centralised
          semantic tokens in <code>styles/tokens.css</code> and <code>styles/components.css</code>.
        </Prose>
      </header>

      {/* 1. BUTTONS & ACTIONS */}
      <section className="grid gap-5">
        <Heading as="h2">Buttons &amp; Actions</Heading>
        <Card>
          <CardBody>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                pendingLabel="Confirming…"
                doneLabel="Confirmed"
                onClick={() => sleep(1200)}
              >
                Confirm reservation
              </Button>
              <Button
                variant="secondary"
                doneLabel="Saved"
                onClick={() => sleep(140)}
              >
                Save to itinerary
              </Button>
              <Button
                variant="ghost"
                doneLabel="Copied"
                onClick={() => sleep(140)}
              >
                View fare rules
              </Button>
              <Button
                variant="destructive"
                doneLabel="Cancelled"
                showDoneCheck={false}
                onClick={() => {
                  toast("Reservation TRV-84K2 cancelled.", {
                    undoLabel: "Undo",
                    onUndo: () => toast("Cancellation undone."),
                  });
                }}
              >
                Cancel booking
              </Button>
              <IconToggleButton
                aria-label="Bookmark item"
                onPressedChange={(pressed) =>
                  toast(pressed ? "Saved to bookmarks." : "Removed from bookmarks.")
                }
              >
                <BookmarkIcon />
              </IconToggleButton>
              <Button variant="secondary" size="sm">
                Compact (sm)
              </Button>
              <LinkButton onClick={() => toast("Inline action triggered.")}>
                Inline link action
              </LinkButton>
            </div>
          </CardBody>
        </Card>
      </section>

      {/* 2. FORM CONTROLS */}
      <section className="grid gap-5">
        <Heading as="h2">Form Controls</Heading>
        <div className="grid gap-6 lg:grid-cols-2 items-start">
          <Card as="section">
            <CardBody>
              <form className="grid gap-5" noValidate onSubmit={handleDemoSubmit}>
                <Input
                  label="Contact email"
                  type="email"
                  required
                  placeholder="elena@trava.travel"
                  hint="Validates on blur and clears immediately as you fix it."
                  validationMessage="Enter a valid email address (e.g. name@domain.com)."
                />
                <Input
                  label="Mobile phone (Postel normalization)"
                  type="tel"
                  normalize="phone"
                  placeholder="+4531448920 (blur to format)"
                />
                <SegmentedControl
                  label="Preferred cabin"
                  value={cabin}
                  onChange={setCabin}
                  options={[
                    { value: "economy", label: "Economy" },
                    { value: "business", label: "Business" },
                    { value: "first", label: "First" },
                  ]}
                />
                <Select
                  label="Issuing country (7+ options → Select)"
                  defaultValue="DK"
                  options={[
                    { value: "AU", label: "Australia" },
                    { value: "CA", label: "Canada" },
                    { value: "DK", label: "Denmark" },
                    { value: "FR", label: "France" },
                    { value: "DE", label: "Germany" },
                    { value: "JP", label: "Japan" },
                    { value: "GB", label: "United Kingdom" },
                    { value: "US", label: "United States" },
                  ]}
                />
                <Textarea
                  label="Special requests"
                  maxLength={160}
                  showCounter
                  rows={2}
                  placeholder="Quiet room away from lift…"
                />
                <div>
                  <Button type="submit">Validate form</Button>
                </div>
              </form>
            </CardBody>
          </Card>

          <div className="grid gap-5">
            <Card>
              <CardBody>
                <CardLabel>Round Radio vs Square Checkbox</CardLabel>
                <ChoiceStack>
                  <ChoiceCard
                    type="radio"
                    name="fare-policy"
                    defaultChecked
                    title="Flexible change"
                    description="One free date change up to 48h before departure."
                  />
                  <ChoiceCard
                    type="radio"
                    name="fare-policy"
                    title="Fully refundable"
                    description="100% refund to original payment method."
                  />
                  <ChoiceCard
                    type="checkbox"
                    defaultChecked
                    title="Include 23 kg checked baggage"
                  />
                </ChoiceStack>
              </CardBody>
            </Card>

            <Card surface="linen">
              <CardBody>
                <CardLabel>Instant Toggle Switch</CardLabel>
                <ToggleSwitch
                  defaultChecked
                  title="Public itinerary visibility"
                  description="Takes effect immediately—no Save button."
                  onCheckedChange={(checked) =>
                    toast(`Public itinerary: ${checked ? "On" : "Off"}`)
                  }
                />
              </CardBody>
            </Card>
          </div>
        </div>
      </section>

      {/* 3. BADGES, TAGS & SURFACE CARDS */}
      <section className="grid gap-5">
        <Heading as="h2">Badges, Tags &amp; Surface Cards</Heading>
        <Card>
          <CardBody>
            <div className="flex flex-wrap gap-3">
              <Badge tone="success">Confirmed</Badge>
              <Badge tone="warning">Pending</Badge>
              <Badge tone="error">Cancelled</Badge>
              <Badge tone="accent">10m Hold</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Tag>Business</Tag>
              <Tag>Direct Flight</Tag>
              <Tag variant="muted">Guest</Tag>
              <Tag variant="accent">Registered User</Tag>
              <Tag variant="ink">Airline Mod</Tag>
              <Tag variant="ink">Hotel Mod</Tag>
              <Tag variant="ink">Administrator</Tag>
            </div>
          </CardBody>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2 items-start">
          <div className="grid gap-4">
            <Card>
              <CardBody>
                <CardLabel>Static · Hairline Containment</CardLabel>
                <CardTitle>Primary informational container</CardTitle>
                <p>Delimited by 1px subtle border on Elevated White.</p>
              </CardBody>
            </Card>
            <Card surface="linen" borderless>
              <CardBody>
                <CardLabel>Static · Recessed Linen</CardLabel>
                <CardTitle>Supporting summary surface</CardTitle>
                <p>Separates totals and policy notes cleanly via tonal offset.</p>
              </CardBody>
            </Card>
          </div>

          <Card interactive>
            <CardMedia aria-hidden="true">
              <Eyebrow>Kyoto · 35°N</Eyebrow>
              <MetaText tabular>DISPATCH 01 · 3:2 RATIO</MetaText>
            </CardMedia>
            <CardBody>
              <div className="flex items-center justify-between gap-2">
                <CardLabel>Interactive · Stretched-Link</CardLabel>
                <IconToggleButton
                  surface="card-nested"
                  aria-label="Bookmark dispatch"
                  onPressedChange={(pressed) =>
                    toast(pressed ? "Dispatch bookmarked." : "Bookmark removed.")
                  }
                >
                  <BookmarkIcon size={15} />
                </IconToggleButton>
              </div>
              <CardTitle>
                <CardStretchedLink href="#composition-dispatch">
                  Quiet bookshops and cedar baths in northern Kyoto
                </CardStretchedLink>
              </CardTitle>
              <p>Click anywhere on the card to navigate, or toggle bookmark independently.</p>
            </CardBody>
            <CardFooter>
              <MetaText>5 min read · 12 Nov</MetaText>
              <CardArrow />
            </CardFooter>
          </Card>
        </div>
      </section>

      {/* 4. NAVIGATION & OVERLAYS */}
      <section className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading as="h2">Navigation &amp; Overlays</Heading>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={navMode === "guest"}
              onClick={() => setNavMode("guest")}
            >
              Guest
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={navMode === "auth"}
              onClick={() => setNavMode("auth")}
            >
              Registered User
            </Button>
          </div>
        </div>

        <Navbar
          links={[
            { label: "Flights", href: "#composition-checkout", current: true },
            { label: "Hotels", href: "#composition-checkout" },
            { label: "Itineraries", href: "#composition-dispatch" },
            { label: "Journal", href: "#composition-dispatch" },
          ]}
          actions={
            navMode === "guest" ? (
              <>
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
                <Button variant="primary" size="sm">
                  Join
                </Button>
              </>
            ) : (
              <>
                <ButtonLink href="#composition-moderator" variant="ghost" size="sm">
                  My bookings
                </ButtonLink>
                <AvatarChip initials="ER" label="Signed in as Elena Rostova" />
              </>
            )
          }
        />

        <Card>
          <CardBody>
            <Subnav
              activeKey={subnavKey}
              onSelect={setSubnavKey}
              items={[
                { key: "overview", label: "Overview" },
                { key: "schedule", label: "Schedule" },
                { key: "budget", label: "Budget Ledger" },
                { key: "segments", label: "Booked Segments" },
              ]}
            />
            <Breadcrumbs
              items={[
                { label: "Home", href: "/" },
                { label: "Flights", href: "#composition-checkout" },
                { label: "CPH → KIX", href: "#composition-checkout" },
                { label: "Checkout" },
              ]}
            />
            <Pagination page={page} totalItems={84} onPageChange={setPage} />
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={() => setModalOpen(true)}>
                Open modal
              </Button>
              <Button
                variant="secondary"
                onClick={() => setInspectedBooking(BOOKINGS[0])}
              >
                Open drawer
              </Button>
              <PopoverMenu
                triggerLabel="Trip actions ▾"
                items={[
                  {
                    id: "dup",
                    label: "Duplicate itinerary",
                    onSelect: () => toast("Itinerary duplicated."),
                  },
                  {
                    id: "copy",
                    label: "Copy share link",
                    onSelect: () => toast("Share link copied."),
                  },
                  { id: "div", type: "divider" },
                  {
                    id: "archive",
                    label: "Archive itinerary",
                    danger: true,
                    onSelect: () =>
                      toast("Itinerary archived.", {
                        onUndo: () => toast("Archive undone."),
                      }),
                  },
                ]}
              />
              <Tooltip content="Flight times display in airport-local time; all timestamps store in UTC (GEN-06).">
                <Button variant="icon" aria-label="Timezone rule">
                  <ClockIcon />
                </Button>
              </Tooltip>
              <Button
                variant="ghost"
                onClick={() => toast("Draft saved to workspace.")}
              >
                Passive toast
              </Button>
            </div>
          </CardBody>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2 items-start">
          <EmptyState
            title="No saved itineraries yet"
            description="Start a new trip ledger or clone a public itinerary from the community journal."
            action={
              <Button size="sm" onClick={() => toast("New itinerary created.")}>
                Create itinerary
              </Button>
            }
          />
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <CardLabel>Zero-CLS Skeleton Parity</CardLabel>
              <LinkButton onClick={() => setSkeletonLoaded((v) => !v)}>
                {skeletonLoaded ? "Preview skeleton" : "Preview loaded"}
              </LinkButton>
            </div>
            <SkeletonStage loaded={skeletonLoaded}>
              <CardLabel>Kamo River · Kyoto</CardLabel>
              <CardTitle>Corner Cedar Suite</CardTitle>
              <MetaText>
                Quiet canal-facing courtyard suite with private soaking tub and breakfast.
              </MetaText>
              <SkeletonFooter>
                <span className="tabular-val">
                  <strong>$385</strong> / night
                </span>
                <Button variant="secondary" size="sm">
                  View rooms
                </Button>
              </SkeletonFooter>
            </SkeletonStage>
          </div>
        </div>
      </section>

      {/* 5. COMPOSITIONS */}
      <section id="composition-checkout" className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading as="h2">Composition A · Flight Hold &amp; Checkout Ledger</Heading>
          <div className="flex gap-2">
            {(["normal", "warning", "expired"] as const).map((state) => (
              <Button
                key={state}
                variant="ghost"
                size="sm"
                aria-pressed={holdDemo === state}
                onClick={() => setHoldDemo(state)}
              >
                Hold: {state}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr] items-start">
          <div className="grid gap-4">
            <HoldBanner
              remainingSeconds={holdSeconds}
              state={holdDemo}
              description={
                <>
                  Seat <strong>4A (Business)</strong> is reserved while you complete payment.
                </>
              }
            />
            <Card>
              <CardHeader
                label="Nordic Air · NA 412 · Airbus A350"
                title="Copenhagen → Osaka Kansai"
                accessory={<Tag>Business</Tag>}
              />
              <CardBody>
                <FlightRoute
                  departure={{ time: "14:20", label: "CPH · Local" }}
                  arrival={{ time: "10:05", label: "KIX · Local", dayOffset: "+1" }}
                  duration="11h 45m"
                  stopsLabel="Direct"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <MetaText>2 × 32 kg checked · Free cancellation up to 48h (UTC)</MetaText>
                  <Tag variant="muted">Single currency USD · PAY-04</Tag>
                </div>
              </CardBody>
            </Card>
          </div>

          <Card as="aside" surface="linen" aria-label="Checkout order summary">
            <CardHeader
              label="Receipt #TRV-84K2"
              title="Order summary"
              accessory={<Tag variant="muted">Stripe Test</Tag>}
            />
            <CardBody>
              <LedgerList
                rows={[
                  { label: "Base fare (1 × Business)", value: "$1,480.00" },
                  { label: "Checked baggage (2 × 32 kg)", value: "$140.00" },
                  { label: "Business cabin credit", value: "−$140.00", tone: "deduction" },
                  { label: "Airport taxes & fees", value: "+$160.00" },
                  { label: "Grand Total (USD)", value: "$1,640.00", tone: "total" },
                ]}
              />
            </CardBody>
            <CardFooter>
              <Button
                fullWidth
                disabled={holdDemo === "expired"}
                pendingLabel="Authorizing…"
                doneLabel="Paid"
                onClick={() => sleep(1200)}
              >
                Pay $1,640.00 USD
              </Button>
            </CardFooter>
          </Card>
        </div>
      </section>

      <section id="composition-dispatch" className="grid gap-5">
        <Heading as="h2">Composition B · Editorial Dispatch</Heading>
        <Card>
          <CardBody>
            <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr] items-start">
              <div className="grid gap-4">
                <Eyebrow>Journal Dispatch · Slow Travel</Eyebrow>
                <Heading as="h3" scale="h2">
                  Quiet bookshops and cedar baths in northern Kyoto
                </Heading>
                <PullQuote>
                  “A good itinerary is a light pencil sketch, never a timetable.”
                </PullQuote>
                <Prose>
                  Morning light enters through paper screens long before the main avenues wake.
                  Pick one neighbourhood for the morning, walk until your appetite catches up,
                  and leave the rest of the day open to weather and curiosity.
                </Prose>
              </div>

              <Card as="aside" surface="linen" borderless>
                <CardBody>
                  <CardLabel>Dispatch Ledger</CardLabel>
                  <LedgerList
                    rows={[
                      { label: "Author", value: "Maren Lindholm" },
                      { label: "Reading time", value: "5 min" },
                      { label: "Published", value: "12 Nov 2026" },
                    ]}
                  />
                  <div className="flex items-center gap-2 pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      doneLabel="Cloned"
                      onClick={() => sleep(150)}
                    >
                      Clone itinerary
                    </Button>
                    <IconToggleButton
                      aria-label="Bookmark story"
                      onPressedChange={(p) =>
                        toast(p ? "Story saved." : "Story removed.")
                      }
                    >
                      <BookmarkIcon size={15} />
                    </IconToggleButton>
                  </div>
                </CardBody>
              </Card>
            </div>
          </CardBody>
        </Card>
      </section>

      <section id="composition-moderator" className="grid gap-5">
        <Heading as="h2">Composition C · Scoped Moderator Dashboard Slice</Heading>
        <Card>
          <CardBody>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Tag variant="ink">Airline Mod</Tag>
                <strong>Nordic Air · NA</strong>
                <MetaText>Scoped to assigned airline</MetaText>
              </div>
              <MetaText tabular>Last 30 days · UTC</MetaText>
            </div>

            <KpiDeck
              items={[
                { label: "Booking Volume", value: "$86,420", delta: "+8.4% ↑", deltaTone: "positive" },
                { label: "Confirmed Bookings", value: "142", delta: "+12.1% ↑", deltaTone: "positive" },
                { label: "Cabin Load Factor", value: "84.6%", delta: "Steady", deltaTone: "neutral" },
              ]}
            />

            <DataTable
              ariaLabel="Recent bookings"
              columns={bookingColumns}
              rows={BOOKINGS}
              getRowKey={(row) => row.ref}
            />
          </CardBody>
        </Card>
      </section>

      {/* Native Modal Dialog */}
      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        label="Confirmation"
        title="Cancel reservation TRV-84K2?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Keep booking
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setModalOpen(false);
                toast("Reservation TRV-84K2 cancelled.");
              }}
            >
              Cancel reservation
            </Button>
          </>
        }
      >
        <p>
          Seat 4A on Nordic Air NA 412 will be released immediately and a full refund of{" "}
          <strong>$1,640.00 USD</strong> will be issued to your original payment method.
        </p>
      </Dialog>

      {/* Native Slide-Over Drawer */}
      <Dialog
        open={inspectedBooking !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedBooking(null);
        }}
        variant="drawer"
        label="Booking inspection"
        title={
          inspectedBooking
            ? `${inspectedBooking.ref} · Booking Ledger`
            : "Booking Ledger"
        }
        footer={
          <Button fullWidth onClick={() => setInspectedBooking(null)}>
            Done
          </Button>
        }
      >
        {inspectedBooking && (
          <LedgerList
            rows={[
              { label: "Traveller", value: inspectedBooking.traveller },
              { label: "Route", value: inspectedBooking.route },
              { label: "Date (UTC)", value: inspectedBooking.dateUtc },
              { label: "Total", value: inspectedBooking.total },
              { label: "Status", value: inspectedBooking.status },
            ]}
          />
        )}
      </Dialog>
    </main>
  );
}
