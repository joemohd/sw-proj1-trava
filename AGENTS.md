# Trava — Travel Planning and Booking Platform

## Project Overview
Trava is a full-stack web-based travel planning and booking platform following the **Model–View–Controller (MVC)** architectural pattern:
- **Backend (`backend/`)**: **NestJS** + **MongoDB Atlas** (controllers, services, schemas, validation, REST APIs, Stripe test-mode payments, FXRatesAPI currency conversion).
- **Frontend (`frontend/`)**: **Next.js** (public pages, booking workflows, itinerary editors, role-specific dashboards).
- **Documentation (`docs/`)**: Functional requirements (`docs/functional-requirements.csv`), technical spec (`docs/SPEC.md`), project description (`docs/project-description.md`), UI design (`docs/ui-design/`), and unit tests (`docs/unit-tests.md`).

App-specific rules and conventions live in `backend/AGENTS.md` and `frontend/AGENTS.md`.

## System Roles
- **Guest**: Search flights/hotels, view public itineraries and blog posts.
- **Registered User**: Manage profile, book flights/hotels, manage bookings, build/clone itineraries & budgets, publish blog posts, comment, like, review hotels, report content.
- **Airline Moderator**: Manage their single assigned airline (flights, cabins, pricing, baggage, cancellation policies, bookings).
- **Hotel Moderator**: Manage their single assigned hotel (rooms, availability, blocked dates, pricing, policies, reservations, review replies).
- **Administrator** (seeded only): Manage accounts & moderators, inspect bookings, moderate reported content, review audit logs.

## Global Rules & Invariants
- **Backend enforces all rules** (`GEN-13`): Never rely on frontend-only validation, pricing, or authorization.
- **Role-based authorization & ownership**: Users must never access another user's private bookings or itineraries; moderators are strictly scoped to their assigned provider.
- **Pagination**: Default page size is `10` (`GEN-05`).
- **Timezones**: Store all timestamps in **UTC**; display flight times in **airport-local** time (`GEN-06`).
- **Inventory holds**: Flight and hotel holds expire after **10 minutes**, releasing unused inventory.
- **Payments & currency**: Single platform currency for bookings (`PAY-04`); Stripe **test mode** only; never store raw card details. Itinerary budget conversion uses **FXRatesAPI** via the NestJS backend (never expose API keys to the frontend).
- **Traceability**: Reference requirement IDs (e.g., `ACC-01`, `FLT-11`, `HTL-16`, `PAY-01`, `ITN-21`, `BLG-01`) in commits, PRs, and API docs where applicable.
- **TypeScript interfaces**: Prefer explicit named `interface` declarations over inline object types (`{ ... }`) across both `frontend/` and `backend/`—including React hook state (`useState<...>`), component props, function parameters, return types, and nested object shapes. Use `type` only when required for unions, intersections, mapped/conditional types, or primitive aliases (and name any object shapes inside them with an `interface`).
- **Control flow**: Always use braced blocks (`{ ... }`) for `if`, `else`, and loop bodies (no single-line braceless statements). Prefer explicit `if` / `else` statements over ternary expressions (`? :`) across both JS/TS logic and JSX.
