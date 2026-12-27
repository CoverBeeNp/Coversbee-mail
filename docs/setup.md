# Setup and hosting

Everything needed to connect, host or rebuild the app. For what the app does, see the [README](../README.md).

## Environment variables

Copy `.env.example` to `.env.local` and fill in. In production they're set in Vercel.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project API URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key, safe to expose to the browser. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key. **Server-only.** |
| `BLANXER_API_KEY` | Blanxer store API key (Blanxer dashboard → Settings → API), used by sync. Server-only. |
| `META_ADS_TOKEN` | Meta system user token with `ads_read` only, from the CoversBee Ads business portfolio (Settings → Users → System users). Optional: without it, ad figures are skipped. Server-only. |
| `META_AD_ACCOUNT_ID` | The ad accounts to read, comma-separated: `1194456349534792` (CoversBee Ads) and `502411478635503` (the account Instagram boosts are billed to). Each must be assigned to the system user with View performance. |
| `META_API_VERSION` | Optional. Marketing API version, default `v25.0`. Set it when Meta retires that version. |
| `GA4_PROPERTY_ID` | The number of the shop's Google Analytics property (Admin → Property details), not the `G-` code. Optional: without it, the Website page says it isn't connected. |
| `GA4_SERVICE_ACCOUNT_KEY` | The whole JSON key of a Google Cloud service account with the Viewer role on that property. The Google Analytics Data API must be enabled in its project. Server-only. |
| `CRON_SECRET` | A long random string (`openssl rand -hex 32`). The same value goes in the GitHub repository secret `CRON_SECRET`. Server-only. |
| `ZOHO_CLIENT_ID` / `ZOHO_CLIENT_SECRET` / `ZOHO_REFRESH_TOKEN` | Zoho Mail OAuth credentials (see Zoho OAuth setup below). Server-only. |
| `ZOHO_ACCOUNT_ID` | The Zoho Mail account ID for the sending mailbox. |
| `ZOHO_FROM_ADDRESS` | Sending address, e.g. `info@coversbee.com.np`. |
| `NEXT_PUBLIC_APP_URL` | The app's own public URL (e.g. `https://coversbee-mail.vercel.app`, or `http://localhost:3000` locally), used for the logo, unsubscribe and password reset links in emails. |

GitHub Actions also needs, under the repository's **Settings → Secrets and variables → Actions**: secrets `CRON_SECRET` and `SUPABASE_DB_URL` (Supabase → Connect → Session pooler, with the password filled in), and variable `APP_URL`.

The database also calls the Blanxer and email routes every 15 minutes (migration 0028), because GitHub's schedule is too slow for emails. It does nothing until the secret is stored once, in Supabase's SQL editor, with the same value as `CRON_SECRET`: `select vault.create_secret('<CRON_SECRET>', 'cron_secret');`

## Automation (GitHub Actions)

| Workflow | When | What |
| --- | --- | --- |
| `ci.yml` | Every PR and push to `master` | Unit tests, types, lint, build; then every migration on a real local Supabase Postgres, the view tests in `supabase/tests`, and a check that `lib/database.types.ts` matches the migrations. |
| `sync.yml` | Set to every 30 minutes, really every 4 to 7 hours, or by hand | Calls `/api/cron/blanxer`, `/api/cron/emails` and `/api/cron/meta` with `CRON_SECRET`. |
| `migrate.yml` | PRs that add a migration; push to `master` | Shows a dry run on the PR, applies new migrations on merge. Migrations must be additive and numbered after the latest one. |

## Hosting region

The Supabase project is in Mumbai (`ap-south-1`), so `vercel.json` runs the app's functions in Mumbai too (`bom1`). Every page makes several trips to the database one after another, so keep the two together if either moves.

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
