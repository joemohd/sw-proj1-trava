# Trava Frontend Rendering Strategy & Caching

Trava uses **Next.js 16** with `cacheComponents: true` and `partialPrefetching: true` (`frontend/next.config.ts`). Pages are **Server Components by default**, and each route separates **how/where it renders** from **what is cached**.

## 1. Rendering Strategies (Where & When)
- **Server-Rendered (Static via `"use cache"`)**: Public pages whose server-rendered output is reused across requests. Fast initial load and full SEO.
- **Static Shell + Dynamic SSR (`Suspense`)**: The outer page shell is static, while request-specific content (`searchParams`, `params`, or live inventory) streams on the server per request inside `<Suspense>` (with `connection()` when live data must bypass prerendering).
- **Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`)**: Private, authenticated data is preloaded on the server per request inside `<Suspense>` (avoiding client fetch waterfalls) and hydrated into interactive client components.
- **Static Shell + Client-Side (`'use client'`)**: A static outer shell is served immediately, and all data fetching and state management run in the browser using the user's active session.

## 2. Caching (What, Where & TTL)
- **Next.js Server Cache (`"use cache"`)**: Caches specific public data or server components in Next.js's server/data cache using `cacheLife` (`"minutes"`, `"hours"`, or custom `stale`/`revalidate`/`expire`) and `cacheTag` for targeted invalidation.
- **None**: No server-side caching — used for live inventory, search queries, payment/hold flows, and private user/moderator/admin data.

---

## 1. Landing Page

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/` | Server-Rendered (Static) | **Server (`"use cache"`)**: Featured flights, hotels, itinerary, and journal previews (`cacheLife` minutes–hours, tagged `landing-*`). | Public marketing page that needs instant loads and SEO without hitting the backend on every visit. |

---

## 2. Authentication Pages

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/(auth)/login` | Static Shell + Client-Side (`Suspense`) | **None** | Static shell wraps the interactive `LoginForm` client component, which reads redirect params and submits credentials from the browser. |
| `/(auth)/register` | Static Shell + Client-Side (`Suspense`) | **None** | Static shell wraps the interactive `RegisterForm` client component; registration is purely client-driven. |
| `/(auth)/reset-password` | Static Shell + Dynamic SSR (`Suspense`) + Client-Side | **None** (`robots: { index: false }`) | Unwraps the one-time `token` from `searchParams` on the server inside `<Suspense>` and passes it to `ResetPasswordForm` without caching sensitive tokens. |
| `/(auth)/verify-email` | Static Shell + Client-Side (`Suspense`) | **None** | Static shell wraps `VerifyEmailView`, which reads the verification token in the browser and calls the verification API. |

---

## 3. Public Flights & Booking Flow

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/flights` | Static Shell + Dynamic SSR (`connection()` + `Suspense`) | **Partial (`"use cache"`)**: Airport list (`getCachedAirports`, `cacheLife("hours")`, tag `flight-airports`). Flight search results are **uncached**. | Airports rarely change so they are cached on the server, while flight schedules, fares, and seat counts must be fetched live per `searchParams`. |
| `/flights/[id]` | Static Shell + Dynamic SSR (`Suspense`) | **None** (per-request `React.cache` only for `generateMetadata` dedupe) | Displays live flight schedules, cabin pricing, and remaining seat counts that cannot be served stale. |
| `/flights/book` | Static Shell + Dynamic SSR (`Suspense`) + Client-Side | **None** | Reads flight/passenger `searchParams` on the server and mounts `FlightBookingScreen` on the client to manage passenger forms and the 10-minute seat hold. |
| `/flights/book/[bookingId]/checkout` | Static Shell + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Unwraps `params`/`searchParams` in `<Suspense>` and mounts `PaymentCheckoutView` on the client for Stripe Elements and the live 10-minute hold countdown. |

---

