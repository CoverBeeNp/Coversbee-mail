-- supabase/migrations/0025_expense_repayments.sql
--
-- Expenses someone paid themselves and the business pays back, such as ads
-- charged to a partner's card. The expense counts in profit on its own date;
-- the money leaves the bank on paid_on. A row with no paid_on is still owed,
-- and an expense with no row isn't being paid back. Additive only.
create table expense_repayments (
  expense_id uuid primary key references expenses (id) on delete cascade,
  paid_on date,
  updated_at timestamptz not null default now()
);

alter table expense_repayments enable row level security;
revoke all on expense_repayments from anon, authenticated;
grant select, insert, update, delete on expense_repayments to service_role;
