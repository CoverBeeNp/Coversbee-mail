-- supabase/migrations/0027_automatic_emails.sql
--
-- Order emails the app sends by itself, and the discount each one carries.
-- Additive only, and nothing is sent until staff turn an email on.

-- on_since is null while the email is off. Only orders placed or delivered
-- after it are emailed, so turning one on never writes to old customers.
create table automatic_emails (
  template text primary key check (template in ('received', 'delivered')),
  on_since timestamptz
);
insert into automatic_emails (template) values ('received'), ('delivered');

-- One row per order and email. The row is added before the email is sent, so
-- two runs at the same moment can't both send it. code is null when the email
-- carries no code.
create table order_offers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  customer_id uuid not null references customers (id) on delete cascade,
  template text not null check (template in ('received', 'delivered')),
  code text unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, template)
);

alter table automatic_emails enable row level security;
alter table order_offers enable row level security;
revoke all on automatic_emails, order_offers from anon, authenticated;
grant select, insert, update, delete on automatic_emails, order_offers to service_role;
