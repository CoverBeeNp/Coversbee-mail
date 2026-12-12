-- supabase/migrations/0021_ad_results_and_channels.sql
--
-- Boosts mostly bring Instagram messages, not link clicks, so the results Meta
-- counts per boost get their own view, and daily_metrics gains them plus the
-- order split between website orders and orders staff enter (mostly from
-- messages). Safe to run more than once.

-- One row per ad per day: stg_ad_spend plus the results that matter here.
-- Meta ad ids are unique across ad accounts, so actions join on ad_id and day.
--   conversations       messaging conversations started (7-day attribution)
--   deep_conversations  conversations where the customer sent 3 or more messages
--   meta_orders         purchases Meta attributes to the ad (omni_purchase);
--                       Meta's own count, not matched to Blanxer orders
--   engagements         post engagement (likes, comments, saves, shares, clicks)
create or replace view stg_ad_results with (security_invoker = true) as
with results as (
  select
    day,
    ad_id,
    sum(value) filter (where action_type = 'onsite_conversion.messaging_conversation_started_7d') as conversations,
    sum(value) filter (where action_type = 'onsite_conversion.messaging_user_depth_3_message_send') as deep_conversations,
    sum(value) filter (where action_type = 'omni_purchase') as meta_orders,
    sum(value) filter (where action_type = 'post_engagement') as engagements
  from stg_ad_actions
  group by day, ad_id
)
select
  s.day,
  s.ad_account_id,
  s.currency,
  s.campaign_id,
  s.campaign_name,
  s.ad_id,
  s.ad_name,
  s.spend,
  s.impressions,
  s.clicks,
  s.link_clicks,
  coalesce(r.conversations, 0) as conversations,
  coalesce(r.deep_conversations, 0) as deep_conversations,
  coalesce(r.meta_orders, 0) as meta_orders,
  coalesce(r.engagements, 0) as engagements
from stg_ad_spend s
left join results r on r.day = s.day and r.ad_id = s.ad_id;

-- Same columns as 0020, with six added at the end:
--   website_orders, website_revenue  revenue orders placed on the website (channel 2)
--   staff_orders, staff_revenue      revenue orders staff entered in Blanxer (channel 1)
--   ad_conversations, ad_meta_orders the sums of the stg_ad_results columns
-- Orders entered outside Blanxer ('manual') and orders without a saved
-- Blanxer copy are in neither split, so the two can add up to less than orders.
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
    count(*) filter (where customer_order_seq > 1) as returning_orders,
    count(*) filter (where is_revenue and channel = 'website') as website_orders,
    coalesce(sum(net_revenue) filter (where is_revenue and channel = 'website'), 0) as website_revenue,
    count(*) filter (where is_revenue and channel = 'staff') as staff_orders,
    coalesce(sum(net_revenue) filter (where is_revenue and channel = 'staff'), 0) as staff_revenue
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
    string_agg(distinct currency, ',' order by currency) as ad_currency,
    sum(conversations) as ad_conversations, sum(meta_orders) as ad_meta_orders
  from stg_ad_results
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
  coalesce(a.ad_currency, (select string_agg(distinct currency, ',' order by currency) from meta_ad_accounts)) as ad_currency,
  coalesce(s.website_orders, 0) as website_orders,
  coalesce(s.website_revenue, 0) as website_revenue,
  coalesce(s.staff_orders, 0) as staff_orders,
  coalesce(s.staff_revenue, 0) as staff_revenue,
  coalesce(a.ad_conversations, 0) as ad_conversations,
  coalesce(a.ad_meta_orders, 0) as ad_meta_orders
from days d
left join sales s on s.day = d.day
left join items i on i.day = d.day
left join spend e on e.day = d.day
left join ads a on a.day = d.day;

revoke all on stg_ad_results, daily_metrics from anon, authenticated;
grant select on stg_ad_results, daily_metrics to service_role;
