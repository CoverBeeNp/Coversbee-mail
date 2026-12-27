-- supabase/migrations/0026_month_reports.sql
--
-- Closing a month: the costs, Daraz sales, month-end balance and next target
-- staff give on one page, saved together with the report they produce.
-- Additive only.

-- The report as it was when the month was closed. Goes with its statement.
create table month_reports (
  month text primary key references monthly_statements (month) on delete cascade,
  figures jsonb not null,
  closed_at timestamptz not null default now()
);

alter table month_reports enable row level security;
revoke all on month_reports from anon, authenticated;
grant select, insert, update, delete on month_reports to service_role;

-- Saves everything or nothing, so a failure can't leave costs recorded for a
-- month that isn't closed, to be entered a second time. The app works out the
-- figures (lib/closing); this only stores them.
create function close_month(p jsonb) returns void
language plpgsql
set search_path = public
as $$
declare
  v_month text := p ->> 'month';
  v_statement jsonb := p -> 'statement';
  v_cost jsonb;
  v_expense uuid;
begin
  if exists (select 1 from month_reports where month = v_month) then
    raise exception 'month already closed' using errcode = 'unique_violation';
  end if;

  for v_cost in select * from jsonb_array_elements(p -> 'costs') loop
    insert into expenses (category_id, amount, amount_usd, expense_date, paid_to, paid_by, note)
    values (
      (v_cost ->> 'category_id')::uuid, (v_cost ->> 'amount')::numeric, (v_cost ->> 'amount_usd')::numeric,
      (v_cost ->> 'expense_date')::date, v_cost ->> 'paid_to', v_cost ->> 'paid_by', v_cost ->> 'note'
    )
    returning id into v_expense;
    if (v_cost ->> 'owed')::boolean then
      insert into expense_repayments (expense_id) values (v_expense);
    end if;
  end loop;

  if jsonb_typeof(p -> 'order') = 'object' then
    insert into orders (blanxer_order_number, status, blanxer_status, subtotal, delivery_charge, total, parsed_items, created_at, source)
    values (
      p -> 'order' ->> 'number', null, 'Delivered', (p -> 'order' ->> 'total')::numeric, 0, (p -> 'order' ->> 'total')::numeric,
      p -> 'order' -> 'items', (p -> 'order' ->> 'created_at')::timestamptz, 'manual'
    );
  end if;

  -- Closing replaces a balance saved earlier for the month.
  delete from monthly_statements where month = v_month;
  insert into monthly_statements (
    month, revenue, expenses, profit, margin_percent, prev_month_revenue, prev_month_profit, opening_balance, closing_balance,
    balance_as_of, return_amount, category_breakdown, top_products, top_colors, top_device_models
  )
  select
    v_month, s.revenue, s.expenses, s.profit, s.margin_percent, s.prev_month_revenue, s.prev_month_profit, s.opening_balance, s.closing_balance,
    s.balance_as_of, s.return_amount, s.category_breakdown, s.top_products, s.top_colors, s.top_device_models
  from jsonb_populate_record(null::monthly_statements, v_statement) s;
  update monthly_statements set opening_balance = (v_statement ->> 'closing_balance')::numeric where month = p ->> 'next_month';

  insert into month_reports (month, figures) values (v_month, p -> 'figures');

  if (p ->> 'next_target') is not null then
    insert into sales_targets (month, amount) values (p ->> 'next_month', (p ->> 'next_target')::numeric)
    on conflict (month) do update set amount = excluded.amount, updated_at = now();
  end if;
end;
$$;

revoke execute on function close_month(jsonb) from public, anon, authenticated;
grant execute on function close_month(jsonb) to service_role;
