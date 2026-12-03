# Backend Endpoint Unit Test Data

Concise unit test data specification for backend endpoints and the functional requirements in `docs/functional-requirements.csv`. Endpoint tests below should be supplemented with the requirement-level scenarios in the final section; an endpoint's presence alone does not establish that every associated requirement is covered.

**Categories**
- **Normal**: Valid, typical input → accepted (`2xx`).
- **Abnormal**: Invalid format, missing required field, wrong role/unauthenticated, or invalid state → rejected (`4xx`).
- **Boundary**: Exact lower/upper valid limit (`2xx`) paired with just-outside-limit (`4xx`).
- **Extreme**: Largest/heaviest valid payload or combination accepted by the endpoint (`2xx`).

**Shared Conventions**
- Valid MongoId: `665f1c2e9b1e8a0012345678`; Invalid MongoId: `not-an-id`.
- Strong password: `>=8` chars, `<=72` chars, at least 1 letter and 1 digit (e.g., `Pass1234`).
- Monetary amounts for flights/hotels/payments are integer cents (`>= 1` or `>= 0`).
- Pagination defaults to `page=1`, page size `10` (unless noted).

---

## 1. Auth

### `POST /api/auth/register` (`ACC-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `{ fullName: "Sara Ali", emailAddress: "sara@example.com", username: "sara.ali", password: "Password1", acceptedTerms: true, countryOfOriginId: "<validId>" }` | `201` Created |
| Normal | Same payload with optional `phoneNumber: "+201234567890"` | `201` Created |
| Abnormal | `acceptedTerms: false` | `400` Bad Request |
| Abnormal | `emailAddress: "not-an-email"` | `400` Bad Request |
| Abnormal | `password: "onlyletters"` (no digit) or `"12345678"` (no letter) | `400` Bad Request |
| Abnormal | `username: "sara ali!"` (invalid characters) | `400` Bad Request |
| Abnormal | `phoneNumber: "01234567890"` (not E.164) | `400` Bad Request |
| Abnormal | Duplicate `emailAddress` or duplicate `username` | `409` Conflict |
| Boundary | `password` len 8 (`"Abcd1234"`) vs len 7 (`"Abcd123"`) | `201` / `400` |
| Boundary | `username` len 3 (`"abc"`) & 30 vs len 2 (`"ab"`) & 31 | `201` / `400` |
| Boundary | `fullName` len 100 vs len 101 | `201` / `400` |
| Extreme | `fullName` len 100, `emailAddress` len 254, `username` len 30, `password` len 72 (`"A".repeat(71)+"1"`), `phoneNumber: "+123456789012345"` | `201` Created |

### `GET /api/auth/verify-email` (`ACC-02`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `?token=<validSignedVerifyToken>` for unverified user | `200` OK (`isVerified=true`) |
| Normal | `?token=<validSignedVerifyToken>` for already verified user (idempotent) | `200` OK |
| Abnormal | Missing `token` query param | `400` Bad Request |
| Abnormal | Empty `token=""` | `400` Bad Request |
| Abnormal | Malformed/tampered JWT token | `400` Bad Request |
| Abnormal | Expired verification token | `400` Bad Request |
| Abnormal | Access token passed as verify token (wrong `type`) | `400` Bad Request |
| Abnormal | Token for deleted/non-existent user | `400` Bad Request |

### `POST /api/auth/login` (`ACC-04`, `ACC-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Valid `{ emailAddress, password }` for active `USER`, `ADMIN`, `HOTEL_MODERATOR`, `AIRLINE_MODERATOR` | `200` OK + httpOnly cookies |
| Normal | Account with `mustChangePassword: true` sending `{ emailAddress, password: "<temp>", newPassword: "NewPass123" }` | `200` OK + flag cleared |
| Abnormal | Wrong password (attempts 1–4) | `401` Unauthorized |
| Abnormal | Unknown email | `401` Unauthorized (same generic message) |
| Abnormal | Suspended or deactivated account (with valid password) | `403` Forbidden |
| Abnormal | `mustChangePassword: true` without `newPassword` | `403` Forbidden (`mustChangePassword: true`) |
| Abnormal | `mustChangePassword: true` with `newPassword === password` | `400` Bad Request |
| Abnormal | Invalid email format or empty password | `400` Bad Request |
| Boundary | 4th failed attempt vs 5th consecutive failed attempt | `401` / `423` Locked (15 min) |
| Boundary | `password` len 72 vs len 73 | `200` (if matching) / `400` |
| Extreme | Login on 4th failed attempt with valid password resets counter to 0 | `200` OK |

### `POST /api/auth/refresh` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Valid `refresh_token` httpOnly cookie for active user | `200` OK + rotated cookies |
| Abnormal | Missing `refresh_token` cookie | `401` Unauthorized (cookies cleared) |
| Abnormal | Already-used (rotated) refresh token | `401` Unauthorized |
| Abnormal | Expired refresh token | `401` Unauthorized |
| Abnormal | Suspended or deactivated user | `403` Forbidden |
| Abnormal | User with `mustChangePassword: true` | `403` Forbidden |
| Abnormal | Deleted user | `401` Unauthorized |

### `POST /api/auth/logout` (`ACC-06`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Valid `refresh_token` cookie | `200` OK (token revoked, cookies cleared) |
| Normal | Missing `refresh_token` cookie (already expired/logged out) | `200` OK (cookies cleared) |
| Normal | Unknown/already-revoked `refresh_token` cookie | `200` OK (idempotent) |
| Abnormal | Subsequent `POST /api/auth/refresh` with revoked token | `401` Unauthorized |

### `POST /api/auth/forgot-password` (`ACC-07`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Registered `emailAddress` | `200` OK (reset link sent) |
| Normal | Unregistered `emailAddress` | `200` OK (same generic message) |
| Normal | Second request for same email invalidates previous token | `200` OK |
| Abnormal | Invalid email format (`"bad-email"`) | `400` Bad Request |
| Abnormal | Missing `emailAddress` | `400` Bad Request |
| Abnormal | Unknown extra property (`{ emailAddress, extra: 1 }`) | `400` Bad Request |
| Boundary | `emailAddress` len 254 vs len 255 | `200` / `400` |

### `POST /api/auth/reset-password` (`ACC-07`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Valid unused reset `token` + `newPassword: "NewPass123"` | `200` OK (sessions revoked) |
| Abnormal | Missing `token` or empty `token` | `400` Bad Request |
| Abnormal | Weak `newPassword` (`"short1"`, `"nodigits"`, `"12345678"`) | `400` Bad Request |
| Abnormal | Expired reset token (>30 min) | `400` Bad Request |
| Abnormal | Already-used reset token (single-use) | `400` Bad Request |
| Abnormal | Superseded token (newer forgot-password requested) | `400` Bad Request |
| Boundary | `newPassword` len 8 vs len 7; len 72 vs len 73 | `200` / `400` |

### `PATCH /api/auth/change-password` (`ACC-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Any logged-in role with valid `currentPassword` + `newPassword: "NewPass99"` | `200` OK (other sessions signed out) |
| Abnormal | Unauthenticated (no cookie) | `401` Unauthorized |
| Abnormal | Wrong `currentPassword` | `400` Bad Request |
| Abnormal | `newPassword` equals `currentPassword` | `400` Bad Request |
| Abnormal | Weak `newPassword` | `400` Bad Request |
| Abnormal | Empty `currentPassword` | `400` Bad Request |
| Boundary | `newPassword` len 8 vs len 7; len 72 vs len 73 | `200` / `400` |

### `GET /api/auth/me` (`ACC-04`, `ACC-19`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Valid `access_token` cookie for `USER`, `ADMIN`, `HOTEL_MODERATOR`, `AIRLINE_MODERATOR` | `200` OK (profile returned) |
| Abnormal | No cookie | `401` Unauthorized |
| Abnormal | Bearer `Authorization` header instead of cookie | `401` Unauthorized |
| Abnormal | Expired or forged `access_token` | `401` Unauthorized |
| Abnormal | Stale `sessionVersion` (after admin reset) | `401` Unauthorized |
| Abnormal | Suspended or deactivated account | `403` Forbidden |
| Abnormal | `mustChangePassword: true` | `403` Forbidden |

---

## 2. Users

### `GET /api/users/me` (`ACC-11`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Authenticated `USER`, `ADMIN`, `HOTEL_MODERATOR`, or `AIRLINE_MODERATOR` | `200` OK (own profile only) |
| Abnormal | Unauthenticated | `401` Unauthorized |
| Abnormal | Suspended or deactivated user | `403` Forbidden |
| Abnormal | Deleted user in DB | `401` Unauthorized |

### `PATCH /api/users/me` (`ACC-09`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `{ fullName: "Omar Hassan", phoneNumber: "+201001234567", preferredCurrency: "USD" }` | `200` OK |
| Normal | Partial update (`{ preferredCurrency: "eur" }` → uppercased to `"EUR"`) | `200` OK |
| Abnormal | Unauthenticated | `401` Unauthorized |
| Abnormal | Empty `fullName: "   "` | `400` Bad Request |
| Abnormal | Invalid `phoneNumber: "12345"` (not E.164) | `400` Bad Request |
| Abnormal | Invalid `preferredCurrency: "US"` or `"USDD"` or `"123"` | `400` Bad Request |
| Abnormal | Attempt to modify forbidden fields (`role`, `status`, `emailAddress`) | `400` Bad Request (`forbidNonWhitelisted`) |
| Boundary | `fullName` len 100 vs len 101 | `200` / `400` |
| Boundary | `phoneNumber` 3 chars (`"+12"`) & 16 chars (`"+123456789012345"`) vs 17 chars | `200` / `400` |
| Extreme | All 3 editable fields at max valid length | `200` OK |

