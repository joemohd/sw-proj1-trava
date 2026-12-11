# Evaluation database

From the repository root, run the existing seed command with the evaluation date (`D` in the seed list):

```sh
SEED_EVALUATION_DATE=2026-12-11 npm --prefix backend run seed
```

Use the actual evaluation date in `YYYY-MM-DD` format. The script uses the Atlas connection in the backend environment, but writes to `trava_evaluation_YYYYMMDD`, not the database named in the connection URI. With no evaluation date, the normal demo seed still runs. A repeated evaluation seed adds any missing fixtures and re-arms U4's 15-minute lock; it does not undo edits. For a clean rehearsal on the same date, set `SEED_EVALUATION_SLOT=rehearsal` to seed a separate database with that suffix. No database is dropped.

To display this data, run a local backend with the **evaluation database name in the path of its `MONGODB_URI`**. Keep the same connection options and Atlas credentials. Point the local frontend at that backend. Seeded admin credentials come from the normal admin seed configuration; travelers and moderators use the `SEED_DEMO_PASSWORD` shared demo password (or the existing development default). Do not reuse it outside a disposable environment.

## What to look for

| Seed labels | Where to find them |
|---|---|
| U1–U12, M1–M6 | Emails such as `qa.u1@trava.local` and `qa.m1@trava.local`. U3 is suspended; run the seed shortly before testing U4's lock. Use an unused address for live registration and a separate unused address for admin moderator creation. |
| AL1, AL2, AL4 / F1–F12 | Airline codes QX, QY and QZ. F1 is QX901 Cairo→Luxor on D+5, F2 is QX902 returning on D+9; QX903 has one Economy seat. QX906 has departed. QY907 is London Heathrow→Cairo at 10:00 UTC; compare each local airport time. QX912 is the same-route change option and is also used for the separate refund example. Search CAI→LXR on D+4 for the empty case. |
| H1, H2, H4 / R1–R8 | Cairo Evaluation Hotel (101–108; 105 blocked D+5–D+8), Cairo Evaluation Annex (two unrated rooms), and Luxor Evaluation Hotel. The main hotel has 11 reviews from completed historical stays; booking HB1 has no review, while room 106 has never been booked. |
| I1–I7, I3c | Search itinerary titles by label. I3 has 60 days and I3c is U2's independent private clone. I4 totals 4,500 EGP and I5 mixes EGP and USD. |
| P1–P16, C1–C3, REP1–REP4 | Search `Luxor` for 11 published posts with a ranking tie between P13/P14. P1 is a draft. P2 has a linked public trip, images and comments. The admin report queue covers all four target types; P6 and C3 are unreported. U1 has unread sample notifications, and the admin audit log has three sample entries. |

## Real Stripe test bookings, short-lived holds, and FX

1. Before running the database seed, set a disposable `SEED_DEMO_PASSWORD` in the backend environment file so the setup script and backend log in with the same value. Start the local backend on the evaluation database with a **Stripe test key** and run `stripe listen --forward-to localhost:3000/api/payments/webhook` with its signing secret configured in the API. Keep the checkout's publishable key in test mode as well.
2. With the evaluation API running, use the same date/slot and add `SEED_EVALUATION_PAYMENTS=1`. The script makes FB1, FB3, FB4, FB5, HB2, HB4 and HB5 through the regular booking, policy acceptance, and payment APIs. It checks successful PaymentIntents against Stripe test mode and creates a separate paid-and-cancelled refund example. Use `SEED_EVALUATION_API` if the local API is not on port 3000. **Do not cancel FB1 or HB2** during evaluation; they are U1's protected bookings.
3. Run with `SEED_EVALUATION_PAYMENTS=hold` immediately before the flight-cancellation demo to reserve a seat on F5. It expires in 10 minutes. For the separate expired-Stripe-intent demonstration, start an unpaid checkout with a PaymentIntent and let the normal expiry worker release it. The baseline history rows deliberately have no fabricated Stripe metadata.
4. Add `SEED_EVALUATION_FX=1` to warm the cache using the backend's actual FXRatesAPI integration. For the fallback demo, use a previously cached rate and run against an unreachable `FXRATES_API_URL` after the UTC cache date changes; a same-day cache hit does not exercise the failure branch.

This checkout still charges USD: the evaluation price numerals are seeded in the platform's existing minor units, not changed to EGP billing. U1's display currency and EGP budget fixtures are independent of booking currency. The seed uses the repository's reference records and adds the real Luxor city and LXR as fallbacks; the official source CSVs and their original IDs were not supplied. Prepare upload-test files, a stale browser session, and the frontend build evidence separately; none is simulated by database inserts.
