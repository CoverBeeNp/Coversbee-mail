# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

Coversbee Data: internal Next.js tool for CoversBee staff covering Blanxer orders and their emails, customers, stock, ads, website visits and the store's finances. README.md is a short overview; docs/setup.md has the environment variables, scheduled jobs, Supabase project setup and Zoho OAuth setup, so read it before touching auth, email sending, or the Blanxer sync.

## Commands

```bash
npm install
npx supabase start      # local Postgres/Auth/Studio/Edge Runtime (requires Docker)
npx supabase db reset   # apply migrations
npm run dev              # http://localhost:3000

npx vitest run                        # unit tests
npx vitest run path/to/file.test.ts   # single test file
npm run test:db                       # migration and view tests (supabase/tests): PGlite, or DB_TEST_URL
npx tsc --noEmit                      # typecheck
npm run lint                          # eslint
npm run build                         # production build
```

`npx supabase status` prints the local API URL/keys for `.env.local`.

**CI** (`.github/workflows/ci.yml`) runs on every PR and push to master: unit tests, types, lint and build, then every migration on a real local Supabase Postgres (`supabase db start`) with `npm run test:db` against it. A new view or rule in a migration gets a test in `supabase/tests/`; locally those run on PGlite, which skips the pg_cron migrations 0003 to 0005.

## Architecture

**Auth.** `proxy.ts` (Next.js middleware — note: `proxy`, not the usual `middleware` export name) gates only the paths in its `matcher` via Supabase cookie-based auth, redirecting unauthenticated requests to `/login`, so a new top-level section must be added there. `/login`, `/unsubscribe` and `/api/unsubscribe` stay public because customers reach them from email links, and `/forgot-password`, `/reset-password` and `/api/auth/{forgot,reset}-password` because people who can't log in use them (`lib/auth/passwordReset.ts`). API routes additionally call `requireStaff()` (`lib/auth/requireStaff.ts`) since middleware alone isn't defense in depth for route handlers. Supabase client construction is split three ways by context: `lib/supabase/client.ts` (browser), `lib/supabase/server.ts`'s `createServerClient()` (RLS-respecting, cookie-based, for Server Components/pages) vs `createServiceClient()` (service-role, bypasses RLS — use only where RLS genuinely can't apply). There's no public signup; staff accounts are created directly in the Supabase dashboard.

**Blanxer is the source of truth for orders.** Orders arrive only through sync (`lib/blanxer/sync.ts`, called by `app/api/blanxer/sync-orders`, polling `GET /order/:store_id` since Blanxer has no webhooks — note the Cloudflare bot-check headers required on every call). Every sync lists the full history, which takes seconds, and fetches details only where `updated_at` differs from `orders.blanxer_updated_at`. Sync runs from the sidebar button, every 15 minutes while the app is open, every 15 minutes from the database (pg_cron, migration 0028, which needs the Vault secret `cron_secret`), and from GitHub Actions (`.github/workflows/sync.yml`, set to 30 minutes but really run every 4 to 7 hours) through `app/api/cron/blanxer` and `app/api/cron/meta`, which accept only `Authorization: Bearer <CRON_SECRET>` (`lib/auth/cronSecret.ts`) and are listed in `PUBLIC_PATHS` so the login check lets them through. It never deletes anything and never sends email. Saving goes through `lib/orders/saveOrder.ts`, which matches customers by Blanxer id, then phone, then email, fills only empty fields, and never writes `subscribed_to_marketing`.

**Orders have two statuses.** `orders.blanxer_status` is Blanxer's wording and drives revenue through `lib/analytics/orderFilters.ts`. `orders.status` is the app's workflow status, derived from Blanxer by `lib/orders/workflowStatus.ts`: Delivered and Cancelled always apply, and in-between statuses only move forward, so a status email sent ahead of Blanxer isn't undone. A status change from sync doesn't mean an email went out; `email_log` records that. A null `status` means not in the workflow (historical orders and sales outside Blanxer): these stay out of the order list and Today counts, `send-transactional` refuses them, and migration 0011 hides them from browser clients.

**Navigation.** The sidebar is `app/(staff)/StaffNav.tsx`, driven by `lib/navigation.ts`. Page containers use the `.page` and `.page-narrow` classes. The Today page (`/overview`) gets its to-do list from `lib/overview/todos.ts`.