### `DELETE /api/users/me` (`ACC-12`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` with `{ confirm: true }` and no upcoming Confirmed bookings | `200` OK (deactivated, cookies cleared) |
| Normal | `USER` with only Past/Cancelled/Expired bookings and `{ confirm: true }` | `200` OK |
| Abnormal | Unauthenticated | `401` Unauthorized |
| Abnormal | `ADMIN`, `HOTEL_MODERATOR`, or `AIRLINE_MODERATOR` role | `403` Forbidden |
| Abnormal | `{ confirm: false }` or missing `confirm` | `400` Bad Request |
| Abnormal | `USER` with upcoming Confirmed flight booking | `409` Conflict |
| Abnormal | `USER` with upcoming Confirmed hotel booking | `409` Conflict |

---

## 3. Admin & Moderation

### `POST /api/admin/users/:id/reset-password` (`ACC-07a`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` resets `USER`, `HOTEL_MODERATOR`, or `AIRLINE_MODERATOR` with `{ temporaryPassword: "TempPass1" }` | `200` OK (`mustChangePassword=true`, sessions revoked) |
| Abnormal | Unauthenticated | `401` Unauthorized |
| Abnormal | Non-admin (`USER`, `HOTEL_MODERATOR`, `AIRLINE_MODERATOR`) | `403` Forbidden |
| Abnormal | Invalid `:id` (not MongoId) | `400` Bad Request |
| Abnormal | Weak `temporaryPassword` (`"weak"`) | `400` Bad Request |
| Abnormal | Non-existent target user `:id` | `404` Not Found |
| Abnormal | Attempt to reset another `ADMIN` account (if restricted) | `403` / `400` |
| Boundary | `temporaryPassword` len 8 vs len 7; len 72 vs len 73 | `200` / `400` |

### `POST /api/admin/moderators` (`ACC-13`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` creates `hotel moderator` linked to valid `providerId` (hotel) | `201` Created (`mustChangePassword=true`) |
| Normal | `ADMIN` creates `airline moderator` linked to valid `providerId` (airline) | `201` Created |
| Normal | `ADMIN` omits optional `username`, `phoneNumber`, `providerId`, `countryOfOriginId` | `201` Created (defaults applied) |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | `role: "admin"` or `role: "user"` | `400` Bad Request |
| Abnormal | Weak `temporaryPassword` | `400` Bad Request |
| Abnormal | `providerId` does not match role (e.g., hotel ID for airline moderator) or not found | `404` / `400` |
| Abnormal | Duplicate `emailAddress` or `username` | `409` Conflict |
| Boundary | `fullName` len 100 vs 101; `username` len 3 & 30 vs 2 & 31 | `201` / `400` |
| Extreme | All optional fields populated at max valid lengths | `201` Created |

### `GET /api/admin/accounts` (`ACC-14`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` with no query params (defaults to `page=1`, size `10`) | `200` OK |
| Normal | Filter by `search`, `role`, `status`, `page=2` | `200` OK |
| Abnormal | Unauthenticated | `401` Unauthorized |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `role` or `status` enum | `400` Bad Request |
| Abnormal | `page=0`, `page=-1`, `page=abc` | `400` Bad Request |
| Boundary | `search` len 100 vs len 101; `page=1` vs `page=0` | `200` / `400` |
| Extreme | `page=9999` (beyond last page → empty `items: []`) | `200` OK |

### `PATCH /api/admin/accounts/:id/suspend` (`ACC-15`, `ACC-16`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` suspends active `USER` or moderator with `{ reason: "Policy violation" }` | `200` OK (sessions revoked, audit logged) |
| Normal | `ADMIN` suspends without optional `reason` | `200` OK |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `:id` | `400` Bad Request |
| Abnormal | Non-existent user `:id` | `404` Not Found |
| Abnormal | Target is an `ADMIN` account | `403` / `400` |
| Abnormal | Already suspended account | `409` / `400` |
| Boundary | `reason` len 1000 vs len 1001 | `200` / `400` |

### `PATCH /api/admin/accounts/:id/reactivate` (`ACC-15`, `ACC-16`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` reactivates suspended `USER` or moderator with optional `reason` | `200` OK (audit logged) |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `:id` | `400` Bad Request |
| Abnormal | Non-existent user `:id` | `404` Not Found |
| Abnormal | Account is already `ACTIVE` | `409` / `400` |
| Boundary | `reason` len 1000 vs len 1001 | `200` / `400` |

### `PATCH /api/admin/providers/:type/:id/deactivate` (`ACC-15`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` deactivates `hotel` or `airline` (also accepts plural `hotels`/`airlines`) | `200` OK (notifies affected parties, audit logged) |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `:type` (e.g. `car`) | `400` Bad Request |
| Abnormal | Invalid `:id` | `400` Bad Request |
| Abnormal | Provider not found | `404` Not Found |
| Abnormal | Provider already inactive | `409` / `400` |
| Boundary | `reason` len 1000 vs len 1001 | `200` / `400` |

### `PATCH /api/admin/providers/:type/:id/reactivate` (`ACC-15`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` reactivates inactive `hotel` or `airline` | `200` OK (audit logged) |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `:type` or invalid `:id` | `400` Bad Request |
| Abnormal | Provider not found | `404` Not Found |
| Abnormal | Provider already active | `409` / `400` |
| Boundary | `reason` len 1000 vs len 1001 | `200` / `400` |

### `GET /api/admin/bookings` (`ACC-17`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` lists all bookings with default `page=1` | `200` OK |
| Normal | Filter by `type=flight` or `hotel`, `status=confirmed`, `from=2026-01-01`, `to=2026-12-31` | `200` OK |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `type`, invalid `status`, or invalid `from`/`to` date format | `400` Bad Request |
| Abnormal | `from` after `to` | `400` Bad Request |
| Boundary | `page=1` vs `page=0`; `from === to` (same day) | `200` / `400` |
| Extreme | Full ISO-8601 timestamps with timezone offsets in `from` and `to` | `200` OK |

### `GET /api/admin/audit-logs` (`GEN-07`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` lists audit logs (`page=1`) | `200` OK |
| Normal | Filter by `action`, `targetType`, `adminId`, `targetId`, `from`, `to` | `200` OK |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `action` or `targetType` enum | `400` Bad Request |
| Abnormal | Invalid `adminId` or `targetId` (not MongoId) | `400` Bad Request |
| Abnormal | Invalid `from`/`to` format or `from > to` | `400` Bad Request |
| Boundary | `page=1` vs `page=0` | `200` / `400` |

### `POST /api/reports` (`GEN-09`, Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` reports a `post`, `comment`, `review`, or `itinerary` with valid `targetId` and `reason` | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role (`ADMIN`/moderator) | `401` / `403` |
| Abnormal | Invalid `targetType` or invalid `targetId` | `400` Bad Request |
| Abnormal | Empty/whitespace `reason` | `400` Bad Request |
| Abnormal | Non-existent target content | `404` Not Found |
| Abnormal | Duplicate report by same user on same item | `409` Conflict |
| Boundary | `reason` len 1 & 1000 vs len 0 & 1001 | `201` / `400` |

### `GET /api/admin/reports` (`GEN-09`, `GEN-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` lists reports (defaults to `status=open`, `page=1`) | `200` OK |
| Normal | Filter by `status=resolved` / `dismissed` and `targetType=post` | `200` OK |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `status` or `targetType` | `400` Bad Request |
| Boundary | `page=1` vs `page=0` | `200` / `400` |

### `PATCH /api/admin/reports/:id` (`GEN-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` resolves open report with `action: "dismiss"`, `"hide"`, or `"delete"` + optional `note` | `200` OK (audit logged) |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `:id` or invalid `action` | `400` Bad Request |
| Abnormal | Report not found | `404` Not Found |
| Abnormal | Report already resolved | `409` / `400` |
| Boundary | `note` len 1000 vs len 1001 | `200` / `400` |

### `DELETE /api/admin/content/:type/:id` (`GEN-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` deletes a `post`, `comment`, `review`, or `itinerary` with optional `?reason=...` | `200` OK (audit logged) |
| Abnormal | Non-admin role | `403` Forbidden |
| Abnormal | Invalid `:type` or invalid `:id` | `400` Bad Request |
| Abnormal | Target content not found | `404` Not Found |
| Boundary | `reason` len 1000 vs len 1001 | `200` / `400` |

---

## 4. Airlines & Flights

