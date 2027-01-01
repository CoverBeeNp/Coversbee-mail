-- supabase/migrations/0031_eight_week_email.sql
--
-- A third automatic email: new cases and a code, 8 weeks after a customer's
-- last order (lib/email/eightWeeks.ts). Additive only, and off until staff
-- turn it on.

alter table automatic_emails drop constraint automatic_emails_template_check;
alter table automatic_emails add constraint automatic_emails_template_check check (template in ('received', 'delivered', 'eight_weeks'));
alter table order_offers drop constraint order_offers_template_check;
alter table order_offers add constraint order_offers_template_check check (template in ('received', 'delivered', 'eight_weeks'));

insert into automatic_emails (template) values ('eight_weeks') on conflict (template) do nothing;
