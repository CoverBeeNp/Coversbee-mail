# Data model

Every table and view in the database, one line each. The migrations in `supabase/migrations/` hold the exact columns, access rules and grants.

## Layers

Data moves through three layers, all inside the one Supabase Postgres database:

| Layer | What it holds | Written by |
| --- | --- | --- |
| Raw | Each source's response, saved exactly as received | Sync code only |
| Clean (`stg_*`) | Views that turn app tables and raw data into typed rows, one rule per meaning | Migrations |
| Reports | Views shaped to answer a question, built on the clean views | Migrations (none yet) |

A new figure usually needs only a view. When a source already sends a field, read it from the raw payload in a view rather than adding a column and syncing again.

Clean and report views are created `with (security_invoker = true)`, so they never show more than the tables beneath them allow. Grant them to `service_role` only, as with the financial tables.

## Raw

| Table | One row per | Notes |
| --- | --- | --- |
| `raw_blanxer_orders` | Blanxer order | Full order detail in `payload`. Saved on every sync, and older orders are filled in after real changes (`lib/blanxer/sync.ts`). Holds customer details: service role only |

## Clean views

| View | One row per | Notes |
| --- | --- | --- |
| `stg_orders` | Order, Blanxer or manual | `is_revenue` (not Cancelled or Returned) and `net_revenue` (total less delivery charge), matching `lib/analytics/orderFilters.ts`. `has_raw` shows whether a full Blanxer copy exists |
| `stg_order_items` | Order line | From `orders.parsed_items`, with `is_revenue` from its order |

## App tables

| Table | Holds |
| --- | --- |
| `orders` | Every order. `blanxer_status` drives revenue, `status` is the email workflow (null means outside it) |
| `customers` | Customers matched by Blanxer id, then phone, then email |
| `email_log` | Every email send attempt |
| `expense_categories`, `expenses` | Expenses entered by hand, including ad spend |
| `bank_balance` | One row: the balance staff last entered |
| `monthly_statements` | Frozen monthly P&L snapshots. Never recomputed |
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