### `POST /api/airlines` (`FLT-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` creates airline `{ name: "EgyptAir", iataCode: "MS", logoUrl: "https://cdn.example.com/ms.png", moderatorId: "<validId>" }` | `201` Created |
| Normal | 3-letter `iataCode: "egy"` (auto-uppercased to `"EGY"`) | `201` Created |
| Abnormal | Non-admin role (`AIRLINE_MODERATOR`, `USER`) | `403` Forbidden |
| Abnormal | Invalid `iataCode` (`"A"`, `"ABCD"`, `"1AB"`) | `400` Bad Request |
| Abnormal | Invalid `logoUrl` (`"file:///logo.png"`, `"not-a-url"`) | `400` Bad Request |
| Abnormal | Duplicate `iataCode` or moderator already assigned | `409` Conflict |
| Abnormal | Non-existent `moderatorId` or user is not `AIRLINE_MODERATOR` | `404` / `400` |
| Boundary | `name` len 120 vs len 121; `iataCode` len 2 & 3 vs len 1 & 4 | `201` / `400` |
| Extreme | `name` len 120 with alphanumeric 2-char `iataCode: "9W"` | `201` Created |

### `GET /api/airlines/:id` (`FLT-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Guest or authenticated user fetches existing active airline `:id` | `200` OK |
| Abnormal | Invalid `:id` (not MongoId) | `400` Bad Request |
| Abnormal | Non-existent airline `:id` | `404` Not Found |
| Abnormal | Deactivated airline `:id` (hidden from public) | `404` Not Found |

### `PATCH /api/airlines/:id` (`FLT-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` updates `{ name, iataCode, logoUrl }` | `200` OK |
| Normal | Partial update (`{ logoUrl: "https://cdn.example.com/new.png" }`) | `200` OK |
| Abnormal | Non-`AIRLINE_MODERATOR` (`ADMIN`, `USER`, `HOTEL_MODERATOR`) | `403` Forbidden |
| Abnormal | `AIRLINE_MODERATOR` assigned to a different airline | `403` Forbidden |
| Abnormal | Invalid `:id`, invalid `iataCode`, invalid `logoUrl`, or protected field (`moderatorId`, `status`) | `400` Bad Request |
| Abnormal | Duplicate `iataCode` belonging to another airline | `409` Conflict |
| Boundary | `name` len 120 vs len 121 | `200` / `400` |

### `GET /api/airlines/:id/baggage-policy` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch for existing airline `:id` | `200` OK |
| Abnormal | Invalid `:id` | `400` Bad Request |
| Abnormal | Airline not found | `404` Not Found |

### `PUT /api/airlines/:id/baggage-policy` (`FLT-04`, `FLT-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` sets `{ priceExtraBag: 5000, maxExtraBagCount: 3 }` | `200` OK |
| Abnormal | Unauthenticated or wrong role / wrong airline moderator | `401` / `403` |
| Abnormal | Non-integer `priceExtraBag: 50.5` or negative `maxExtraBagCount: -1` | `400` Bad Request |
| Abnormal | Airline not found | `404` Not Found |
| Boundary | `priceExtraBag: 1` vs `0`; `maxExtraBagCount: 0` vs `-1` | `200` / `400` |
| Extreme | `priceExtraBag: Number.MAX_SAFE_INTEGER`, `maxExtraBagCount: Number.MAX_SAFE_INTEGER` | `200` OK |

### `GET /api/airlines/:id/cancellation-policy` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch for existing airline `:id` | `200` OK |
| Abnormal | Invalid `:id` | `400` Bad Request |
| Abnormal | Airline not found | `404` Not Found |

### `PUT /api/airlines/:id/cancellation-policy` (`FLT-09`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` sets `{ tiers: [{ daysBeforeDeparture: 7, refundPercentage: 100 }, { daysBeforeDeparture: 2, refundPercentage: 50 }] }` | `200` OK |
| Normal | Empty `{ tiers: [] }` (non-refundable policy, 0% default) | `200` OK |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | Duplicate `daysBeforeDeparture` values in `tiers` | `400` Bad Request |
| Abnormal | Negative `daysBeforeDeparture` or `refundPercentage` | `400` Bad Request |
| Abnormal | Non-integer `refundPercentage: 50.5` | `400` Bad Request |
| Boundary | `refundPercentage: 0` & `100` vs `-1` & `101`; `daysBeforeDeparture: 0` vs `-1` | `200` / `400` |
| Boundary | 20 tiers (`MAX_CANCELLATION_TIERS`) vs 21 tiers | `200` / `400` |
| Extreme | 20 distinct tiers with `daysBeforeDeparture` from `0` to `365` | `200` OK |

### `GET /api/airports` (`FLT-02`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public request with no params (`page=1`) | `200` OK |
| Normal | Filter with `?search=CAI&page=1` | `200` OK |
| Abnormal | `page=0` or `page=-1` or `page=abc` | `400` Bad Request |
| Boundary | `search` len 100 vs len 101; `page=1` vs `page=0` | `200` / `400` |
| Extreme | `search` with no matching airports → empty `items: []` | `200` OK |

### `GET /api/flights/search` (`FLT-11`, `FLT-12`, `FLT-15`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | One-way: `?departureAirportId=<id1>&arrivalAirportId=<id2>&departureDate=2026-12-15&adults=1` | `200` OK |
| Normal | Round-trip with filters/sort: `returnDate=2026-12-22&adults=2&children=1&infants=1&cabin=Economy&minPrice=10000&maxPrice=200000&sortBy=price&sortOrder=asc&page=1` | `200` OK |
| Abnormal | Missing `departureAirportId`, `arrivalAirportId`, or `departureDate` | `400` Bad Request |
| Abnormal | `departureAirportId === arrivalAirportId` | `400` Bad Request |
| Abnormal | `returnDate` before `departureDate` or invalid date format (`2026/12/15`) | `400` Bad Request |
| Abnormal | `infants > adults` (e.g. `adults=1&infants=2`) | `400` Bad Request |
| Abnormal | `minPrice > maxPrice` or invalid `cabin` / `sortBy` / `sortOrder` | `400` Bad Request |
| Boundary | `adults=1` vs `0`; `children=0` vs `-1`; `infants === adults` vs `adults + 1`; `minPrice=0` vs `-1` | `200` / `400` |
| Extreme | `adults=9, children=0, infants=9, minPrice=0, maxPrice=99999999, page=1` | `200` OK |

### `GET /api/flights/:id` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch for existing scheduled flight `:id` (returns seat map & cabins) | `200` OK |
| Abnormal | Invalid `:id` | `400` Bad Request |
| Abnormal | Flight not found | `404` Not Found |

### `POST /api/flights` (`FLT-03`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` creates flight with valid airports, future `departureLocalTime < arrivalLocalTime`, `maxBagWeight: 32`, and 1 cabin (`Economy`, `layout: "ABC-DEF"`, `firstRow: 1`, `lastRow: 10`, `seatPrice: 25000`, `freeBagWeight: 23`) | `201` Created |
| Abnormal | Wrong role (`USER`, `ADMIN`, `HOTEL_MODERATOR`) or moderator of another airline | `403` Forbidden |
| Abnormal | `departureAirportId === arrivalAirportId` | `400` Bad Request |
| Abnormal | `arrivalLocalTime` not after `departureLocalTime` or past departure time | `400` Bad Request |
| Abnormal | Invalid `number` (`"AB12"`, `"12345"`), invalid `layout` (`"abc-def"`), or `firstRow > lastRow` | `400` Bad Request |
| Abnormal | `seatCount` mismatches `(lastRow - firstRow + 1) * seatsPerRow` or duplicate cabin names | `400` Bad Request |
| Abnormal | `freeBagWeight > maxBagWeight` or deactivated airline | `400` / `409` |
| Boundary | `number` len 1 (`"1"`) & 4 (`"9999"`) vs 0 & 5; `maxBagWeight` `1` & `100` vs `0` & `101`; `firstRow=1, lastRow=150` vs `151` | `201` / `400` |
| Boundary | `cabins` length `1` & `4` vs `0` & `5`; `seatPrice: 1` vs `0` | `201` / `400` |
| Extreme | 4 cabins (`First`, `Business`, `Premium Economy`, `Economy`), `lastRow=150`, 12 seats/row (`"ABCD-EFGH-IJKL"`), `maxBagWeight=100` | `201` Created |

### `POST /api/flights/:id/cabins` (`FLT-04`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` adds a new cabin (`Business`) with non-overlapping rows | `201` Created |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | Duplicate cabin `name` already on flight | `409` / `400` |
| Abnormal | Row range overlaps existing cabin or `firstRow > lastRow` | `400` / `409` |
| Abnormal | Flight not found or already cancelled/departed | `404` / `409` |
| Boundary | `seatPrice: 1` vs `0`; `freeBagCount: 0` vs `-1`; `freeBagWeight: 0` & `100` vs `-1` & `101` | `201` / `400` |

### `PATCH /api/flights/:id/cabins/:cabinId` (`FLT-04`, `FLT-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` updates `seatPrice`, `freeBagCount`, `freeBagWeight` | `200` OK |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | Flight or cabin not found | `404` Not Found |
| Abnormal | Reducing seats/rows below already-booked seats | `409` / `400` |
| Abnormal | `freeBagWeight > flight.maxBagWeight` or `seatPrice <= 0` | `400` Bad Request |
| Boundary | `seatPrice: 1` vs `0`; `freeBagWeight: 0` vs `-1` | `200` / `400` |

### `PATCH /api/flights/:id` (`FLT-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` reschedules `departureLocalTime` & `arrivalLocalTime` (notifies booked passengers) | `200` OK |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | `arrivalLocalTime <= departureLocalTime` or invalid local time format | `400` Bad Request |
| Abnormal | Flight not found or already cancelled/departed | `404` / `409` |
| Boundary | `maxBagWeight: 1` & `100` vs `0` & `101` | `200` / `400` |

