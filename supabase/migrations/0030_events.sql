-- supabase/migrations/0030_events.sql
--
-- The holidays and events on the Events & offers page. Staff add, edit, skip
-- and remove them there. Offers aren't stored: they are read from Blanxer.
-- Additive only.

create table events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  starts_on date not null,
  ends_on date not null,
  -- False until Hamro Patro has published the day.
  date_confirmed boolean not null default true,
  note text check (length(note) <= 300),
  skipped boolean not null default false,
  added_by_staff boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index events_ends_on_idx on events (ends_on);

-- The rest of 2083 and 2084, checked on 2027-01-01 against Hamro Patro
-- (hamropatro.com/en), the source the store goes by. It had festivals up to
-- Chaitra 2083 only, so each festival in 2084 that moves from year to year is
-- still to confirm. Those with a fixed Nepali or English day are not.
insert into events (name, starts_on, ends_on, date_confirmed, note) values
  ('Makar Sankranti', '2027-01-15', '2027-01-15', true, null),
  ('Sonam and Gyalpo Losar', '2027-02-07', '2027-02-07', true, null),
  ('Saraswati Puja', '2027-02-11', '2027-02-11', true, 'A day for students.'),
  ('Valentine''s Day', '2027-02-14', '2027-02-14', true, null),
  ('Maha Shivaratri', '2027-03-06', '2027-03-06', true, null),
  ('Women''s Day', '2027-03-08', '2027-03-08', true, null),
  ('SEE exams end', '2027-03-18', '2027-03-18', true, 'The last paper. Students are free from here on.'),
  ('Holi', '2027-03-21', '2027-03-22', true, 'The hills celebrate on the first day, the Terai on the second.'),
  ('Nepali New Year 2084', '2027-04-14', '2027-04-14', true, null),
  ('Mother''s Day', '2027-05-06', '2027-05-06', false, null),
  ('Buddha Jayanti', '2027-05-20', '2027-05-20', false, null),
  ('Saune Sankranti', '2027-07-17', '2027-07-17', true, 'The month of Shrawan begins.'),
  ('Friendship Day', '2027-08-01', '2027-08-01', true, 'The first Sunday of August.'),
  ('Janai Purnima and Raksha Bandhan', '2027-08-17', '2027-08-17', false, null),
  ('Krishna Janmashtami', '2027-08-25', '2027-08-25', false, null),
  ('Father''s Day', '2027-08-31', '2027-08-31', false, null),
  ('Teej', '2027-09-03', '2027-09-03', false, null),
  ('Dashain', '2027-09-30', '2027-10-10', false, 'From Ghatasthapana to Tika. Deliveries stop around Tika, so end the offer a few days before it.'),
  ('Tihar', '2027-10-27', '2027-10-31', false, 'From Kaag Tihar to Bhai Tika.'),
  ('Chhath', '2027-11-04', '2027-11-04', false, 'Mostly the Terai.'),
  ('11.11 sale', '2027-11-11', '2027-11-11', true, 'Online shops hold their biggest sale around this day.'),
  ('Black Friday', '2027-11-26', '2027-11-26', true, null),
  ('12.12 sale', '2027-12-12', '2027-12-12', true, 'The year-end online sale.'),
  ('Christmas', '2027-12-25', '2027-12-25', true, null),
  ('Tamu Losar', '2027-12-30', '2027-12-30', true, null),
  ('English New Year 2028', '2028-01-01', '2028-01-01', true, null),
  ('Makar Sankranti', '2028-01-14', '2028-01-14', true, null),
  ('Saraswati Puja', '2028-01-31', '2028-01-31', false, 'A day for students.'),
  ('Valentine''s Day', '2028-02-14', '2028-02-14', true, null),
  ('Maha Shivaratri', '2028-02-23', '2028-02-23', false, null),
  ('Women''s Day', '2028-03-08', '2028-03-08', true, null),
  ('Holi', '2028-03-10', '2028-03-11', false, 'The hills celebrate on the first day, the Terai on the second.'),
  ('Nepali New Year 2085', '2028-04-13', '2028-04-13', true, null);

alter table events enable row level security;
revoke all on events from anon, authenticated;
grant select, insert, update, delete on events to service_role;
