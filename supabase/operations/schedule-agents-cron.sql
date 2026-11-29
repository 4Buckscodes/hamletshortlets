-- Production-only schedule for the HAMLET Agent Desk.
-- Requires: the Agent Desk migration, the deployed `agents-run` Edge Function, pg_cron + pg_net,
-- and the Vault-backed dispatch secret already used by the email dispatchers.
--
-- Cadence:
--   * Every 15 minutes: the time-sensitive agents (booking watchdog, issue triage).
--   * Hourly: listing verifier, settlement reconciler, partner coach.
--   * 07:00 Lagos (06:00 UTC): everything, ending with the daily brief.
-- Replace the project URL and publishable key below the same way as schedule-email-dispatch-cron.sql.

do $schedule$
declare
  existing_job record;
begin
  for existing_job in
    select jobid from cron.job
    where jobname in ('hamlet-agents-fast', 'hamlet-agents-hourly', 'hamlet-agents-daily')
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;

  perform cron.schedule('hamlet-agents-fast', '*/15 * * * *', $job$
    select net.http_post(
      url := 'https://jopnnevqnwrpldrojmdu.supabase.co/functions/v1/agents-run',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_x3rhVUomAGCOccPuoDXrDw_sSpdya7W',
        'x-hamlet-internal-secret',
          (select decrypted_secret from vault.decrypted_secrets where name = 'hamlet_email_dispatch_secret')
      ),
      body := '{"agents":["booking-watchdog","issue-triage"]}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);

  perform cron.schedule('hamlet-agents-hourly', '7 * * * *', $job$
    select net.http_post(
      url := 'https://jopnnevqnwrpldrojmdu.supabase.co/functions/v1/agents-run',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_x3rhVUomAGCOccPuoDXrDw_sSpdya7W',
        'x-hamlet-internal-secret',
          (select decrypted_secret from vault.decrypted_secrets where name = 'hamlet_email_dispatch_secret')
      ),
      body := '{"agents":["listing-verifier","settlement-reconciler","partner-coach"]}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);

  perform cron.schedule('hamlet-agents-daily', '0 6 * * *', $job$
    select net.http_post(
      url := 'https://jopnnevqnwrpldrojmdu.supabase.co/functions/v1/agents-run',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_x3rhVUomAGCOccPuoDXrDw_sSpdya7W',
        'x-hamlet-internal-secret',
          (select decrypted_secret from vault.decrypted_secrets where name = 'hamlet_email_dispatch_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
end;
$schedule$;