### `POST /api/flights/:id/cancel` (`FLT-06`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` cancels scheduled flight (cancels confirmed bookings, initiates 100% refunds, notifies users) | `200` OK |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | Invalid `:id` or flight not found | `400` / `404` |
| Abnormal | Flight already cancelled or already departed | `409` Conflict |

### `GET /api/flights/:id/bookings` (`FLT-29`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` fetches paginated bookings & cabin occupancy (`page=1`) | `200` OK |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | Invalid `:id` or flight not found | `400` / `404` |
| Boundary | `page=1` vs `page=0` | `200` / `400` |

### `GET /api/flights/:id/passengers/export` (`FLT-29`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `AIRLINE_MODERATOR` exports CSV passenger manifest (`text/csv`) | `200` OK (CSV stream) |
| Normal | Flight with 0 bookings exports header-only CSV | `200` OK |
| Abnormal | Wrong role or moderator of another airline | `403` Forbidden |
| Abnormal | Invalid `:id` or flight not found | `400` / `404` |

---

## 5. Flight Bookings

### `POST /api/flight-bookings` (`FLT-19`, `FLT-21`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Verified `USER` books one-way flight with 1 adult passenger (`fullName`, `dateOfBirth: "1990-05-15"`, `passportNumber: "A12345678"`, `extraBagWeights: [20]`) | `201` Created (`Pending Payment`, 10-min hold) |
| Normal | Verified `USER` books round-trip (2 segments, reverse route, return after outbound arrival) with adult + child + infant | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role (`ADMIN`, moderator) | `401` / `403` |
| Abnormal | Unverified `USER` (`isVerified: false`, `ACC-02`) | `403` Forbidden |
| Abnormal | No adult passenger (only child/infant) or `infants > adults` | `400` Bad Request |
| Abnormal | Duplicate `passportNumber` among passengers or invalid `passportNumber` (`"A12"`, `"A123!"`) | `400` Bad Request |
| Abnormal | Round-trip with same flight twice, non-reverse route, or return before outbound arrival | `400` Bad Request |
| Abnormal | Extra bag heavier than cabin `freeBagWeight` or count > airline `maxExtraBagCount` | `400` Bad Request |
| Abnormal | Flight cancelled/departed, airline inactive, or insufficient seats | `409` Conflict |
| Boundary | `segments` len 1 & 2 vs 0 & 3; `passengers` len 1 & 9 vs 0 & 10; `passportNumber` len 5 & 20 vs 4 & 21 | `201` / `400` |
| Boundary | `fullName` len 1 & 100 vs 0 & 101; `extraBagWeights` item `1` & `100` vs `0` & `101` | `201` / `400` |
| Extreme | Round-trip (2 segments), 9 passengers (5 adults + 4 infants), each with max allowed extra bags | `201` Created |

### `POST /api/flight-bookings/hold` (`FLT-22`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Verified `USER` holds seats for 10 minutes (same payload as `POST /api/flight-bookings`) | `201` Created (`holdExpiresAt` = +10 min) |
| Abnormal | Unverified `USER` (`isVerified: false`, `ACC-02`) | `403` Forbidden |
| Abnormal | Non-`USER` role | `403` Forbidden |
| Abnormal | Concurrent hold exceeding remaining seats (atomic seat reservation fails) | `409` Conflict |
| Abnormal | Invalid segment/passenger payload | `400` Bad Request |
| Boundary | Last remaining seat held (`availableSeats === 1`) vs 0 seats left | `201` / `409` |

### `GET /api/flight-bookings` (`FLT-25`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` lists own bookings grouped into `upcoming`, `past`, `cancelled` (default page 1) | `200` OK |
| Normal | Explicit pagination `?upcomingPage=2&pastPage=1&cancelledPage=1` | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Boundary | `upcomingPage=1`, `pastPage=1`, `cancelledPage=1` vs `0` or `-1` | `200` / `400` |

### `GET /api/flight-bookings/:id` (`FLT-25`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` fetches own booking `:id` | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Different `USER` requesting another user's booking (`ACC-11`) | `404` / `403` |
| Abnormal | Invalid `:id` or booking not found | `400` / `404` |