**One way of showing data.** Colours are tokens in `app/globals.css`, with `positive` and `negative` for status. Charts take theirs from `lib/chartTheme.ts`, where colour follows the measure (gold money in, brown money out, teal profit, red losses, blue ads, `count` for anything counted). Charts go in `ChartCard` (`app/(staff)/charts/parts.tsx`) with a `table`, or use `BarList`, which prints every value. Headline figures use `StatTile`, amounts `formatAmount` (`formatRupees` with the Rs), dates `formatDate`, times `formatNepalTime`, and order statuses `ORDER_STATUS_BADGE`. Don't add raw Tailwind colours or hex values to pages. Customer emails keep their own styling. Pick-one controls use `.segments`, text links `.text-link`, and a table row that opens a page `.row-link` with a `.row-target` link. The honeycomb `.cell` is only for the steps of an order. On phones a table shows its key columns, with the others hidden by `max-md:hidden` and repeated under the name; check new pages at 390 px.

**Moving between pages.** Pages seen in the last 30 seconds are reused (`staleTimes` in `next.config.ts`), so browser code that changes data must call `router.refresh()`. Sending an order email always asks for a second click; `lib/orders/suggestedEmail.ts` picks which one to offer.

**Finance pages** live under `app/(staff)/finance`. Financial tables have RLS with no policies and no grants to `anon` or `authenticated`, so they are reached only by server code using the service role. Every export of a `'use server'` file must call `requireUser()` (`lib/auth/requireUser.ts`) first, because `proxy.ts` only covers the paths it lists; `lib/auth/serverFunctions.test.ts` enforces this, and its module list needs updating for any new server file. Revenue excludes the delivery charge. Monthly statements and reports never change by themselves. Only staff can recompute one, with Update figures (`lib/closing/updateFigures.ts`), which shows the changes first and keeps the earlier version in `month_versions`. Bills are files in the private Supabase Storage bucket `bills`, sent to staff only by `/api/bills/[id]`; never make the bucket public or hand out its links.

**More than 1000 rows.** PostgREST caps responses at 1000 rows. Use `lib/supabase/fetchAllRows.ts` for anything that must see every row; it throws on a failed page rather than returning partial data.

**The GitHub repository is public.** Never commit real figures, balances, customer details or who is owed what, including in tests, docs, commit messages and pull requests. Use made-up numbers.

**Nepal time.** The business runs on Nepal time and the servers on UTC, so every day, month, deadline and date field goes through `lib/nepalTime.ts`. Never use `toISOString().slice(0, 10)` for today, or slice a timestamp to get its day. Date-only values (expense dates) are already Nepal days.

**Email log.** Staff can send two order emails by hand, Delivered and Cancelled (`lib/orders/orderEmails.ts`). The app sends Order received, Delivered and a come-back email 8 weeks after a customer's last order (`eight_weeks`, `lib/email/eightWeeks.ts`) by itself (`lib/email/automaticEmails.ts`, called by `app/api/cron/emails` after each scheduled sync) once staff turn them on in the Email log (`automatic_emails`, off by default). Each order is claimed in `order_offers` before its email goes out, so it can never be sent twice; keep that order. Offers (percentages, products, end times) live in `lib/offers/offers.ts`, and customers' codes are checked on Customers → Discount codes. Received rows from before December 2026 were sent by hand. Every send attempt is recorded in `email_log`, and a failed order email can be retried from `app/api/email-log/retry/route.ts`. Rows with type `marketing` are `eight_weeks`, `comeback` (one past customer at a time from Retain Customer, `lib/customers/comeback.ts`; the two share a daily limit and a gap per customer, in `comebackText.ts`) or history from the removed campaigns feature, and can't be retried. The app's own sending stays under an hourly and a daily cap (`automaticEmails.ts`) that count every email in `email_log`. After Zoho blocks the mailbox, `lib/zoho/block.ts` stops every send for an hour, so call `sendingPaused` before any new kind of send.

**Schema.** Supabase migrations in `supabase/migrations/` are the source of truth for tables/enums/RLS policies — read the latest relevant migration rather than inferring schema from query call sites alone, since RLS policies and grants live there too, not in application code. Merging to master applies new migrations to the live database (`.github/workflows/migrate.yml`, `supabase db push`), and a PR adding one shows a dry run first. Number a new migration after the latest one (a lower number is refused), and keep it additive: it can run before Vercel finishes deploying, so the running app must still work on the new schema. Don't paste migrations into the SQL editor any more.

