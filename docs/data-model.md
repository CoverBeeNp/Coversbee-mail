# Data model

Every table and view in the database, one line each. The migrations in `supabase/migrations/` hold the exact columns, access rules and grants.

## Layers

Data moves through three layers, all inside the one Supabase Postgres database:

| Layer | What it holds | Written by |
| --- | --- | --- |
| Raw | Each source's response, saved exactly as received | Sync code only |
| Clean (`stg_*`) | Views that turn app tables and raw data into typed rows, one rule per meaning | Migrations |
| Reports | Views shaped to answer a question, built on the clean views | Migrations |

A new figure usually needs only a view. When a source already sends a field, read it from the raw payload in a view rather than adding a column and syncing again.

Clean and report views are created `with (security_invoker = true)`, so they never show more than the tables beneath them allow. Grant them to `service_role` only, as with the financial tables.

## Raw

| Table | One row per | Notes |
| --- | --- | --- |
| `raw_blanxer_orders` | Blanxer order | Full order detail in `payload`. Saved on every sync, and older orders are filled in after real changes (`lib/blanxer/sync.ts`). Holds customer details: service role only. `cod_to_collect` and `payment_status` are not reliable: the courier's payments aren't updated in Blanxer |
| `raw_blanxer_products` | Blanxer product | The product as listed by `GET /product/:store_id`, read on every Blanxer sync (`lib/blanxer/products.ts`). Each variant's stock on hand is `payload -> variants[] -> quantity`; the product-level `quantity` is sometimes 0 when variants have stock, so it isn't used. One read shares one `fetched_at`, and views use only the latest read |
| `raw_meta_ad_insights` | Boost (Meta ad) and day | Meta's figures as returned, in the ad account's time zone and currency (`lib/meta/syncAds.ts`). The first sync reads from 2025, later ones re-read the last 28 days, which Meta can still revise |
| `meta_ad_accounts` | Ad account | Its currency and time zone, how far figures are settled (`settled_through`, and `audience_settled_through` for the age and gender split), and when they were last read. Instagram boosts and CoversBee Ads bill to different accounts, so there can be several |
| `raw_meta_ad_audience` | Boost, day, age band and gender | The same daily figures split by `age` (Meta's bands, e.g. `18-24`) and `gender` (`female`, `male`, `unknown`), as returned. Meta leaves out groups too small to report, so these don't always add up to `raw_meta_ad_insights`. Same 28-day re-read |
| `meta_ads` | Boost (Meta ad) | Its name and post caption (`creative.body`) as Meta last returned them, read on each Meta sync, archived and deleted ads included |
| `meta_ad_products` | Boost | The case design its caption names (`product_name`, null for none) and `matched_by`: `caption`, `alias` or `none`. Worked out again after each Meta sync by `lib/meta/adProducts.ts` with the rules in `lib/ads/matchProduct.ts` |

## Clean views

| View | One row per | Notes |
| --- | --- | --- |
| `stg_orders` | Order, Blanxer or manual | `is_revenue` (not Cancelled or Returned) and `net_revenue` (total less delivery charge), matching `lib/analytics/orderFilters.ts`. `has_raw` shows whether a full Blanxer copy exists. `channel` is `staff` (Blanxer code 1, entered by staff), `website` (code 2) or `manual` (outside Blanxer). From Blanxer: `channel_code`, `site_origin`, `payment_method`, `payment_status`, `logistics_status`, `city`, `courier_fee`, `promo_total`, `discount_code`. `order_day` is the Nepal date. `customer_order_seq` is 1 for a customer's first real order |
| `stg_ad_spend` | Boost and day | Spend, impressions, reach, clicks and link clicks as numbers, with the campaign and ad names and the account's `currency`. Reach can't be added up across boosts or days |
| `stg_ad_actions` | Boost, day and action type | Meta's action counts (post engagement, messages started...) under Meta's own `action_type` names |
| `stg_ad_results` | Boost and day | `stg_ad_spend` plus the results that matter for boosts: `conversations` (messages started, 7-day attribution), `deep_conversations` (customer sent 3+ messages), `meta_orders` (Meta's `omni_purchase` estimate, not matched to Blanxer) and `engagements`. Read by the Ads & sales page |
| `stg_ad_audience` | Boost, day, age band and gender | Spend, impressions, reach, clicks, `conversations`, `deep_conversations` and `meta_orders` as in `stg_ad_results` |
| `stg_ads` | Boost | Name, caption, matched `product_name` and `matched_by` |
| `stg_product_variants` | Variant in Blanxer's latest product list | `product_name`, `option_name` ('Colour/Phone model'), `price`, `cost_per_item` (0 counts as not entered) and `stock` |
| `variant_sales` | Variant sold | Units sold less returns in the last 7, 30 and 90 Nepal days and `last_sale_day`, from revenue lines of `stg_order_items` with a Blanxer `variant_id` |
| `stg_order_items` | Order line | From `orders.parsed_items`, with `is_revenue` from its order. `cost_per_item`, `line_cost`, `sku`, `product_id`, `variant_id` and `returned_qty` come from the matching Blanxer line, paired by position and product name. Unpaired lines have no cost, and a cost of 0 counts as not entered |

## Report views

| View | One row per | Notes |
| --- | --- | --- |
| `daily_metrics` | Nepal day, from the first order, expense or ad day to today, including days with no orders | Orders, cancelled, returned, revenue, units, average order value, product cost, gross profit, lines without cost, new customers, returning orders, expenses, ad spend, impressions, clicks and link clicks in `ad_currency`, website and staff-entered orders and revenue (`website_orders`, `website_revenue`, `staff_orders`, `staff_revenue`, from Blanxer's channel; manual orders are in neither), and ad conversations and Meta-counted orders (`ad_conversations`, `ad_meta_orders`). Download it as CSV from Finance, or at `/api/data/daily-metrics` |

| `ad_audience_by_product` | Day, case design, gender and age band | `stg_ad_audience` added up over every boost about the design (`product_name` null for boosts that name none), with `boosts` counted. No reach, since it can't be added up. `row_key` is unique, for paging. Read by the Ads & sales page |

| `restock_suggestions` | Variant | Stock, sales, `weekly_rate` (half the 30-day pace, half the 90-day pace, over a shorter window of at least 14 days for products listed recently), `weeks_left`, `order_qty` (when stock lasts no longer than lead + safety weeks: lead + cover + safety weeks of sales less stock, rounded up), `order_cost`, `status` (`out`, `reorder`, `ok`, `no_recent_sales`) and `trend`. Weeks come from `restock_settings`. Read by Finance → Restock |

Reading `daily_metrics`:

- Days are Nepal dates (`Asia/Kathmandu`). The finance pages use the same Nepal days.
- `gross_profit` is revenue less product cost only. Expenses already include stock purchases, so don't subtract both.
- Lines with no cost (including a cost of 0, which means nobody entered it) count as zero cost, so `gross_profit` is overstated on a day with `lines_without_cost` above 0.
- Ad figures are in the ad accounts' currency (`ad_currency`, USD for both accounts), and stay in USD. A value like `NPR,USD` means the day mixes currencies and `ad_spend` can't be used as it is. Days are each ad account's own days: CoversBee Ads uses Asia/Kathmandu, but the Instagram boost account (`502411478635503`) uses America/Chicago, so compare ads with orders by week or month. Hand-entered ad expenses stay in `expenses`: don't add the two together.
- `new_customers` counts a customer's first real order. Cancelled and returned orders don't make someone a customer.

`raw_number(jsonb)` reads a Blanxer value as a number only when it is stored as one. `raw_decimal(jsonb)` also reads numeric strings, as Meta sends them.

## App tables

| Table | Holds |
| --- | --- |
| `orders` | Every order. `blanxer_status` drives revenue, `status` is the email workflow (null means outside it) |
| `customers` | Customers matched by Blanxer id, then phone, then email |
| `email_log` | Every email send attempt |
| `expense_categories`, `expenses` | Expenses entered by hand, including ad spend |
| `expense_bills` | Photos and PDFs of bills, one row a file: `expense_id`, `path` in the private storage bucket `bills`, `name` and `size_bytes`. Deleting an expense deletes its rows, and the app deletes the files |
| `restock_settings` | One row: `lead_weeks` (3, by air; about 9 by road), `cover_weeks` (4) and `safety_weeks` (1). The page shows them but has no form: change them in the Supabase dashboard |
| `expense_repayments` | Expenses someone else paid that the business pays back: `paid_on` is null while owed, then the day the money left the bank. `repay_to` is null when it goes to whoever paid |
| `automatic_emails` | The emails the app can send by itself: `received`, `delivered` and `eight_weeks` (8 weeks after a customer's last order). `on_since` is null while one is off, and only later orders are emailed |
| `order_offers` | One row per order and automatic email, added before sending so it can't go out twice. `code` is the customer's personal discount code, with `expires_at` and `used_at` |
| `events` | The holidays and events on Events & offers: first and last day, `date_confirmed` (false until Hamro Patro has published the day), `skipped`, and `added_by_staff`. Offers aren't stored: they are read from Blanxer |
| `sales_targets` | One row per month in which staff set the sales target on Today (`amount`, revenue without delivery). A month without one uses the latest before it, and 0 means no target |
| `bank_balance` | One row: the balance staff last entered |
| `month_reports` | The report made when a month is closed (`figures`, worked out by `lib/closing/monthReport.ts`), kept as it was until staff press Update figures. `close_month()` saves it with the month's costs, Daraz sales, statement and next target, all or nothing |
| `monthly_statements` | One row a month: the bank balance staff type in for the month end (`closing_balance`, can be corrected) and that month's figures, which stay as saved until staff press Update figures (`update_month_figures()`). `lib/statements/ledger.ts` compares the change in balance with `daily_metrics`, leaving out expenses whose `paid_by` isn't Coversbee, except ads being paid back, which count as Coversbee's and come off the balance until paid. `closing_balance` is stored before they come off. `notes` holds what staff write on the report |
| `month_versions` | Earlier versions of a month, one row each time its figures are updated: the `statement` and the report's `figures` (null without a report) as they were, with `saved_at` and `replaced_at` |
| `blanxer_sync_state` | One row: when the last complete sync ran |
| `zoho_oauth_state`, `system_status` | One row each: Zoho token and connection status |
| `test_recipients` | Addresses allowed to receive test emails |
| `campaigns`, `campaign_recipients` | History from the removed campaigns feature |

## Checking what Blanxer sends

Run this in the Supabase SQL editor to list the fields in the saved payloads. It returns field names and counts only, no customer data:

```sql
select key, count(*) as orders
from raw_blanxer_orders, jsonb_object_keys(payload) as key
group by key
order by key;

select key, count(*) as lines
from raw_blanxer_orders,
  jsonb_array_elements(payload -> 'ordered_products') as line,
  jsonb_object_keys(line) as key
group by key
order by key;
```
