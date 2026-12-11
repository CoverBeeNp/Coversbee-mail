-- supabase/migrations/0017_order_fields_and_daily_metrics.sql
--
-- Reads more of Blanxer's order detail (raw_blanxer_orders, 0016) into the
-- clean views, and adds the first report view, daily_metrics.
-- See docs/data-model.md.
--
-- `create or replace view` keeps every existing column in place and adds new
-- ones at the end, as Postgres requires.

-- A Blanxer number is read only when stored as a number.
create function raw_number(value jsonb) returns numeric
language sql immutable as $$
  select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end
$$;
revoke all on function raw_number(jsonb) from public, anon, authenticated;
grant execute on function raw_number(jsonb) to service_role;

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
  -- Added in 0017. Nepal business day, which daily figures group by.
  (b.created_at at time zone 'Asia/Kathmandu')::date as order_day,
  -- Blanxer's channel code, kept as a number until its meaning is confirmed.
  raw_number(b.payload -> 'channel')::int as channel_code,
  b.payload ->> 'site_origin' as site_origin,
  b.payload ->> 'payment_method' as payment_method,
  b.payload ->> 'payment_status' as payment_status,
  b.payload ->> 'logistics_status' as logistics_status,
  nullif(btrim(b.payload ->> 'customer_address_city'), '') as city,
  raw_number(b.payload -> 'courier_fee') as courier_fee,
  raw_number(b.payload -> 'promo_total') as promo_total,
  nullif(b.payload -> 'discount' ->> 'code', '') as discount_code,
  -- 1 for a customer's first real order, 2 for the next... Cancelled and
  -- returned orders get none, matching lib/analytics/customerMix.ts.
  case when b.revenue_flag and b.customer_id is not null then
    row_number() over (partition by b.customer_id, b.revenue_flag order by b.created_at, b.id)
  end as customer_order_seq
from base b;

-- Product cost comes from the matching line of Blanxer's order. parsed_items
-- is built from those lines in the same order (lib/blanxer/mapOrder.ts); the
-- product name must also match, so a line that can't be paired gets no cost
-- rather than a wrong one.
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
  -- Added in 0017.
  s.order_day,
  rl.line ->> 'product_id' as product_id,
  rl.line ->> 'variant_id' as variant_id,
  rl.line ->> 'sku' as sku,
  raw_number(rl.line -> 'cost_per_item') as cost_per_item,
  raw_number(rl.line -> 'cost_per_item') * raw_number(i.item -> 'qty') as line_cost,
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

-- One row per Nepal day from the first order or expense to today, including days with
-- no orders, so trends and projections see the quiet days too.
--
-- gross_profit is revenue less product cost only. Expenses already include
-- stock purchases, so never subtract both: that would count stock twice.
-- lines_without_cost says how far gross_profit can be trusted on a day.
create view daily_metrics with (security_invoker = true) as
with days as (
  select generate_series(
    least((select min(order_day) from stg_orders), (select min(expense_date) from expenses)),
    (now() at time zone 'Asia/Kathmandu')::date,
    interval '1 day'
  )::date as day
),
sales as (
  select
    order_day as day,
    count(*) filter (where is_revenue) as orders,
    count(*) filter (where blanxer_status = 'Cancelled') as cancelled_orders,
    count(*) filter (where blanxer_status = 'Returned') as returned_orders,
    coalesce(sum(net_revenue) filter (where is_revenue), 0) as revenue,
    count(*) filter (where customer_order_seq = 1) as new_customers,
    count(*) filter (where customer_order_seq > 1) as returning_orders
  from stg_orders
  group by order_day
),
items as (
  select
    order_day as day,
    coalesce(sum(qty), 0) as units,
    coalesce(sum(line_cost), 0) as product_cost,
    count(*) filter (where line_cost is null) as lines_without_cost
  from stg_order_items
  where is_revenue
  group by order_day
),
spend as (
  select expense_date as day, sum(amount) as expenses
  from expenses
  group by expense_date
)
select
  d.day,
  coalesce(s.orders, 0) as orders,
  coalesce(s.cancelled_orders, 0) as cancelled_orders,
  coalesce(s.returned_orders, 0) as returned_orders,
  coalesce(s.revenue, 0) as revenue,
  coalesce(i.units, 0) as units,
  case when coalesce(s.orders, 0) > 0 then round(s.revenue / s.orders, 2) end as average_order_value,
  coalesce(i.product_cost, 0) as product_cost,
  coalesce(s.revenue, 0) - coalesce(i.product_cost, 0) as gross_profit,
  coalesce(i.lines_without_cost, 0) as lines_without_cost,
  coalesce(s.new_customers, 0) as new_customers,
  coalesce(s.returning_orders, 0) as returning_orders,
  coalesce(e.expenses, 0) as expenses
from days d
left join sales s on s.day = d.day
left join items i on i.day = d.day
left join spend e on e.day = d.day;

revoke all on stg_orders, stg_order_items, daily_metrics from anon, authenticated;
grant select on stg_orders, stg_order_items, daily_metrics to service_role;
