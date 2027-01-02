-- supabase/migrations/0032_update_month_figures.sql
--
-- "Update figures" on a saved month: takes the latest sales and expenses into
-- its statement and report, and keeps the earlier version. Additive only.

create table month_versions (
  id uuid primary key default gen_random_uuid(),
  month text not null references monthly_statements (month) on delete cascade,
  statement jsonb not null,
  -- Null for a month that had a statement but was never closed.
  figures jsonb,
  -- When this version was worked out, and when a newer one took its place.
  saved_at timestamptz not null,
  replaced_at timestamptz not null default now()
);
create index month_versions_month_idx on month_versions (month);

alter table month_versions enable row level security;
revoke all on month_versions from anon, authenticated;
grant select, insert, update, delete on month_versions to service_role;

-- Everything or nothing. The balance, the returns typed in and the notes stay.
create function update_month_figures(p jsonb) returns void
language plpgsql
set search_path = public
as $$
declare
  v_month text := p ->> 'month';
  v_old monthly_statements;
begin
  select * into v_old from monthly_statements where month = v_month for update;
  if not found then
    raise exception 'month not saved' using errcode = 'no_data_found';
  end if;

  insert into month_versions (month, statement, figures, saved_at)
  values (v_month, to_jsonb(v_old), (select figures from month_reports where month = v_month), v_old.generated_at);

  update monthly_statements m set
    revenue = s.revenue, expenses = s.expenses, profit = s.profit, margin_percent = s.margin_percent,
    prev_month_revenue = s.prev_month_revenue, prev_month_profit = s.prev_month_profit,
    category_breakdown = s.category_breakdown, top_products = s.top_products, top_colors = s.top_colors, top_device_models = s.top_device_models,
    generated_at = now()
  from jsonb_populate_record(null::monthly_statements, p -> 'statement') s
  where m.month = v_month;

  if jsonb_typeof(p -> 'figures') = 'object' then
    update month_reports set figures = p -> 'figures' where month = v_month;
  end if;
end;
$$;

revoke execute on function update_month_figures(jsonb) from public, anon, authenticated;
grant execute on function update_month_figures(jsonb) to service_role;
