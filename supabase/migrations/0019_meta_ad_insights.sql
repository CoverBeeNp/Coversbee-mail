-- supabase/migrations/0019_meta_ad_insights.sql
--
-- Meta ad results, read with the Marketing API (lib/meta/). The store's ads
-- are boosted posts in ad account 1194456349534792. Hand-entered ad expenses
-- stay the record of money paid out; this explains where it went, by day and
-- by boost. See docs/data-model.md.

-- One row per ad per day, exactly as Meta returned it. Meta reports days in
-- the ad account's time zone, and amounts in the account's currency.
create table raw_meta_ad_insights (
  id uuid primary key default gen_random_uuid(),
  ad_account_id text not null,
  ad_id text not null,
  day date not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  unique (ad_account_id, ad_id, day)
);

-- One row: the account's currency and time zone as last read, and how far
-- back figures are settled. Meta can revise the last 28 days, so those are
-- read again on every sync.
create table meta_ads_sync_state (
  id boolean primary key default true,
  ad_account_id text,
  currency text,
  timezone_name text,
  settled_through date,
  last_synced_at timestamptz,
  constraint meta_ads_sync_state_singleton check (id)
);
insert into meta_ads_sync_state (id) values (true);

alter table raw_meta_ad_insights enable row level security;
alter table meta_ads_sync_state enable row level security;
revoke all on raw_meta_ad_insights, meta_ads_sync_state from anon, authenticated;
grant select, insert, update on raw_meta_ad_insights to service_role;
grant select, update on meta_ads_sync_state to service_role;

-- Meta sends amounts and counts as strings ("5339.5"), so this reads a JSON
-- number or a numeric string, and nothing else.
create function raw_decimal(value jsonb) returns numeric
language sql immutable as $$
  select case
    when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric
    when jsonb_typeof(value) = 'string' and (value #>> '{}') ~ '^-?[0-9]+(\.[0-9]+)?$' then (value #>> '{}')::numeric
  end
$$;
revoke all on function raw_decimal(jsonb) from public, anon, authenticated;
grant execute on function raw_decimal(jsonb) to service_role;

-- One row per boost per day. Reach is per ad and day: it can't be added up
-- across ads or days, because the same person can be reached by several.
create view stg_ad_spend with (security_invoker = true) as
select
  r.day,
  r.ad_account_id,
  st.currency,
  r.payload ->> 'campaign_id' as campaign_id,
  r.payload ->> 'campaign_name' as campaign_name,
  r.payload ->> 'adset_id' as adset_id,
  r.ad_id,
  r.payload ->> 'ad_name' as ad_name,
  coalesce(raw_decimal(r.payload -> 'spend'), 0) as spend,
  coalesce(raw_decimal(r.payload -> 'impressions'), 0) as impressions,
  raw_decimal(r.payload -> 'reach') as reach,
  coalesce(raw_decimal(r.payload -> 'clicks'), 0) as clicks,
  coalesce(raw_decimal(r.payload -> 'inline_link_clicks'), 0) as link_clicks
from raw_meta_ad_insights r
left join meta_ads_sync_state st on st.id;

-- One row per boost, day and action type (post engagement, messages started,
-- link clicks...), as Meta names them, so no action type has to be guessed.
create view stg_ad_actions with (security_invoker = true) as
select
  r.day,
  r.ad_id,
  a.action ->> 'action_type' as action_type,
  raw_decimal(a.action -> 'value') as value
from raw_meta_ad_insights r
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(r.payload -> 'actions') = 'array' then r.payload -> 'actions' else '[]'::jsonb end
) as a(action);

-- daily_metrics gains ad columns at the end. Ad days are the ad account's
-- days; set its time zone to Asia/Kathmandu so they line up with order days.
-- Ratios are left to the reader: a single day is too noisy for them.
create or replace view daily_metrics with (security_invoker = true) as
with days as (
  select generate_series(
    least(
      (select min(order_day) from stg_orders),
      (select min(expense_date) from expenses),
      (select min(day) from raw_meta_ad_insights)
    ),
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
),
ads as (
  select day, sum(spend) as ad_spend, sum(impressions) as ad_impressions,
    sum(clicks) as ad_clicks, sum(link_clicks) as ad_link_clicks
  from stg_ad_spend
  group by day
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
  coalesce(e.expenses, 0) as expenses,
  -- Added in 0019, in the ad account's currency (ad_currency).
  coalesce(a.ad_spend, 0) as ad_spend,
  coalesce(a.ad_impressions, 0) as ad_impressions,
  coalesce(a.ad_clicks, 0) as ad_clicks,
  coalesce(a.ad_link_clicks, 0) as ad_link_clicks,
  (select currency from meta_ads_sync_state where id) as ad_currency
from days d
left join sales s on s.day = d.day
left join items i on i.day = d.day
left join spend e on e.day = d.day
left join ads a on a.day = d.day;

revoke all on stg_ad_spend, stg_ad_actions, daily_metrics from anon, authenticated;
grant select on stg_ad_spend, stg_ad_actions, daily_metrics to service_role;
