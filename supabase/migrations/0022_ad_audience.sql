-- supabase/migrations/0022_ad_audience.sql
--
-- Who responds to each boost (by age band and gender), and which case design
-- each boost is about, so ads can be read by design. Meta's figures are read
-- with the same token and sync as 0019 (lib/meta/syncAds.ts); the design is
-- matched from the post caption in code (lib/ads/matchProduct.ts).
-- Additive only: no existing view changes.

-- One row per ad, day, age band and gender, exactly as Meta returned it.
-- Meta leaves out groups too small to report, so these don't always add up
-- to raw_meta_ad_insights.
create table raw_meta_ad_audience (
  id uuid primary key default gen_random_uuid(),
  ad_account_id text not null,
  ad_id text not null,
  day date not null,
  age text not null,
  gender text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  unique (ad_account_id, ad_id, day, age, gender)
);

-- One row per ad: its name and post caption as Meta last returned them.
create table meta_ads (
  ad_id text primary key,
  ad_account_id text not null,
  name text,
  caption text,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

-- The case design each ad's caption names, worked out again on every Meta
-- sync. product_name is null when the caption names no design.
--   matched_by  'caption' (the product name), 'alias' (another name the store
--               uses for it), or 'none'
create table meta_ad_products (
  ad_id text primary key,
  product_name text,
  matched_by text not null check (matched_by in ('caption', 'alias', 'none')),
  matched_at timestamptz not null default now()
);

-- The audience figures have their own progress, so they are read from the
-- start of the history even where the main figures are already settled.
alter table meta_ad_accounts add column if not exists audience_settled_through date;

alter table raw_meta_ad_audience enable row level security;
alter table meta_ads enable row level security;
alter table meta_ad_products enable row level security;
revoke all on raw_meta_ad_audience, meta_ads, meta_ad_products from anon, authenticated;
grant select, insert, update on raw_meta_ad_audience, meta_ads, meta_ad_products to service_role;

-- One row per ad, day, age band and gender, with the same results as
-- stg_ad_results. gender is 'female', 'male' or 'unknown'.
create view stg_ad_audience with (security_invoker = true) as
select
  r.day,
  r.ad_account_id,
  a.currency,
  r.ad_id,
  r.age,
  r.gender,
  coalesce(raw_decimal(r.payload -> 'spend'), 0) as spend,
  coalesce(raw_decimal(r.payload -> 'impressions'), 0) as impressions,
  raw_decimal(r.payload -> 'reach') as reach,
  coalesce(raw_decimal(r.payload -> 'clicks'), 0) as clicks,
  coalesce(act.conversations, 0) as conversations,
  coalesce(act.deep_conversations, 0) as deep_conversations,
  coalesce(act.meta_orders, 0) as meta_orders
from raw_meta_ad_audience r
left join meta_ad_accounts a on a.ad_account_id = r.ad_account_id
left join lateral (
  select
    sum(raw_decimal(x -> 'value')) filter (where x ->> 'action_type' = 'onsite_conversion.messaging_conversation_started_7d') as conversations,
    sum(raw_decimal(x -> 'value')) filter (where x ->> 'action_type' = 'onsite_conversion.messaging_user_depth_3_message_send') as deep_conversations,
    sum(raw_decimal(x -> 'value')) filter (where x ->> 'action_type' = 'omni_purchase') as meta_orders
  from jsonb_array_elements(case when jsonb_typeof(r.payload -> 'actions') = 'array' then r.payload -> 'actions' else '[]'::jsonb end) x
) act on true;

-- One row per ad: name, caption and the design it was matched to.
create view stg_ads with (security_invoker = true) as
select
  m.ad_id,
  m.ad_account_id,
  m.name,
  m.caption,
  p.product_name,
  coalesce(p.matched_by, 'none') as matched_by
from meta_ads m
left join meta_ad_products p on p.ad_id = m.ad_id;

-- One row per day, design, gender and age band: the audience figures of every
-- boost about that design added up. product_name is null for boosts whose
-- caption names no design. Reach is left out, because it can't be added up.
-- row_key is unique, for reading every row in pages.
create view ad_audience_by_product with (security_invoker = true) as
select
  concat_ws('|', s.day, coalesce(p.product_name, ''), s.gender, s.age) as row_key,
  s.day,
  p.product_name,
  s.gender,
  s.age,
  sum(s.spend) as spend,
  sum(s.impressions) as impressions,
  sum(s.clicks) as clicks,
  sum(s.conversations) as conversations,
  sum(s.deep_conversations) as deep_conversations,
  sum(s.meta_orders) as meta_orders,
  count(distinct s.ad_id) as boosts
from stg_ad_audience s
left join meta_ad_products p on p.ad_id = s.ad_id
group by s.day, p.product_name, s.gender, s.age;

revoke all on stg_ad_audience, stg_ads, ad_audience_by_product from anon, authenticated;
grant select on stg_ad_audience, stg_ads, ad_audience_by_product to service_role;
