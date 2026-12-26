-- supabase/migrations/0024_sales_targets.sql
--
-- The sales target staff set on the Today page. One row per Nepal month in
-- which it was set or changed: a month without a row uses the latest one
-- before it. 0 means no target. Additive only.
create table sales_targets (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  -- Revenue in rupees, without delivery charges, as in daily_metrics.
  amount numeric not null check (amount >= 0),
  updated_at timestamptz not null default now()
);

alter table sales_targets enable row level security;
revoke all on sales_targets from anon, authenticated;
grant select, insert, update on sales_targets to service_role;
