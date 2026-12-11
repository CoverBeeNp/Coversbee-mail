-- supabase/migrations/0016_raw_blanxer_orders.sql
--
-- Data layers (see docs/data-model.md):
--   raw    each source's response saved exactly as received
--   stg_*  views that turn app tables and raw data into clean, typed rows
--
-- raw_blanxer_orders keeps Blanxer's full order detail, so a field Blanxer
-- already sends (product cost, payment method, city...) becomes one line in a
-- view rather than a new column and a re-sync. Sync writes it; nothing else does.
--
-- 0015 is left for the instagram branch, which isn't merged yet.

create table raw_blanxer_orders (
  id uuid primary key default gen_random_uuid(),
  blanxer_id text not null unique,
  order_number text not null,
  -- The order's creation time comes from Blanxer's list, not the detail.
  list_created_at timestamptz not null,
  -- Blanxer's version of the payload, compared on each sync to refresh it.
  blanxer_updated_at timestamptz,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

-- Holds customer names, phones and addresses, so it is closed like the
-- financial tables: RLS with no policies and only the service role granted.
alter table raw_blanxer_orders enable row level security;
revoke all on raw_blanxer_orders from anon, authenticated;
grant select, insert, update on raw_blanxer_orders to service_role;

-- One row per order, with the revenue rule written once. It must match
-- lib/analytics/orderFilters.ts: Cancelled and Returned aren't revenue, and an
-- order with no Blanxer status (manual sales) is. Revenue excludes the
-- delivery charge, which is collected for the courier.
--
-- security_invoker makes the view check access as the caller, so it can never
-- show more than the tables beneath it allow.
create view stg_orders with (security_invoker = true) as
select
  o.id as order_id,
  o.blanxer_id,
  o.blanxer_order_number as order_number,
  o.source,
  o.customer_id,
  o.created_at,
  o.blanxer_status,
  coalesce(o.blanxer_status, '') not in ('Cancelled', 'Returned') as is_revenue,
  o.subtotal,
  coalesce(o.delivery_charge, 0) as delivery_charge,
  coalesce(o.total, 0) as total,
  coalesce(o.total, 0) - coalesce(o.delivery_charge, 0) as net_revenue,
  o.dispatched_at,
  o.delivered_at,
  r.blanxer_id is not null as has_raw
from orders o
left join raw_blanxer_orders r on r.blanxer_id = o.blanxer_id;

-- One row per order line, from orders.parsed_items. Numbers are read only
-- when stored as numbers, so one odd historical row can't break the view.
create view stg_order_items with (security_invoker = true) as
select
  s.order_id,
  s.created_at,
  s.blanxer_status,
  s.is_revenue,
  i.line_number,
  i.item ->> 'name' as product_name,
  i.item ->> 'color' as color,
  i.item ->> 'variant' as variant,
  case when jsonb_typeof(i.item -> 'qty') = 'number' then (i.item ->> 'qty')::numeric end as qty,
  case when jsonb_typeof(i.item -> 'unitPrice') = 'number' then (i.item ->> 'unitPrice')::numeric end as unit_price,
  case when jsonb_typeof(i.item -> 'lineTotal') = 'number' then (i.item ->> 'lineTotal')::numeric end as line_total
from stg_orders s
join orders o on o.id = s.order_id
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(o.parsed_items) = 'array' then o.parsed_items else '[]'::jsonb end
) with ordinality as i(item, line_number);

revoke all on stg_orders, stg_order_items from anon, authenticated;
grant select on stg_orders, stg_order_items to service_role;
