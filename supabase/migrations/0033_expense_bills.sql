-- supabase/migrations/0033_expense_bills.sql
--
-- Photos and PDFs of an expense's bill. The files are in the private storage
-- bucket "bills", which the app makes on the first upload (lib/expenses/bills.ts).
-- Additive only.
create table expense_bills (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references expenses (id) on delete cascade,
  path text not null unique,
  name text not null check (length(name) between 1 and 200),
  size_bytes integer not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);
create index expense_bills_expense_id_idx on expense_bills (expense_id);

alter table expense_bills enable row level security;
revoke all on expense_bills from anon, authenticated;
grant select, insert, update, delete on expense_bills to service_role;
