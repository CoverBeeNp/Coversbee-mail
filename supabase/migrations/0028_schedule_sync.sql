-- supabase/migrations/0028_schedule_sync.sql
--
-- GitHub runs the 30-minute schedule in .github/workflows/sync.yml only every
-- 4 to 7 hours, too late for an email that says "before midnight". The database
-- calls the same routes every 15 minutes instead: Blanxer first, then the
-- automatic emails.
--
-- Does nothing until the secret exists. Run once in the SQL editor, with the
-- same value as CRON_SECRET in Vercel (never commit it):
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
select cron.schedule(
  'sync-blanxer',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://coversbee-mail.vercel.app/api/cron/blanxer',
    headers := jsonb_build_object('Authorization', 'Bearer ' || decrypted_secret),
    timeout_milliseconds := 60000
  )
  from vault.decrypted_secrets where name = 'cron_secret';
  $$
);

select cron.schedule(
  'send-automatic-emails',
  '2-59/15 * * * *',
  $$
  select net.http_post(
    url := 'https://coversbee-mail.vercel.app/api/cron/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || decrypted_secret),
    timeout_milliseconds := 60000
  )
  from vault.decrypted_secrets where name = 'cron_secret';
  $$
);