## 4. Public Hotels

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/hotels` | Static Shell + Dynamic SSR (`connection()` + `Suspense`) | **Partial (`"use cache"`)**: City list (`getCachedCities`, `cacheLife("hours")`, tag `hotel-cities`). Hotel search results and rates are **uncached**. | City names are static reference data, while hotel availability and nightly rates depend on live `searchParams` and dates. |
| `/hotels/[id]` | Static Shell + Dynamic SSR (`connection()` + `Suspense`) | **Partial (`"use cache"`)**: Hotel profile & metadata (`getCachedHotel`, `cacheLife("minutes")`, tag `hotel-<id>`). Room availability & reviews are **uncached**. | Hotel descriptions/policies change rarely and support SEO, whereas room availability for selected dates must be live per request. |

---

## 5. Public Itineraries & Authors

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/itineraries` | Static Shell + Dynamic SSR (`Suspense`) | **Partial (`"use cache"`)**: Reference countries & cities (`cacheLife("hours")`, tags `reference-countries`/`reference-cities`). Search results are **uncached**. | Reference location lists are cached, while filtered/paginated public itineraries are queried dynamically from `searchParams`. |
| `/itineraries/[id]` | Static Shell + Server Content + Client Actions (`Suspense`) | **Server (`"use cache"`)**: Public itinerary body (`cacheLife("minutes")`, tag `itinerary-public:<id>`). | Public itinerary content is cached for fast reading and SEO, while interactive actions (like cloning/saving) run on the client. |
| `/authors/[id]` | Static Shell + Dynamic SSR (`Suspense`) | **Partial (`"use cache"`)**: Author profile (`cacheLife("hours")`, tag `journal-author:<id>`). Paginated posts/itineraries are **uncached**. | Author bio/profile is cached, while paginated lists stream per request based on `searchParams`. |

---

## 6. Public Travel Journal

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/journal` | Static Shell + Dynamic SSR (`Suspense`) | **Partial (`"use cache"`)**: Unfiltered feed (`!q`, `cacheLife("minutes")`, tag `journal-post`). Keyword searches (`q`) are **uncached**. | Browsing the public feed is fast via short-lived server caching, while keyword search queries stay live. |
| `/journal/tags/[tag]` | Static Shell + Dynamic SSR (`Suspense`) | **Server (`"use cache"`)**: Tag archive posts (`cacheLife("minutes")`, tag `journal-post`). | Tag archive pages are public and benefit from short-lived server caching while streaming behind a skeleton. |
| `/journal/[id]` | Static Shell + Server Content + Client Islands (`Suspense`) | **Server (`"use cache"`)**: Article body (`cacheLife("minutes")`, tag `journal-post:<id>`). Comments & likes are **uncached**. | Article content is cached for fast reads and SEO, while comments, likes, and author controls load dynamically on the client. |

---

## 7. User Account, Bookings & Payments

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/profile` | Static Shell + Client-Side | **None** | Private account settings fetched and updated in the browser with the user's session so personal data is never cached on the server. |
| `/dashboard` | Static Shell + Client-Side | **None** | Role-aware hub that reads the user's session in the browser to route or render role-specific shortcuts. |
| `/bookings` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads the user's flight and hotel bookings on the server inside `<Suspense>` for fast first paint without caching private records. |
| `/bookings/flights` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads paginated/filtered flight bookings on the server per request, keeping private booking data uncached. |
| `/bookings/flights/[id]` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads the specific flight booking and notice/refund query state on the server inside `<Suspense>` for immediate, secure rendering. |
| `/bookings/flights/[id]/change` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads the booking on the server, then mounts `ChangeFlightView` on the client for interactive flight rebooking. |
| `/bookings/flights/[id]/seats` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads the booking on the server, then mounts `SeatSelectionView` on the client for interactive seat selection. |
| `/bookings/hotels` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads grouped hotel reservations on the server inside `<Suspense>` for immediate display of upcoming and past stays. |
| `/bookings/hotels/[id]` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **Partial (`"use cache"`)**: Hotel city/country fallback (`getCachedCities`) if omitted. Reservation data is **uncached**. | Preloads the private reservation per request while reusing cached city metadata when needed. |
| `/bookings/hotels/[id]/pay` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads the reservation and policies on the server to verify ownership/hold status, then mounts `PaymentCheckoutView` on the client. |
| `/bookings/hotels/[id]/confirmation` | Dynamic SSR (Server-Preloaded) + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Preloads the confirmed hotel reservation on the server so the receipt renders immediately after payment. |
| `/payments/[type]/[bookingId]` | Static Shell + Dynamic SSR (`connection()` + `Suspense`) + Client-Side | **None** (`robots: { index: false }`) | Validates route params per request on the server (`connection()`), then runs live Stripe payment and hold timers on the client. |
| `/payments/confirmation/[paymentId]` | Static Shell + Dynamic SSR (`connection()` + `Suspense`) + Client-Side | **None** (`robots: { index: false }`) | Validates the payment ID per request (`connection()`) and fetches live payment confirmation status on the client. |
| `/payments/refunds/[refundId]` | Static Shell + Dynamic SSR (`connection()` + `Suspense`) + Client-Side | **None** (`robots: { index: false }`) | Validates the refund ID per request (`connection()`) and fetches live refund status on the client. |

