# Coversbee Data

**Live app:** [coversbee-mail.vercel.app](https://coversbee-mail.vercel.app)

An internal tool for CoversBee staff. It keeps every Blanxer order and its customer, sends order status emails, and shows the store's sales, expenses and Instagram ad results, so staff don't have to work inside Blanxer, Meta or a generic email client.

## What it does

- **Today:** what needs doing now (orders to dispatch, late orders, unsent emails, failed sends) and how the month is going against the sales target.
- **Orders and customers:** every Blanxer order, with emails to the customer from the store's Zoho mailbox. Order received (with 5% off accessories until midnight) and Delivered (with a personal 20% code for slow-selling cases, valid two weeks) can be sent by the app, each with its own switch in the Email log. Cancelled is sent by staff. Codes from customers' screenshots are checked under Customers → Discount codes. The Email log shows whether customers are being told and why emails failed, and a failed one can be retried there. Retain Customer lists people who haven't ordered in a while, sends them a come-back email one at a time, and shows who ordered again.
- **Data (Finance):** revenue, expenses, profit and margin for any date range; returns, new and returning customers, delivery speed, seasonality, top products, colours and device models; a daily figures CSV.
- **Ads & sales:** Instagram boost spend (USD) next to sales: cost per conversation, sales per $1, the path from views to orders, higher- and lower-spend weeks compared, every boost, and a monthly table.
- **Restock and slow stock:** what to reorder, starting from the phone model, and which stock hasn't sold in 90 days with the money in it.
- **Expenses and statements:** expense tracking, orders made outside Blanxer, and a bank balance for each month end, compared with the sales and expenses recorded, with locked monthly statements to print or export. Closing a month records its last costs (ads from Meta's figures, salary, Daraz sales) and makes its report.

Staff sign in with a Supabase account. There's no public signup, and every page and API route needs a login except the customer unsubscribe link, password reset and the scheduled sync routes (which check a secret instead).

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    B[Blanxer API<br/>orders]
    M[Meta Marketing API<br/>boost results]
  end
  subgraph Triggers
    GH[GitHub Actions<br/>every 30 min]
    BTN[Sync button<br/>and every 15 min<br/>while the app is open]
  end
  subgraph App["Next.js app on Vercel"]
    CRON["/api/cron/*"]
    SYNC["/api/blanxer, /api/meta"]
    PAGES[Pages: Today, Orders,<br/>Data, Ads & sales]
  end
  subgraph DB["Supabase Postgres"]
    RAW[(raw tables<br/>full payloads)]
    APPT[(app tables<br/>orders, customers,<br/>expenses, email_log)]
    STG[[stg_* views<br/>clean rows]]
    REP[[daily_metrics<br/>one row per Nepal day]]
  end
  Z[Zoho Mail]

  GH --> CRON
  BTN --> SYNC
  CRON --> B & M
  SYNC --> B & M
  B --> RAW & APPT
  M --> RAW
  RAW --> STG
  APPT --> STG
  STG --> REP
  REP --> PAGES
  APPT --> PAGES
  PAGES -- status emails --> Z
```

- **Blanxer is the source of truth for orders.** Sync reads Blanxer's full order list, fetches details only for orders that changed, and saves both the app's order row and the full Blanxer payload (`raw_blanxer_orders`). It never deletes anything and never sends email.
- **Meta ad figures** are read per boost per day from both ad accounts (`raw_meta_ad_insights`), at most every 6 hours, re-reading the last 28 days because Meta revises them.
- **Website visits** are read from the Google Analytics Data API when the Website page is opened, and kept for an hour (`lib/website/`). They are not stored in the database.
- **Three data layers, all in Postgres:** raw tables keep each source's payload as sent; `stg_*` views turn them into clean rows with each business rule written once (what counts as revenue, the Nepal day, order channel, missing costs); report views such as `daily_metrics` add them up for pages and the CSV. Every table and view is described in [docs/data-model.md](docs/data-model.md).
- **Two order statuses.** `blanxer_status` is Blanxer's own status and drives revenue (Cancelled and Returned don't count, and the delivery charge is left out). `status` is the app's email workflow status: Delivered and Cancelled always apply, and in-between statuses only move forward. A null `status` means the order isn't in the workflow (historical orders and sales outside Blanxer).
- **Money:** sales are in rupees; ad spend stays in US dollars, as Meta bills it, except that closing a month records it in Expenses in rupees at the rate staff give. Statements are frozen once generated.

### Automation (GitHub Actions)

| Workflow | When | What |
| --- | --- | --- |
| `ci.yml` | Every PR and push to `master` | Unit tests, types, lint, build; then every migration on a real local Supabase Postgres, the view tests in `supabase/tests`, and a check that `lib/database.types.ts` matches the migrations. |
| `sync.yml` | Set to every 30 minutes, really every 4 to 7 hours, or by hand | Calls `/api/cron/blanxer`, `/api/cron/emails` and `/api/cron/meta` with `CRON_SECRET`. |
| `migrate.yml` | PRs that add a migration; push to `master` | Shows a dry run on the PR, applies new migrations on merge. Migrations must be additive and numbered after the latest one. |

### Where things are

| Path | What's there |
| --- | --- |
| `app/(staff)/` | Logged-in pages: `overview` (Today), `orders`, `customers`, `email-log`, `finance` (Data, Ads & sales, Website, restock, expenses, statements) |
| `app/api/` | Route handlers: Blanxer and Meta sync, `cron/*`, status emails, email retry, daily CSV, auth |
| `app/login`, `forgot-password`, `reset-password`, `unsubscribe` | Public pages |
| `proxy.ts` | The login check for pages and API routes (Next.js middleware) |
| `lib/blanxer`, `lib/meta` | Source clients and sync |
| `lib/orders`, `lib/customers`, `lib/expenses`, `lib/statements` | App logic for each area |
| `lib/metrics`, `lib/ads`, `lib/analytics` | Figures for the pages: daily metrics, ad insights, product and customer analysis |
| `lib/reports` | Report data kept ready between page loads, and what drops it after a change |
| `lib/supabase` | Supabase clients and `fetchAllRows` (reads past the 1,000-row limit) |
| `lib/zoho` | Zoho Mail client and email templates |
| `lib/database.types.ts` | Generated database types. Don't edit by hand. |
| `supabase/migrations` | The schema, views and access rules: the source of truth for the database |
| `supabase/tests` | Migration and view tests |
| `docs/` | `data-model.md` (tables and views); `history/` (the original design spec) |

## Hosting region

The Supabase project is in Mumbai (`ap-south-1`), so `vercel.json` runs the app's functions in Mumbai too (`bom1`). Every page makes several trips to the database one after another, so keep the two together if either moves.

## Environment variables

Copy `.env.example` to `.env.local` and fill in. In production they're set in Vercel.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project API URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key — safe to expose to the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key. **Server-only.** |
| `BLANXER_API_KEY` | Blanxer store API key (Blanxer dashboard → Settings → API), used by sync. Server-only. |
| `META_ADS_TOKEN` | Meta system user token with `ads_read` only, from the CoversBee Ads business portfolio (Settings → Users → System users). Optional: without it, ad figures are skipped. Server-only. |
| `META_AD_ACCOUNT_ID` | The ad accounts to read, comma-separated: `1194456349534792` (CoversBee Ads) and `502411478635503` (the account Instagram boosts are billed to). Each must be assigned to the system user with View performance. |
| `META_API_VERSION` | Optional. Marketing API version, default `v25.0`. Set it when Meta retires that version. |
| `GA4_PROPERTY_ID` | The number of the shop's Google Analytics property (Admin → Property details), not the `G-` code. Optional: without it, the Website page says it isn't connected. |
| `GA4_SERVICE_ACCOUNT_KEY` | The whole JSON key of a Google Cloud service account with the Viewer role on that property. The Google Analytics Data API must be enabled in its project. Server-only. |
| `CRON_SECRET` | A long random string (`openssl rand -hex 32`). The same value goes in the GitHub repository secret `CRON_SECRET`. Server-only. |
| `ZOHO_CLIENT_ID` / `ZOHO_CLIENT_SECRET` / `ZOHO_REFRESH_TOKEN` | Zoho Mail OAuth credentials (see below). Server-only. |
| `ZOHO_ACCOUNT_ID` | The Zoho Mail account ID for the sending mailbox. |
| `ZOHO_FROM_ADDRESS` | Sending address, e.g. `info@coversbee.com.np`. |
| `NEXT_PUBLIC_APP_URL` | The app's own public URL (e.g. `https://coversbee-mail.vercel.app`, or `http://localhost:3000` locally), used for the logo, unsubscribe and password reset links in emails. |

GitHub Actions also needs, under the repository's **Settings → Secrets and variables → Actions**: secrets `CRON_SECRET` and `SUPABASE_DB_URL` (Supabase → Connect → Session pooler, with the password filled in), and variable `APP_URL`.

The database also calls the Blanxer and email routes every 15 minutes (migration 0028), because GitHub's schedule is too slow for emails. It does nothing until the secret is stored once, in Supabase's SQL editor, with the same value as `CRON_SECRET`: `select vault.create_secret('<CRON_SECRET>', 'cron_secret');`

## Running locally

Requires Node. The local Supabase stack also needs Docker.

```bash
npm install
npx supabase start      # local Postgres/Auth/Studio
npx supabase db reset   # apply migrations
npm run dev             # http://localhost:3000
```

`npx supabase status` prints the local API URL and keys for `.env.local`.

```bash
npx vitest run       # unit tests
npm run test:db      # migration and view tests (PGlite in memory, no Docker needed)
npm run db:types     # regenerate lib/database.types.ts (needs the local Supabase running)
npx tsc --noEmit     # typecheck
npm run lint         # eslint
npm run build        # production build
```

## Setting up a fresh Supabase project

1. Create a project in the Supabase dashboard, then link it and push the migrations:

   ```bash
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

2. Create staff accounts: Supabase dashboard → Authentication → Users → Add user (email and password).

## Zoho OAuth setup

1. Register a **Self Client** at the [Zoho API Console](https://api-console.zoho.com/).
2. Generate an authorization code with scope `ZohoMail.messages.CREATE,ZohoMail.accounts.READ`.
3. Exchange it for tokens:

   ```bash
   curl -X POST https://accounts.zoho.com/oauth/v2/token \
     -d "grant_type=authorization_code" \
     -d "client_id=<CLIENT_ID>" \
     -d "client_secret=<CLIENT_SECRET>" \
     -d "code=<CODE>"
   ```

   The response's `refresh_token` is `ZOHO_REFRESH_TOKEN`. It doesn't expire under normal use.

4. Find `ZOHO_ACCOUNT_ID`: `GET https://mail.zoho.com/api/accounts` with `Authorization: Zoho-oauthtoken <access_token>`.

If the refresh token is ever revoked, the app sets `system_status.zoho_connected` to `false` and shows a banner. To reconnect, repeat steps 2–3 and update `ZOHO_REFRESH_TOKEN` in `.env.local` and Vercel.

### Zoho sending limits

Zoho Mail caps outgoing external mail at 50–500 emails an hour on a rolling basis, depending on sender reputation, and blocks bursts even under that cap with `550 5.4.6 Unusual sending activity detected`. This is why bulk campaigns were removed on 2026-10-31 (their tables stay as a record of past sends). Order emails and come-back emails go out one at a time, come-back emails are limited to 10 a day, and the app stops sending for an hour after a block. If sending is ever blocked, `mail.zoho.com/mailadmin` has a self-service unblock.

## Password reset

"Forgot password?" on the login page asks for an email. If it belongs to a staff account, the app creates a one-time Supabase recovery link and sends it from the Zoho mailbox, not Supabase's own mailer. The form answers the same way for unknown emails, and only one link per account goes out every 5 minutes. Opening the link doesn't use it up: the token is spent only when the new password is saved, so email scanners can't break it. The link lasts as long as Supabase's email OTP expiry (Authentication → Sign In / Providers → Email, 1 hour by default).