### `GET /api/flight-bookings/:id/e-ticket` (`FLT-23`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` downloads e-ticket PDF (`application/pdf`) for `Confirmed` booking | `200` OK (PDF stream) |
| Abnormal | Non-owner `USER` or wrong role | `404` / `403` |
| Abnormal | Booking is `Pending Payment`, `Expired`, or `Cancelled` | `409` / `400` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `GET /api/flight-bookings/:id/cancellation` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` previews refund tier & refund amount for `Confirmed` booking | `200` OK |
| Abnormal | Non-owner `USER` or wrong role | `404` / `403` |
| Abnormal | Booking not `Confirmed` or already departed | `409` / `400` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `POST /api/flight-bookings/:id/cancel` (`FLT-26`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` cancels eligible `Confirmed` booking (releases seats, calculates tier refund) | `200` OK (`Cancelled`) |
| Normal | Cancellation when 0% refund tier applies (still cancels, `refundAmount: 0`) | `200` OK |
| Abnormal | Non-owner `USER` or wrong role | `404` / `403` |
| Abnormal | Booking already `Cancelled`, `Expired`, `Completed`, or flight already departed | `409` Conflict |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `PATCH /api/flight-bookings/:id/change-flight` (`FLT-27`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` changes segment `0` to another scheduled flight on same airline/route (same/lower price or fare difference) | `200` OK |
| Normal | Round-trip change on `segmentIndex: 1` | `200` OK |
| Abnormal | Non-owner `USER` or wrong role | `404` / `403` |
| Abnormal | Invalid `flightId` or `segmentIndex: 2` / `-1` | `400` Bad Request |
| Abnormal | Target flight is same flight, different route/airline, departed, or lacks seats | `400` / `409` |
| Abnormal | Booking not `Confirmed` | `409` Conflict |
| Boundary | `segmentIndex: 0` & `1` vs `-1` & `2` | `200` / `400` |

### `PATCH /api/flight-bookings/:id/seat` (`FLT-28`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` selects seat via `{ segmentIndex: 0, passengerIndex: 0, seat: "12A" }` | `200` OK |
| Normal | Owner `USER` selects seat via `{ row: 12, column: "A" }` or batch `{ seats: [...] }` | `200` OK |
| Abnormal | Non-owner `USER` or wrong role | `404` / `403` |
| Abnormal | Seat already taken by another passenger or outside booked cabin rows/columns | `409` / `400` |
| Abnormal | Invalid `seat: "0A"` / `"12AA"`, `column: "AB"`, `row: 0`, or empty `seats: []` | `400` Bad Request |
| Abnormal | Booking not `Confirmed` or `passengerIndex` out of range / infant passenger | `409` / `400` |
| Boundary | `segmentIndex: 0` & `1` vs `-1` & `2`; `row: 1` vs `0`; `passengerIndex: 0` vs `-1` | `200` / `400` |
| Extreme | Batch `seats` assigning seats for all 9 seated passengers across both round-trip segments (18 assignments) | `200` OK |

---

## 6. Hotels

### `POST /api/hotels` (`HTL-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `ADMIN` creates hotel `{ name: "Nile View", address: "12 Corniche", cityId, countryId, moderatorId, starClass: 5, description: "...", imageUrls: ["https://cdn.example.com/h1.jpg"], amenities: ["WiFi", "Pool"] }` | `201` Created |
| Normal | Minimal payload omitting optional `description`, `imageUrls`, `amenities` | `201` Created |
| Abnormal | Non-admin (`HOTEL_MODERATOR`, `USER`) | `403` Forbidden |
| Abnormal | Invalid `cityId`, `countryId`, or `moderatorId`, or `cityId` not in `countryId` | `400` / `404` |
| Abnormal | `imageUrls` containing non-http(s) URL or duplicates | `400` Bad Request |
| Abnormal | Duplicate `amenities` (case-insensitive `["WiFi", "wifi"]`) or moderator already assigned | `400` / `409` |
| Boundary | `starClass: 1` & `5` vs `0` & `6`; `name` len 120 vs 121; `address` len 300 vs 301; `description` len 2000 vs 2001 | `201` / `400` |
| Boundary | `imageUrls` len 5 vs 6; `amenities` len 50 vs 51; amenity len 50 vs 51 | `201` / `400` |
| Extreme | `name` 120 chars, `address` 300 chars, `description` 2000 chars, 5 unique `imageUrls`, 50 unique 50-char `amenities` | `201` Created |

### `PATCH /api/hotels/:id` (`HTL-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` updates `{ name, description, starClass, amenities, imageUrls }` | `200` OK |
| Abnormal | Non-`HOTEL_MODERATOR` (`ADMIN`, `USER`) or moderator of another hotel | `403` Forbidden |
| Abnormal | Invalid `:id`, invalid `starClass`, or protected field (`moderatorId`, `status`) | `400` Bad Request |
| Abnormal | Hotel not found | `404` Not Found |
| Boundary | `starClass: 1` & `5` vs `0` & `6`; `imageUrls` len 5 vs 6; `amenities` len 50 vs 51 | `200` / `400` |

### `GET /api/hotels/search` (`HTL-11`, `HTL-12`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public search `?city=Cairo&checkIn=2026-12-10&checkOut=2026-12-14&guests=2` | `200` OK |
| Normal | With filters/sort: `country=EG&rooms=2&minPrice=5000&maxPrice=50000&minRating=4&sortBy=price&sortOrder=asc&page=1&limit=10` | `200` OK |
| Abnormal | Missing `checkIn`, `checkOut`, or `guests` | `400` Bad Request |
| Abnormal | `checkOut <= checkIn` or invalid date format (`12-10-2026`) | `400` Bad Request |
| Abnormal | `minPrice > maxPrice`, invalid `sortBy`, or invalid `sortOrder` | `400` Bad Request |
| Boundary | `guests=1` vs `0`; `rooms=1` vs `0`; `minPrice=0` vs `-1`; `minRating=1` & `5` vs `0` & `6`; `limit=1` & `100` vs `0` & `101` | `200` / `400` |
| Extreme | `rooms=10, guests=20, minPrice=0, maxPrice=99999999, limit=100` | `200` OK |

### `GET /api/hotels/:id` (`HTL-02`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch for active hotel `:id` | `200` OK |
| Normal | With optional `?checkIn=2026-12-10&checkOut=2026-12-14` | `200` OK |
| Abnormal | Invalid `:id` or invalid `checkIn`/`checkOut` format | `400` Bad Request |
| Abnormal | `checkOut <= checkIn` | `400` Bad Request |
| Abnormal | Hotel not found or deactivated | `404` Not Found |

### `GET /api/hotels/:id/rooms/available` (`HTL-15`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch `?checkIn=2026-12-10&checkOut=2026-12-14&guests=2` | `200` OK |
| Normal | Without optional `guests` param | `200` OK |
| Abnormal | Missing `checkIn`/`checkOut` or `checkOut <= checkIn` | `400` Bad Request |
| Abnormal | Invalid `:id` or hotel not found / inactive | `400` / `404` |
| Boundary | `guests=1` vs `0`; 1-night stay (`checkOut = checkIn + 1 day`) vs same-day (`checkOut === checkIn`) | `200` / `400` |

### `GET /api/hotels/:id/reviews` (`HTL-24`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch with default pagination (`page=1, limit=10`) | `200` OK |
| Normal | Explicit `?page=2&limit=20` | `200` OK |
| Abnormal | Invalid `:id` or hotel not found | `400` / `404` |
| Boundary | `page=1` vs `0`; `limit=1` & `100` vs `0` & `101` | `200` / `400` |

### `GET /api/hotels/:id/reservations` (`HTL-22`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` lists hotel reservations (default `page=1, limit=20`) | `200` OK |
| Normal | Filter by `?status=confirmed&page=1&limit=10` | `200` OK |
| Abnormal | Unauthenticated, non-`HOTEL_MODERATOR`, or moderator of another hotel | `401` / `403` |
| Abnormal | Invalid `status` enum or invalid `:id` | `400` Bad Request |
| Boundary | `page=1` vs `0`; `limit=1` & `100` vs `0` & `101` | `200` / `400` |

### `POST /api/hotels/:id/rooms` (`HTL-03`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` creates `{ number: 205, type: "Deluxe Suite", bedCount: 2, maxOccupancy: 4, pricePerNight: 14550 }` | `201` Created |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | Duplicate room `number` within the same hotel | `409` Conflict |
| Abnormal | Non-integer `pricePerNight: 145.5` or missing required fields | `400` Bad Request |
| Boundary | `number: 1` vs `0`; `bedCount: 1` vs `0`; `maxOccupancy: 1` vs `0`; `pricePerNight: 1` vs `0`; `type` len 100 vs 101 | `201` / `400` |
| Extreme | `type` len 100, `pricePerNight: 99999999`, `maxOccupancy: 20` | `201` Created |

### `POST /api/hotels/:id/rooms/:roomId/availability` (`HTL-04`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` adds `{ startDate: "2026-12-01", endDate: "2026-12-31" }` | `201` / `200` OK |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | `endDate < startDate` or invalid date format | `400` Bad Request |
| Abnormal | Hotel or room not found | `404` Not Found |
| Boundary | Single-day range (`startDate === endDate`) vs `endDate < startDate` | `201` / `400` |

### `PATCH /api/hotels/:id/rooms/:roomId` (`HTL-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` updates `pricePerNight`, `bedCount`, `maxOccupancy`, `availability` | `200` OK |
| Normal | Deactivates room (`status: "inactive"`) when no active/protected reservations exist | `200` OK |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | Deactivating room (`status: "inactive"`) while Confirmed/Pending reservations exist | `409` Conflict |
| Abnormal | Invalid `status`, `pricePerNight <= 0`, or invalid `availability` range | `400` Bad Request |
| Boundary | `bedCount: 1` vs `0`; `maxOccupancy: 1` vs `0`; `pricePerNight: 1` vs `0` | `200` / `400` |

### `PATCH /api/hotels/:id/rooms/:roomId/availability` (`HTL-05`, `HTL-06`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` blocks dates `{ startDate: "2026-12-10", endDate: "2026-12-12", action: "block" }` | `200` OK |
| Normal | Unblocks previously blocked dates with `action: "unblock"` | `200` OK |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | Blocking dates that overlap an existing Confirmed/Pending reservation | `409` Conflict |
| Abnormal | Invalid `action` (`"delete"`) or `endDate < startDate` | `400` Bad Request |
| Abnormal | Hotel or room not found | `404` Not Found |

### `DELETE /api/hotels/:id/rooms/:roomId` (`HTL-06`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` deletes room with no active/protected reservations | `200` OK |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | Room has existing Confirmed/Pending reservations | `409` Conflict |
| Abnormal | Invalid `:id`/`:roomId` or room not found | `400` / `404` |

### `GET /api/hotels/:id/availability` (`HTL-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` queries `?startDate=2026-12-01&endDate=2026-12-31` | `200` OK |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | Missing `startDate`/`endDate`, invalid format, or `endDate < startDate` | `400` Bad Request |
| Abnormal | Hotel not found | `404` Not Found |
| Boundary | `startDate === endDate` vs `endDate < startDate` | `200` / `400` |

### `PUT /api/hotels/:id/policies` (`HTL-09`, `HTL-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` sets `{ checkInTime: "15:00", checkOutTime: "11:00", cancellationTiers: [{ daysBeforeCheckIn: 7, refundPercentage: 100 }, { daysBeforeCheckIn: 2, refundPercentage: 50 }] }` | `200` OK |
| Normal | Empty `cancellationTiers: []` | `200` OK |
| Abnormal | Wrong role or moderator of another hotel | `403` Forbidden |
| Abnormal | Invalid time (`"24:00"`, `"15:60"`, `"3:00 PM"`) | `400` Bad Request |
| Abnormal | Duplicate `daysBeforeCheckIn` thresholds in `cancellationTiers` | `400` Bad Request |
| Boundary | `checkInTime: "00:00"` & `"23:59"` vs `"24:00"`; `daysBeforeCheckIn: 0` vs `-1`; `refundPercentage: 0` & `100` vs `-1` & `101` | `200` / `400` |

---

## 7. Hotel Bookings & Reviews

### `POST /api/hotel-bookings` (`HTL-16`, `HTL-18`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Verified `USER` reserves 1 room `{ hotelId, checkIn: "2026-12-10", checkOut: "2026-12-14", rooms: [{ roomId, adults: 2, childAges: [5] }] }` | `201` Created (`Pending Payment`, 10-min hold) |
| Normal | Verified `USER` reserves multiple rooms atomically in the same hotel | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Unverified `USER` (`isVerified: false`, `ACC-02`) | `403` Forbidden |
| Abnormal | `checkOut <= checkIn` or `checkIn` in the past | `400` Bad Request |
| Abnormal | No adults across booking (`adults: 0`), empty room (`adults: 0, childAges: []`), duplicate `roomId`, or guests > `room.maxOccupancy` | `400` Bad Request |
| Abnormal | Hotel inactive/not found, room not in hotel, or any room blocked/overlapping another hold/booking (all-or-nothing) | `404` / `409` |
| Boundary | `rooms` len 1 & 10 vs 0 & 11; `childAges` item `0` & `17` vs `-1` & `18`; `adults` `0` & `20` vs `-1` & `21` | `201` / `400` |
| Extreme | 10 rooms booked in one request, each at `maxOccupancy` with adults + children aged `0` and `17` | `201` Created |

### `GET /api/hotel-bookings` (`HTL-20`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` lists own hotel bookings (grouped/paginated) | `200` OK |
| Normal | `USER` with 0 bookings returns empty lists | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Boundary | `page=1` vs `page=0` (if paginated query supported) | `200` / `400` |

### `GET /api/hotel-bookings/:id` (`HTL-20`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` fetches own hotel booking `:id` | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Different `USER` requesting another user's booking (`ACC-11`) | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `POST /api/hotel-bookings/:id/cancel` (`HTL-21`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` cancels eligible `Confirmed` hotel booking (releases dates, computes tier refund) | `200` OK |
| Normal | Cancellation when 0% refund tier applies | `200` OK |
| Abnormal | Non-owner `USER` or wrong role | `404` / `403` |
| Abnormal | Booking not `Confirmed` (`Pending Payment`, `Cancelled`, `Expired`, `Completed`) or check-in already passed | `409` Conflict |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `POST /api/hotel-bookings/:id/review` (`HTL-23`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` submits `{ rating: 5, comment: "Great stay!" }` for a `Completed` stay | `201` Created |
| Normal | Rating-only review omitting optional `comment` | `201` Created |
| Abnormal | Non-owner `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Booking not `Completed` (`Confirmed`, `Cancelled`, `Pending Payment`) | `409` / `400` |
| Abnormal | Duplicate review for same booking | `409` Conflict |
| Boundary | `rating: 1` & `5` vs `0` & `6` & `4.5`; `comment` len 1000 vs 1001 | `201` / `400` |
| Extreme | `rating: 5`, `comment` len 1000 | `201` Created |

### `PATCH /api/reviews/:id` (`HTL-23`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` updates `{ rating: 4, comment: "Updated review" }` | `200` OK |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Invalid `:id` or review not found | `400` / `404` |
| Boundary | `rating: 1` & `5` vs `0` & `6`; `comment` len 1000 vs 1001 | `200` / `400` |

### `DELETE /api/reviews/:id` (`HTL-23`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` deletes own review `:id` | `200` OK |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Invalid `:id` or review not found | `400` / `404` |

### `POST /api/reviews/:id/reply` (`HTL-26`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Assigned `HOTEL_MODERATOR` replies `{ text: "Thank you for staying with us!" }` to a review of their hotel | `201` / `200` OK |
| Abnormal | Non-`HOTEL_MODERATOR` (`USER`, `ADMIN`, `AIRLINE_MODERATOR`) | `403` Forbidden |
| Abnormal | `HOTEL_MODERATOR` replying to a review for another hotel | `403` Forbidden |
| Abnormal | Duplicate reply on already-replied review (if single reply enforced) or review not found | `409` / `404` |
| Boundary | `text` len 1 & 1000 vs len 0 & 1001 | `201` / `400` |

---

## 8. Payments & Refunds

### `GET /api/bookings/:type/:id/policies` (`PAY-02`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` fetches policies for `type: "flight"` or `type: "hotel"` booking `:id` | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Different `USER` requesting another user's booking | `404` Not Found |
| Abnormal | Invalid `:type` (`"car"`) or invalid `:id` | `400` Bad Request |
| Abnormal | Booking not found | `404` Not Found |

### `POST /api/bookings/:type/:id/accept-policies` (`PAY-02`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` sends `{ accepted: true }` for `Pending Payment` booking within hold | `200` OK (`policiesAcceptedAt` recorded) |
| Abnormal | Non-`USER` role or another user's booking | `403` / `404` |
| Abnormal | `{ accepted: false }` or missing `accepted` | `400` Bad Request |
| Abnormal | Booking not `Pending Payment` or hold already expired | `409` Conflict |
| Abnormal | Invalid `:type` or invalid `:id` | `400` Bad Request |

### `POST /api/payments` (`PAY-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` pays for `Pending Payment` flight or hotel booking with accepted policies (`{ bookingType: "flight", bookingId }`) | `201` Created (`clientSecret`) |
| Normal | Test mode confirmation with `testPaymentMethod: "pm_card_visa"` | `201` Created (`Confirmed` + reference) |
| Abnormal | Non-`USER` role or another user's booking | `403` / `404` |
| Abnormal | Policies not accepted yet (`PAY-02`) | `409` Conflict |
| Abnormal | Booking not `Pending Payment` or 10-min hold expired | `409` Conflict |
| Abnormal | Declined test card (`testPaymentMethod: "pm_card_chargeDeclined"`) → booking stays `Pending Payment` | `201` / `402` (unconfirmed) |
| Abnormal | Invalid `bookingType`, invalid `bookingId`, or unknown `testPaymentMethod` | `400` Bad Request |

### `POST /api/payments/:id/retry` (`PAY-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` retries failed payment `pi_...` while hold is still valid | `200` OK |
| Abnormal | Non-`USER` role or another user's payment | `403` / `404` |
| Abnormal | Invalid `:id` (does not match `/^pi_[A-Za-z0-9]+$/`) | `400` Bad Request |
| Abnormal | Payment already succeeded, hold expired, or Stripe status not retryable | `409` Conflict |
| Abnormal | Payment not found | `404` Not Found |

### `GET /api/payments/:id` (`PAY-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` reads payment status `pi_...` (reconciled with Stripe) | `200` OK |
| Abnormal | Non-`USER` role or another user's payment | `403` / `404` |
| Abnormal | Invalid `:id` (not `pi_...`) | `400` Bad Request |
| Abnormal | Payment not found | `404` Not Found |

### `POST /api/payments/webhook` (`PAY-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Valid `stripe-signature` + raw body for `payment_intent.succeeded` (confirms booking if hold valid) | `200` OK (`{ received: true }`) |
| Normal | Valid signature for `payment_intent.payment_failed` or `refund.updated` | `200` OK |
| Normal | Duplicate webhook event (idempotent handling) | `200` OK |
| Abnormal | Missing `stripe-signature` header | `400` Bad Request |
| Abnormal | Invalid/forged signature or tampered body | `400` Bad Request |
| Abnormal | `payment_intent.succeeded` arriving after hold expired (does not confirm expired booking) | `200` OK (handled safely) |

### `GET /api/refunds/:id` (`PAY-03`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` checks refund `:id` (`Pending`, `Refunded`, or `Failed`) | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Another user's refund (`ACC-11`) | `404` Not Found |
| Abnormal | Invalid `:id` or refund not found | `400` / `404` |

---

## 9. Itineraries & Items

### `POST /api/itineraries` (`ITN-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` creates `{ title: "Egypt Trip", countries: ["EG"], startDate: "2026-12-01" }` (defaults to private) | `201` Created |
| Normal | Multi-country lowercase codes `{ countries: ["eg", "ae"] }` (uppercased) | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Empty `title`, empty `countries: []`, duplicate `countries: ["EG", "EG"]`, or unknown/invalid country code (`"ZZ"`, `"EGY"`) | `400` Bad Request |
| Abnormal | Invalid `startDate` (`"2026-02-30"`, `"not-a-date"`) | `400` Bad Request |
| Boundary | `title` len 1 & 100 vs len 0 & 101; `countries` len 1 vs 0 | `201` / `400` |
| Extreme | `title` len 100 with 10 distinct seeded country codes | `201` Created |

### `GET /api/itineraries` (`ITN-03`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` lists own itineraries (private + public, default `page=1`) | `200` OK |
| Normal | Explicit `?page=2` | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Boundary | `page=1` vs `page=0` or `-1` | `200` / `400` |

### `GET /api/itineraries/:id` (`ITN-03`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` fetches own itinerary `:id` (with derived day dates & city groups) | `200` OK |
| Abnormal | Non-owner `USER` (`ACC-11`) or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `PATCH /api/itineraries/:id` (`ITN-01`, `ITN-20`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` updates `title`, `countries`, `startDate` (recomputes day dates), `visibility: "public"` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `visibility` enum, invalid `startDate`, or removing a country still used by existing days | `400` / `409` |
| Boundary | `title` len 1 & 100 vs len 0 & 101 | `200` / `400` |

### `DELETE /api/itineraries/:id` (`ITN-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` deletes own itinerary (existing clones remain unaffected) | `200` / `204` |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `POST /api/itineraries/:id/days` (`ITN-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` adds day `{ cityId: "<cityInItineraryCountry>", notes: "Pyramids day" }` | `201` Created (dayNumber & date derived) |
| Normal | Without optional `notes` | `201` Created |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `cityId` or city not belonging to itinerary's countries | `400` / `404` |
| Boundary | `notes` len 2000 vs 2001; 60th day (`ITINERARY_MAX_DAYS`) vs 61st day | `201` / `400` |
| Extreme | Adding the 60th day with 2000-char `notes` | `201` Created |

### `PATCH /api/itineraries/:id/days/:dayId` (`ITN-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` updates `cityId` or `notes` (updates city grouping) | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:dayId` or city outside itinerary's countries | `400` / `404` |
| Boundary | `notes` len 2000 vs 2001 | `200` / `400` |

### `DELETE /api/itineraries/:id/days/:dayId` (`ITN-07`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` deletes day (remaining days renumbered & dates recalculated) | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id`/`:dayId` or day not in itinerary | `400` / `404` |

### `PATCH /api/itineraries/:id/days/reorder` (`ITN-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` moves `{ dayId, newPosition: 1 }` (updates day numbers, dates, city groups) | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `dayId` or `dayId` not in itinerary | `400` / `404` |
| Boundary | `newPosition: 1` & `dayCount` vs `0`, `-1`, or `dayCount + 1` | `200` / `400` |

### `POST /api/itineraries/:id/days/:dayId/activities` (`ITN-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` adds `{ name: "Museum Visit", description: "Egyptian Museum", time: "09:30", cost: 25.50, currency: "USD" }` | `201` Created |
| Normal | Minimal `{ name: "Walk" }` (no optional fields) | `201` Created |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | `cost` provided without `currency` (or invalid `currency: "US"`) | `400` Bad Request |
| Abnormal | Invalid `time: "25:00"`, negative `cost: -1`, or >2 decimals `cost: 10.123` | `400` Bad Request |
| Boundary | `name` len 100 vs 101; `description` len 1000 vs 1001; `cost: 0` vs `-0.01`; `time: "00:00"` & `"23:59"` vs `"24:00"` | `201` / `400` |
| Extreme | `name` len 100, `description` len 1000, `cost: 999999.99`, `currency: "USD"` | `201` Created |

### `PATCH /api/activities/:id` (`ITN-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` updates `{ name, description, time, cost, currency }` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | `cost` without `currency`, invalid `time`, or activity not found | `400` / `404` |
| Boundary | `name` len 100 vs 101; `description` len 1000 vs 1001; `cost: 0` vs `-1` | `200` / `400` |

### `DELETE /api/activities/:id` (`ITN-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` deletes own activity `:id` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or activity not found | `400` / `404` |

### `POST /api/activities/:id/images` (`ITN-12`, `GEN-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` uploads valid JPEG/PNG/WebP image (<=5MB) as multipart `file` | `201` Created |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Missing file, unsupported MIME type (`application/pdf`), or activity not found | `400` / `404` |
| Boundary | File size `<= max` (5MB) vs `> 5MB`; max image count per activity vs max + 1 | `201` / `400` |

### `DELETE /api/activities/:id/images/:imageId` (`ITN-12`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` deletes image `:imageId` from activity `:id` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Activity or image not found | `404` Not Found |

### `POST /api/itineraries/:id/days/:dayId/budgets` (`ITN-14`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` adds `{ category: "food", amount: 45.5, currency: "USD", note: "Lunch" }` | `201` Created |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `category`, invalid `currency`, negative `amount`, or >2 decimals `amount: 10.999` | `400` Bad Request |
| Boundary | `amount: 0` vs `-0.01`; `note` len 200 vs 201 | `201` / `400` |

### `PATCH /api/budgets/:id` (`ITN-14`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` updates `{ category, amount, currency, note }` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `category`/`currency`/`amount` or budget not found | `400` / `404` |
| Boundary | `amount: 0` vs `-0.01`; `note` len 200 vs 201 | `200` / `400` |

### `DELETE /api/budgets/:id` (`ITN-14`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` deletes budget entry `:id` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `GET /api/itineraries/:id/budget-summary` (`ITN-14`, `ITN-18`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` fetches summary (defaults to USD / user preferred currency) | `200` OK |
| Normal | With target currency `?currency=EUR` (converted breakdown by day, city group, category, linked bookings) | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `?currency=EURO` or unsupported currency code | `400` Bad Request |
| Abnormal | Itinerary not found | `404` Not Found |

### `POST /api/itineraries/:id/transport-costs` (`ITN-16`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` adds `{ mode: "train", fromCityId, toCityId, amount: 30, currency: "USD", dayId }` | `201` Created |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `fromCityId`/`toCityId`/`dayId`, `dayId` not in itinerary, or negative `amount` | `400` / `404` |
| Boundary | `mode` len 1 & 50 vs len 0 & 51; `amount: 0` vs `-0.01` | `201` / `400` |

### `PATCH /api/transport-costs/:id` (`ITN-16`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` updates `{ mode, amount, currency, fromCityId, toCityId, dayId }` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid fields or transport cost not found | `400` / `404` |
| Boundary | `mode` len 50 vs 51; `amount: 0` vs `-0.01` | `200` / `400` |

### `DELETE /api/transport-costs/:id` (`ITN-16`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` deletes transport cost `:id` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `GET /api/itineraries/public/search` (`ITN-20`, `ITN-21`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Guest or logged-in user searches `?q=Cairo&country=EG&minDays=2&maxDays=10&page=1` | `200` OK (public, non-hidden only) |
| Normal | No filters (returns paginated public itineraries) | `200` OK |
| Abnormal | Invalid `country: "EGY"`, invalid `cityId`, or `minDays > maxDays` | `400` Bad Request |
| Boundary | `q` len 100 vs 101; `minDays=0, maxDays=60` vs `-1` & `61`; `page=1` vs `0` | `200` / `400` |

### `GET /api/itineraries/public/:id` (`ITN-21`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Guest or logged-in user views public itinerary `:id` (optional `?currency=USD`) | `200` OK |
| Abnormal | Private itinerary or hidden/deleted itinerary | `404` Not Found |
| Abnormal | Invalid `:id` or invalid `currency` | `400` Bad Request |

### `POST /api/itineraries/:id/clone` (`ITN-21`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` clones a public itinerary `:id` (creates private copy crediting original author) | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Private, hidden, or non-existent itinerary `:id` | `404` Not Found |
| Extreme | Cloning a 60-day public itinerary with activities, budgets, and transport costs | `201` Created |

### `GET /api/itineraries/:id/hotels` (`ITN-25`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` searches hotels for city group `?groupIndex=0&guests=2&rooms=1` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Missing `groupIndex`/`guests`/`rooms`, or `groupIndex` out of bounds | `400` / `404` |
| Boundary | `groupIndex=0` vs `-1`; `guests=1` vs `0`; `rooms=1` vs `0` | `200` / `400` |

### `GET /api/itineraries/:id/flights` (`ITN-26`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` searches `?originAirportId=<validId>&tripType=round-trip&adults=1` | `200` OK |
| Normal | One-way with filters `?originAirportId=<id>&tripType=one-way&departureDate=2026-12-01&cabin=Economy&minPrice=10000&maxPrice=90000&sortBy=price&sortOrder=asc&page=1` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Missing/invalid `originAirportId`, `infants > adults`, `minPrice > maxPrice`, or itinerary has no days/cities | `400` Bad Request |
| Boundary | `adults=1` vs `0`; `children=0` vs `-1`; `minPrice=0` vs `-1`; `page=1` vs `0` | `200` / `400` |

### `POST /api/itineraries/:id/bookings` (`ITN-27`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` links own flight or hotel `{ bookingId, dayId }` to itinerary `:id` | `201` / `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Linking another user's booking, non-existent `bookingId`/`dayId`, or duplicate link | `404` / `409` |
| Abnormal | Invalid MongoId for `bookingId` or `dayId` | `400` Bad Request |

### `DELETE /api/itineraries/:id/bookings/:bookingId` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` unlinks booking `:bookingId` from itinerary `:id` | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Itinerary or linked booking not found | `404` Not Found |

### `GET /api/itineraries/:id/pdf` (`ITN-28`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner `USER` exports itinerary `:id` as PDF (`application/pdf`) | `200` OK (PDF stream) |
| Normal | Itinerary with 0 days still generates valid PDF | `200` OK |
| Abnormal | Non-owner `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |
| Extreme | Exporting a 60-day itinerary with activities, budgets, and linked bookings | `200` OK |

---

## 10. Blog

### `POST /api/posts` (`BLG-01`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` creates `{ title: "Three days in Cairo", body: "Great trip...", tags: ["egypt", "museums"], status: "published" }` | `201` Created |
| Normal | Minimal draft omitting `tags` and `status` (defaults to `draft`) | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role (`ADMIN`, moderator) | `401` / `403` |
| Abnormal | Empty `title` or empty `body` | `400` Bad Request |
| Abnormal | `status: "hidden"` (not an editable status) or empty tag `[""]` | `400` Bad Request |
| Boundary | `title` len 1 & 200 vs 0 & 201; `tags` len 5 vs 6; tag len 30 vs 31 | `201` / `400` |
| Extreme | `title` len 200, 5 tags of 30 chars each, large multi-paragraph `body` | `201` Created |

### `GET /api/posts` (`BLG-02`, `BLG-09`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public browse with no params (`page=1`, published & non-hidden only) | `200` OK |
| Normal | Search & filter `?q=Cairo&tag=egypt&page=1` (sorted by likes+comments when `q` present) | `200` OK |
| Abnormal | Empty `q=""` or `tag=""` after trim | `400` Bad Request |
| Boundary | `q` len 100 vs 101; `tag` len 30 vs 31; `page=1` vs `0` | `200` / `400` |

### `GET /api/posts/mine` (`BLG-03`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` lists own posts including drafts & hidden (`?page=1`) | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Boundary | `page=1` vs `page=0` | `200` / `400` |

### `GET /api/posts/mine/:id` (Extra)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` fetches own draft, published, or hidden post `:id` | `200` OK |
| Abnormal | Non-author `USER` or non-`USER` role | `404` / `403` |
| Abnormal | Invalid `:id` or not found | `400` / `404` |

### `GET /api/posts/:id` (`BLG-02`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch of published post `:id` with `?commentsPage=1` | `200` OK |
| Abnormal | Draft or hidden post `:id` | `404` Not Found |
| Abnormal | Invalid `:id` or not found | `400` / `404` |
| Boundary | `commentsPage=1` vs `0` | `200` / `400` |

### `PATCH /api/posts/:id` (`BLG-04`, `BLG-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` updates `title`, `body`, `tags`, or publishes a draft (`status: "published"`) | `200` OK |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Invalid `status`, empty `title`, or post not found | `400` / `404` |
| Boundary | `title` len 200 vs 201; `tags` len 5 vs 6; tag len 30 vs 31 | `200` / `400` |

### `DELETE /api/posts/:id` (`BLG-04`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` deletes own post `:id` | `204` No Content |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Invalid `:id` or post not found | `400` / `404` |

### `GET /api/tags/:tag/posts` (`BLG-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch of published posts tagged `:tag` (`?page=1`) | `200` OK |
| Normal | Tag with no posts returns empty `items: []` | `200` OK |
| Boundary | `page=1` vs `0` | `200` / `400` |

### `POST /api/posts/:id/comments` (`BLG-05`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` comments `{ text: "Great tips!" }` on a published post | `201` Created |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Empty/whitespace `text` | `400` Bad Request |
| Abnormal | Commenting on a draft, hidden, or non-existent post | `404` Not Found |
| Boundary | `text` len 1 & 500 vs len 0 & 501 | `201` / `400` |

### `PATCH /api/comments/:id` (`BLG-07`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` updates `{ text: "Edited comment" }` | `200` OK |
| Abnormal | Non-author `USER` or non-`USER` role | `403` Forbidden |
| Abnormal | Comment not found or empty `text` | `404` / `400` |
| Boundary | `text` len 1 & 500 vs len 0 & 501 | `200` / `400` |

### `DELETE /api/comments/:id` (`BLG-07`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` deletes own comment `:id` | `204` No Content |
| Abnormal | Non-author `USER` or non-`USER` role | `403` Forbidden |
| Abnormal | Invalid `:id` or comment not found | `400` / `404` |

### `POST /api/posts/:id/like` (`BLG-06`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` likes a published post (increments `likeCount`) | `200` OK (`liked: true`) |
| Normal | Liking an already-liked post (idempotent, no double count) | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Draft, hidden, or non-existent post | `404` Not Found |

### `DELETE /api/posts/:id/like` (`BLG-06`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | `USER` unlikes a liked post (decrements `likeCount`) | `200` OK (`liked: false`) |
| Normal | Unliking a post not currently liked (idempotent, count never < 0) | `200` OK |
| Abnormal | Unauthenticated or non-`USER` role | `401` / `403` |
| Abnormal | Post not found | `404` Not Found |

### `POST /api/posts/:id/images` (`BLG-10`, `GEN-08`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` uploads valid image (JPEG/PNG/WebP, <=5MB) | `201` Created |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Missing file, unsupported MIME type, or post not found | `400` / `404` |
| Boundary | File size `<= 5MB` vs `> 5MB`; max images per post vs max + 1 | `201` / `400` |

### `DELETE /api/posts/:id/images/:imageId` (`BLG-10`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` removes image `:imageId` from post `:id` | `200` / `204` |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Post or image not found | `404` Not Found |

### `PATCH /api/posts/:id/itinerary` (`BLG-13`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Author `USER` attaches own itinerary `{ itineraryId: "<validId>" }` | `200` OK |
| Normal | Author `USER` detaches itinerary `{ itineraryId: null }` | `200` OK |
| Abnormal | Non-author `USER` or non-`USER` role | `403` / `404` |
| Abnormal | Invalid `itineraryId` (not MongoId) or itinerary belonging to another user / not found | `400` / `404` |

### `GET /api/authors/:id` (`BLG-12`)
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Public fetch of active author `:id` with `?postsPage=1&itinerariesPage=1` | `200` OK |
| Abnormal | Invalid `:id` or author not found / deactivated | `400` / `404` |
| Boundary | `postsPage=1`, `itinerariesPage=1` vs `0` or `-1` | `200` / `400` |

---

## 11. Notifications & Utilities (Extra Implemented Endpoints)

### `GET /api/notifications`
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Any authenticated user lists notifications (`?page=1&unreadOnly=true&type=...`) | `200` OK |
| Abnormal | Unauthenticated or invalid `type` enum / invalid `unreadOnly` | `401` / `400` |
| Boundary | `page=1` vs `0` | `200` / `400` |

### `GET /api/notifications/unread-count`
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Any authenticated user gets `{ unreadCount }` | `200` OK |
| Abnormal | Unauthenticated | `401` Unauthorized |

### `PATCH /api/notifications/read-all`
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Any authenticated user marks all own unread notifications read | `200` OK (`markedReadCount`) |
| Abnormal | Unauthenticated | `401` Unauthorized |

### `PATCH /api/notifications/:id/read`
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Owner marks notification `:id` read | `200` OK |
| Abnormal | Unauthenticated, invalid `:id`, or another user's notification | `401` / `400` / `404` |

### `POST /api/upload/image`
| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Any authenticated user uploads valid JPEG/PNG image (<=5MB) | `201` Created (`url`) |
| Abnormal | Unauthenticated, missing file, or unsupported MIME type | `401` / `400` |
| Boundary | File size `<= 5MB` vs `> 5MB` | `201` / `400` |

---

## 12. Functional-requirement coverage not represented by a single endpoint

These are required in addition to the endpoint scenarios above. Implement as service/controller tests where applicable, and frontend/component or integration tests for user-interface requirements. Assert the observable behavior and persisted state, not implementation details.

### Accounts, session behavior, and setup (`ACC-02`, `ACC-06`, `ACC-10`, `ACC-11`, `ACC-18`, `ACC-19`, `GEN-01`, `GEN-01-B`, `GEN-13`)

| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Successful registration queues verification email; unverified user attempts a booking; then verifies and retries | Email contains a usable verification link; booking is blocked before verification and allowed after verification |
| Normal | Authenticated session has no request for 30 minutes, then makes a restricted request | Session is expired and user must authenticate again |
| Normal | Guest invokes a restricted booking, review, or post action; completes login | Login flow returns the user to the originally requested action |
| Normal | Setup/seed runs on an empty database | Admin account and reference airports, cities, countries, and supported currencies are available; rerunning seed is safe and does not create duplicates |
| Abnormal | Attempt admin self-registration | Rejected; admin accounts are provisioned only by seed/setup |
| Normal | Inspect browser persistence after login and refresh | Access/refresh credentials exist only in httpOnly, Secure, SameSite cookies; no token or credential appears in localStorage/sessionStorage or other JavaScript-readable storage; `/auth/me` supplies the current user |
| Normal | Trigger each supported notification event and moderator invitation | In-app notification is persisted for intended recipients; email is sent through configured SMTP/test inbox without exposing secrets |
| Normal | Register/change password and inspect stored credential | Only salted password hash is stored; password is never persisted in plaintext |

### Cross-cutting list, media, and booking rules (`GEN-02`–`GEN-06`, `GEN-08`, `GEN-11`, `GEN-12`, `PAY-04`)

| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Exercise invalid form fields across representative forms | Field-level validation is shown for each invalid field; backend independently rejects the same invalid payload |
| Normal | Begin delete/cancel action, dismiss confirmation, then confirm it | Dismissal makes no state change; confirmation performs the action |
| Normal | Search/list with no matches and with more than 10 results | Friendly empty state for no matches; lists paginate at page size 10 |
| Normal | Flight spanning airports in different time zones | Displayed departure/arrival times use each airport's local time zone, including daylight-saving boundary cases |
| Abnormal | Upload non-JPG/PNG, >5 MB image, sixth image on post/activity/hotel, or second airline logo | Rejected; permitted JPG/PNG images and counts are accepted and served by URL |
| Normal | Exercise supported booking state transitions | Pending Payment may become Confirmed or Expired; Confirmed may become Completed or Cancelled; reject every other transition and verify expired holds release inventory |
| Normal | Setup reference data and load supported currencies | Airport/city/country references are seeded and currency values are limited to the supported list |
| Normal | Create flight/hotel price, payment, and refund in platform currency | All use the same configured platform currency; reject mismatched currency rather than silently converting booking amounts |

### Flights and hotel requirement gaps (`FLT-17`, `FLT-30`, `HTL-17`)

| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Complete successful flight payment via Stripe test mode and verified webhook | Booking confirms only after server verifies PaymentIntent success; unique reference/ticket is created, confirmation is visible, and in-app notification is sent |
| Abnormal | Client reports payment success but webhook/PaymentIntent is failed, pending, or has mismatched amount/currency | Booking remains unconfirmed; no ticket/confirmation or duplicate charge is recorded |
| Normal | Provider cancels a confirmed booking | Transition is to Cancelled; inventory is released; 100% refund is initiated when amount is positive and notification is sent |
| Normal | Complete successful hotel payment via verified webhook | Reservation becomes Confirmed with unique reference, confirmation details, and in-app notification |

### Itineraries, blog, analytics, and favourites (`ITN-09`, `BON-01`, `BON-02`)

| Category | Test Input / Scenario | Expected |
|---|---|---|
| Normal | Itinerary day groups contain consecutive days in the same city | City group shows correct day count and budget subtotal; a day without a city is rejected |
| Boundary | Create itinerary with 60 days, then attempt day 61 | 60 accepted; 61st rejected; reorder/delete maintains sequential numbering, derived dates, groupings, and totals |
| Normal | Budget summary with cached exchange rates; rate API unavailable | Amounts convert to preferred supported currency and include rate date; last cached rates are used on API failure; booking prices remain unconverted |
| Normal | Clone another user's public itinerary, then change/delete the original | Clone includes days, activities, and budgets; remains private, credits original author, and is independent |
| Normal | Admin analytics over selected date range | Bookings and revenue are grouped per provider and respect inclusive/exclusive date boundaries specified by the implementation contract |
| Normal | Save and remove a hotel and a public itinerary from favourites | Owner's favourites list reflects changes; another user cannot view or modify the list |

### Interface and recovery requirements (`GEN-14`–`GEN-17`)

These are UI-level acceptance checks rather than backend unit assertions. Keep them in the frontend test suite: verify logical navigation and return/cancel without loss of unrelated input; visible, understandable actions/labels; loading, success, and recoverable error states; responsive layouts at desktop/tablet/mobile breakpoints; and consistent palette, typography, spacing, alignment, and component styling across representative pages.