---

## 8. User Itineraries & Journal Authoring

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/itineraries/mine` | Static Shell + Client-Side | **None** | Private list of the user's itineraries fetched in the browser with their session so drafts are never cached publicly. |
| `/itineraries/new` | Static Shell + Client-Side | **None** | Interactive creation form (`NewItineraryView`) managed entirely on the client. |
| `/itineraries/mine/[id]` | Static Shell + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Unwraps `[id]` in `<Suspense>` and renders `ItineraryDossierView` on the client to fetch and manage the private itinerary. |
| `/itineraries/mine/[id]/edit` | Static Shell + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Unwraps `[id]` in `<Suspense>` and mounts the interactive `ItineraryEditorView` on the client for editing days, items, and currency conversions. |
| `/journal/mine` | Static Shell + Client-Side | **None** | Private list of the user's published and draft posts loaded in the browser with authentication. |
| `/journal/new` | Static Shell + Client-Side | **None** | Interactive rich post editor (`NewPostView`) with image uploads and draft state on the client. |
| `/journal/[id]/edit` | Static Shell + Client-Side (`Suspense`) | **None** (`robots: { index: false }`) | Unwraps `[id]` in `<Suspense>` and mounts `EditPostView` on the client to load and edit the author's post. |

---

## 9. Airline Moderator Portal

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/airline/flights` | Static Shell + Client-Side | **None** | Role-scoped operational dashboard fetched on the client with moderator credentials. |
| `/airline/flights/[id]` | Static Shell + Client-Side (`Suspense`) | **None** | Unwraps `[id]` in `<Suspense>` and renders `AirlineFlightDetailView` on the client to edit schedules, cabins, and inspect live manifests. |
| `/airline/policies` | Static Shell + Client-Side | **None** | Interactive policy form authenticated and submitted from the browser. |
| `/airline/profile` | Static Shell + Client-Side | **None** | Interactive airline profile editor running in the browser with moderator auth. |

---

## 10. Hotel Moderator Portal

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/hotel/reservations` | Static Shell + Client-Side | **None** | Live, role-scoped reservation queue fetched and filtered in the browser. |
| `/hotel/rooms` | Static Shell + Client-Side | **None** | Interactive room-type CRUD table (`HotelRoomsView`) driven by client state and authenticated API calls. |
| `/hotel/availability` | Static Shell + Client-Side | **None** | Interactive date-blocking calendar (`HotelAvailabilityView`) relying on client state and live inventory updates. |
| `/hotel/policies` | Static Shell + Client-Side | **None** | Interactive policy editor for check-in/out and cancellation rules on the client. |
| `/hotel/profile` | Static Shell + Client-Side | **None** | Interactive hotel profile and photo manager running on the client. |
| `/hotel/reviews` | Static Shell + Client-Side | **None** | Interactive guest review moderation and reply interface loaded with moderator auth. |

---

## 11. Administrator Portal

| Route | Rendering Strategy | Caching | Why |
| :--- | :--- | :--- | :--- |
| `/admin/accounts` | Static Shell + Client-Side | **None** | Sensitive user/moderator management table requiring strict client-side admin auth and interactive actions. |
| `/admin/analytics` | Static Shell + Client-Side | **None** | Live platform metrics and charts loaded on the client with admin auth so internal data is never cached. |
| `/admin/audit-logs` | Static Shell + Client-Side | **None** | Paginated, filterable security audit log viewer queried on demand in the browser. |
| `/admin/bookings` | Static Shell + Client-Side | **None** | Platform-wide booking inspector queried and filtered on the client with admin auth. |
| `/admin/moderation` | Static Shell + Client-Side | **None** | Interactive queue for reviewing and resolving reported content on the client. |
| `/admin/providers` | Static Shell + Client-Side | **None** | Interactive admin management view for airlines and hotels on the client. |
