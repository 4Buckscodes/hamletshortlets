-- Production scheduling for the dedicated RayProp booking notification outbox.
-- Run only after the outbox migration and rayprop-booking-notifications function are deployed,
-- and after the hamlet_email_dispatch_secret is present in Supabase Vault.
do $schedule$
declare
  existing_job record;
begin
  for existing_job in select jobid from cron.job where jobname = 'hamlet-rayprop-booking-email-dispatch'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;
  perform cron.schedule(
    'hamlet-rayprop-booking-email-dispatch',
    '* * * * *',
    $job$
      select net.http_post(
        url := 'https://jopnnevqnwrpldrojmdu.supabase.co/functions/v1/rayprop-booking-notifications',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', 'sb_publishable_x3rhVUomAGCOccPuoDXrDw_sSpdya7W',
          'x-hamlet-internal-secret',
            (select decrypted_secret from vault.decrypted_secrets where name = 'hamlet_email_dispatch_secret')
        ),
        body := '{"batchLimit":20}'::jsonb,
        timeout_milliseconds := 45000
      );
    $job$
  );
end;
$schedule$;
