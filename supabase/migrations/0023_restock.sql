-- supabase/migrations/0023_restock.sql
--
-- What to reorder from suppliers, per variant (design, colour and phone
-- model). Stock comes from Blanxer's product list, read on every Blanxer
-- sync (lib/blanxer/products.ts); sales come from stg_order_items, matched
-- on Blanxer's variant id. Additive only.

-- One row per Blanxer product, exactly as listed. Each variant's stock on
-- hand is in payload -> variants[] -> quantity. Every product from one read
-- shares the same fetched_at.
create table raw_blanxer_products (
  blanxer_product_id text primary key,
  name text,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

-- One row: the weeks staff plan around, editable on the Restock page.
--   lead_weeks    from placing an order with the supplier to having the stock:
--                 3 weeks by air (the default), about 2 months by road
--   cover_weeks   how many weeks of sales each order should last
--   safety_weeks  extra stock held for a busier week than usual
create table restock_settings (
  id boolean primary key default true,
  lead_weeks numeric not null default 3 check (lead_weeks >= 0 and lead_weeks <= 26),
  cover_weeks numeric not null default 4 check (cover_weeks > 0 and cover_weeks <= 52),
  safety_weeks numeric not null default 1 check (safety_weeks >= 0 and safety_weeks <= 26),
  updated_at timestamptz not null default now(),
  constraint restock_settings_singleton check (id)
);
insert into restock_settings (id) values (true);

alter table raw_blanxer_products enable row level security;
alter table restock_settings enable row level security;
revoke all on raw_blanxer_products, restock_settings from anon, authenticated;
grant select, insert, update on raw_blanxer_products to service_role;
grant select, update on restock_settings to service_role;

-- One row per variant in Blanxer's latest product list. Products left out of
-- the latest read have been removed from the store, so they are left out too.
-- option_name is Blanxer's variant name, usually 'Colour/Phone model'.
create view stg_product_variants with (security_invoker = true) as
select
  p.blanxer_product_id as product_id,
  p.payload ->> 'name' as product_name,
  p.payload ->> 'status' as product_status,
  case when (p.payload ->> 'created_at') ~ '^\d{4}-\d{2}-\d{2}' then (p.payload ->> 'created_at')::timestamptz end as product_created_at,
  v.variant ->> '_id' as variant_id,
  v.variant ->> 'option_name' as option_name,
  v.position as variant_position,
  raw_number(v.variant -> 'price') as price,
  -- 0 means not entered, as for order lines (0018).
  nullif(raw_number(v.variant -> 'cost_per_item'), 0) as cost_per_item,
  coalesce(raw_number(v.variant -> 'quantity'), 0) as stock
from raw_blanxer_products p
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(p.payload -> 'variants') = 'array' then p.payload -> 'variants' else '[]'::jsonb end
) with ordinality as v(variant, position)
where p.fetched_at = (select max(fetched_at) from raw_blanxer_products)
  and v.variant ->> '_id' is not null;

-- Units sold per variant, less returns, over the last 7, 30 and 90 Nepal
-- days (today included), from revenue orders only.
create view variant_sales with (security_invoker = true) as
with today as (select (now() at time zone 'Asia/Kathmandu')::date as day)
select
  i.variant_id,
  coalesce(sum(i.qty - i.returned_qty) filter (where i.order_day > t.day - 7), 0) as units_7,
  coalesce(sum(i.qty - i.returned_qty) filter (where i.order_day > t.day - 30), 0) as units_30,
  coalesce(sum(i.qty - i.returned_qty) filter (where i.order_day > t.day - 90), 0) as units_90,
  max(i.order_day) as last_sale_day
from stg_order_items i
cross join today t
where i.is_revenue and i.variant_id is not null
group by i.variant_id;

-- One row per variant: stock, sales speed and how many to order.
--   window_days  days the variant could have sold in the last 90: a product
--                listed more recently gets a shorter window (at least 14 days)
--   weekly_rate  units a week: half the last 30 days' pace, half the longer
--                window's, so a recent jump counts without one busy week
--                deciding everything
--   weeks_left   stock on hand divided by weekly_rate (null with no sales)
--   order_qty    when stock lasts no longer than lead + safety weeks: enough
--                to cover lead + cover + safety weeks of sales, less stock on
--                hand, rounded up
--   status       'out' (sold in the last 90 days, none left), 'reorder',
--                'ok', or 'no_recent_sales'
--   trend        the last 30 days against the longer window: 'up' (25% or
--                more faster), 'down' (25% or more slower) or 'flat'; null
--                below 3 units in 90 days
create view restock_suggestions with (security_invoker = true) as
with settings as (
  select lead_weeks, cover_weeks, safety_weeks from restock_settings where id
),
base as (
  select
    v.*,
    greatest(v.stock, 0) as on_hand,
    coalesce(s.units_7, 0) as units_7,
    coalesce(s.units_30, 0) as units_30,
    coalesce(s.units_90, 0) as units_90,
    s.last_sale_day,
    greatest(14, least(90, coalesce((now() at time zone 'Asia/Kathmandu')::date - (v.product_created_at at time zone 'Asia/Kathmandu')::date + 1, 90))) as window_days
  from stg_product_variants v
  left join variant_sales s on s.variant_id = v.variant_id
),
rated as (
  select
    b.*,
    7.0 * b.units_30 / least(30, b.window_days) as rate_30,
    7.0 * b.units_90 / b.window_days as rate_long
  from base b
),
planned as (
  select
    r.*,
    round((r.rate_30 + r.rate_long) / 2, 3) as weekly_rate,
    st.lead_weeks,
    st.cover_weeks,
    st.safety_weeks
  from rated r
  cross join settings st
),
ordered as (
  select
    p.*,
    case when p.weekly_rate > 0 then round(p.on_hand / p.weekly_rate, 1) end as weeks_left,
    case
      when p.weekly_rate > 0 and p.on_hand <= p.weekly_rate * (p.lead_weeks + p.safety_weeks)
        then greatest(0, ceil(p.weekly_rate * (p.lead_weeks + p.cover_weeks + p.safety_weeks) - p.on_hand))
      else 0
    end::int as order_qty
  from planned p
)
select
  product_id,
  product_name,
  variant_id,
  option_name,
  variant_position,
  price,
  cost_per_item,
  stock,
  units_7,
  units_30,
  units_90,
  last_sale_day,
  window_days,
  weekly_rate,
  weeks_left,
  order_qty,
  order_qty * cost_per_item as order_cost,
  case
    when units_90 <= 0 then 'no_recent_sales'
    when on_hand <= 0 then 'out'
    when order_qty > 0 then 'reorder'
    else 'ok'
  end as status,
  case
    when units_90 < 3 then null
    when rate_30 >= rate_long * 1.25 then 'up'
    when rate_30 <= rate_long * 0.75 then 'down'
    else 'flat'
  end as trend,
  lead_weeks,
  cover_weeks,
  safety_weeks
from ordered;

revoke all on stg_product_variants, variant_sales, restock_suggestions from anon, authenticated;
grant select on stg_product_variants, variant_sales, restock_suggestions to service_role;