**Closing a month.** `lib/closing/monthReport.ts` works out the report and the costs to record. The form uses it for the preview and `closeMonth` runs it again on the server, then the `close_month()` database function saves everything or nothing. A closed report is stored as it was, so change its shape only in ways old rows still fit.

**Data layers.** `docs/data-model.md` lists every table and view. Sources are saved whole in raw tables (`raw_blanxer_orders`), and `stg_*` views turn them into clean rows with each rule written once. Read a field a source already sends from its raw payload in a view rather than adding a column. Pages read totals from the report views rather than adding up every order: Today's month figures (`loadMonthToDate`) and the Data page's revenue, expenses, profit and units by month (`monthlyFromDaily`) come from `daily_metrics`, so months are Nepal months. New monthly statements use the same Nepal months; stored ones stay as saved until staff press Update figures, and their bank balance can be corrected.

**Say the rule.** A page whose figures rest on a rule (days, weeks, thresholds) has `PageNotes` (`app/(staff)/PageNotes.tsx`) beside its title, an icon that opens them. Put the constant or the saved setting in the sentence, not a typed number.

**Boost advice.** `lib/ads/runningBoosts.ts` (stop or keep) and `lib/ads/boostNext.ts` (what to boost, and to whom) count back from today, not from the page's dates. Which boosts are running comes from Meta (`lib/ads/loadRunningAds.ts`), never from spend: an ad must be active and its end time not passed, because Meta keeps ended ads active. A running boost is compared with the average boost, never with its own first days: replayed over past boosts, only the first predicted later costs. Replay any new rule the same way before shipping it.

**Events & offers.** `/planner` is a guide to which slow stock to clear at each holiday, never best-sellers (`lib/planner/clearStock.ts` leaves out a whole design that still sells). Campaigns and codes are made in Blanxer and only read (`lib/blanxer/offers.ts`, kept 15 minutes): don't add anything here that creates or changes one. Events are in the `events` table; offers are matched to them by date (`lib/planner/matchOffers.ts`) and never stored. Nepali dates come from `lib/nepaliCalendar.ts`, a table of month lengths: add a year only after checking it on Hamro Patro (hamropatro.com/en), the store's source for festival days. Festivals move each year, so mark one it hasn't published as still to confirm (`date_confirmed`).

**Phones and places.** Blanxer's phone names are typed by hand, so read them with `phonesOf` (`lib/restock/phones.ts`); one case can fit several phones, so never add phones up. Delivery places go to districts through `districtOf` (`lib/geo/places.ts`); add new towns there. `lib/geo/nepalDistricts.ts` is generated from a map with Nepal's official boundary: don't swap in one without Limpiyadhura.

**Website visits.** `lib/website/` reads the Google Analytics Data API with a read-only service account, live, kept for an hour and never stored. Every report asks for Nepal only (`FROM_NEPAL`) except the count of visits from elsewhere, so give new ones the same filter. Views of a case and carts exist only from `SHOP_EVENTS_FROM`. The shop's cart ids are `product_variant`, the same ids as Blanxer's stock. The key and Property ID live only in Vercel.

**Saved report data.** The Data, Ads & sales, Restock, Retain Customer and Today pages read report rows through `lib/reports/cachedReports.ts`, which keeps them between page loads. Any new code that changes orders, expenses, stock or ad figures must call `expireReports` (`lib/reports/cacheTags.ts`), or pages show old numbers for up to 15 minutes. Bump `VERSION` there when a saved list's columns or meaning change. Call these only after `requireUser()`, and never keep customer names, phones or emails in them. Statements and the CSV read the database directly.

## Conventions

- Path alias `@/*` maps to the repo root (see `tsconfig.json`).
- `lib/database.types.ts` is generated from the migrations (`npm run db:types` with a local Supabase running, or the `database-types` artifact of a CI run) and passed to every Supabase client. CI fails when a migration changes without it being regenerated. Don't edit it by hand.
- Tests are colocated as `*.test.ts` next to the module they cover (Vitest, node environment).
- User-supplied content (customer names/addresses from Blanxer, parsed order fields) is HTML-escaped before interpolation into email templates (`lib/zoho/templates.ts`'s `escapeHtml`).
