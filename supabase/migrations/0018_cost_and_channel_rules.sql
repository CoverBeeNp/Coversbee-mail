-- supabase/migrations/0018_cost_and_channel_rules.sql
--
-- Two rules confirmed by the store owner on 2026-12-11:
--   - A product cost of 0 is a cost nobody entered, never a free item, so it
--     counts as missing rather than as zero cost.
--   - Blanxer's channel 1 is an order entered by staff, 2 a website order.

create or replace view stg_orders with (security_invoker = true) as
with base as (
  select
    o.*,
    coalesce(o.blanxer_status, '') not in ('Cancelled', 'Returned') as revenue_flag,
    r.blanxer_id as raw_id,
    r.payload
  from orders o
  left join raw_blanxer_orders r on r.blanxer_id = o.blanxer_id
)
select
  b.id as order_id,
  b.blanxer_id,
  b.blanxer_order_number as order_number,
  b.source,
  b.customer_id,
  b.created_at,
  b.blanxer_status,
  b.revenue_flag as is_revenue,
  b.subtotal,
  coalesce(b.delivery_charge, 0) as delivery_charge,
  coalesce(b.total, 0) as total,
  coalesce(b.total, 0) - coalesce(b.delivery_charge, 0) as net_revenue,
  b.dispatched_at,
  b.delivered_at,
  b.raw_id is not null as has_raw,
  (b.created_at at time zone 'Asia/Kathmandu')::date as order_day,
  raw_number(b.payload -> 'channel')::int as channel_code,
  b.payload ->> 'site_origin' as site_origin,
  b.payload ->> 'payment_method' as payment_method,
  b.payload ->> 'payment_status' as payment_status,
  b.payload ->> 'logistics_status' as logistics_status,
  nullif(btrim(b.payload ->> 'customer_address_city'), '') as city,
  raw_number(b.payload -> 'courier_fee') as courier_fee,
  raw_number(b.payload -> 'promo_total') as promo_total,
  nullif(b.payload -> 'discount' ->> 'code', '') as discount_code,
  case when b.revenue_flag and b.customer_id is not null then
    row_number() over (partition by b.customer_id, b.revenue_flag order by b.created_at, b.id)
  end as customer_order_seq,
  -- Added in 0018. Manual orders were entered by staff outside Blanxer.
  case
    when b.source = 'manual' then 'manual'
    when raw_number(b.payload -> 'channel') = 1 then 'staff'
    when raw_number(b.payload -> 'channel') = 2 then 'website'
  end as channel
from base b;

create or replace view stg_order_items with (security_invoker = true) as
select
  s.order_id,
  s.created_at,
  s.blanxer_status,
  s.is_revenue,
  i.line_number,
  i.item ->> 'name' as product_name,
  i.item ->> 'color' as color,
  i.item ->> 'variant' as variant,
  raw_number(i.item -> 'qty') as qty,
  raw_number(i.item -> 'unitPrice') as unit_price,
  raw_number(i.item -> 'lineTotal') as line_total,
  s.order_day,
  rl.line ->> 'product_id' as product_id,
  rl.line ->> 'variant_id' as variant_id,
  rl.line ->> 'sku' as sku,
  -- Changed in 0018: 0 means not entered, so it is left empty.
  nullif(raw_number(rl.line -> 'cost_per_item'), 0) as cost_per_item,
  nullif(raw_number(rl.line -> 'cost_per_item'), 0) * raw_number(i.item -> 'qty') as line_cost,
  coalesce(raw_number(rl.line -> 'returned_quantity'), 0) as returned_qty
from stg_orders s
join orders o on o.id = s.order_id
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(o.parsed_items) = 'array' then o.parsed_items else '[]'::jsonb end
) with ordinality as i(item, line_number)
left join raw_blanxer_orders r on r.blanxer_id = o.blanxer_id
left join lateral (
  select l.line
  from jsonb_array_elements(
    case when jsonb_typeof(r.payload -> 'ordered_products') = 'array' then r.payload -> 'ordered_products' else '[]'::jsonb end
  ) with ordinality as l(line, n)
  where l.n = i.line_number and l.line ->> 'product_name' = i.item ->> 'name'
) rl on true;

-- daily_metrics reads these views, so it picks up both rules unchanged.
revoke all on stg_orders, stg_order_items from anon, authenticated;
grant select on stg_orders, stg_order_items to service_role;
