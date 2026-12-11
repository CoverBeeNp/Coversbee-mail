-- supabase/migrations/0020_meta_several_ad_accounts.sql
--
-- Boosts made in the Instagram app are billed to a different ad account from
-- CoversBee Ads, so Meta figures come from several ad accounts. Sync state
-- moves from one row to one row per ad account. Safe to run straight after
-- 0019 whether or not a Meta sync has happened in between.

create table meta_ad_accounts (
  ad_account_id text primary key,
  currency text,
  timezone_name text,
  settled_through date,
  last_synced_at timestamptz
);

insert into meta_ad_accounts (ad_account_id, currency, timezone_name, settled_through, last_synced_at)
select ad_account_id, currency, timezone_name, settled_through, last_synced_at
from meta_ads_sync_state
where ad_account_id is not null;

alter table meta_ad_accounts enable row level security;
revoke all on meta_ad_accounts from anon, authenticated;
grant select, insert, update on meta_ad_accounts to service_role;

drop view daily_metrics;
drop view stg_ad_spend;
drop table meta_ads_sync_state;

create view stg_ad_spend with (security_invoker = true) as
select
  r.day,
  r.ad_account_id,
  a.currency,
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
left join meta_ad_accounts a on a.ad_account_id = r.ad_account_id;

-- Same columns as 0019. ad_currency lists every currency the day's spend
-- came in, so a mix ('NPR,USD') shows the sum can't be used as it is.
create view daily_metrics with (security_invoker = true) as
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
    sum(clicks) as ad_clicks, sum(link_clicks) as ad_link_clicks,
    string_agg(distinct currency, ',' order by currency) as ad_currency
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
  coalesce(a.ad_spend, 0) as ad_spend,
  coalesce(a.ad_impressions, 0) as ad_impressions,
  coalesce(a.ad_clicks, 0) as ad_clicks,
  coalesce(a.ad_link_clicks, 0) as ad_link_clicks,
  coalesce(a.ad_currency, (select string_agg(distinct currency, ',' order by currency) from meta_ad_accounts)) as ad_currency
from days d
left join sales s on s.day = d.day
left join items i on i.day = d.day
left join spend e on e.day = d.day
left join ads a on a.day = d.day;

revoke all on stg_ad_spend, daily_metrics from anon, authenticated;
grant select on stg_ad_spend, daily_metrics to service_role;
