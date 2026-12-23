-- Keeps the scheduler's own log (cron.job_run_details) from growing without limit.
--
-- WHY: pg_cron writes one row per job run and never removes any. With several jobs running every
-- minute this table becomes the largest in the database, and a database that reaches its plan's
-- size limit is switched to read-only: no bookings, no sign-ups, no payments recorded.
--
-- WHAT: schedules one daily job that deletes log rows older than 7 days. It touches only the
-- scheduler's log. No booking, payment, user or listing table is read or changed.
--
-- STATUS: owner approved; scheduled in production on 2026-12-23. Safe to run again.
-- A new or restored project needs it run once.
-- The first run removes the backlog. Freed space is reused by new rows, so growth stops, but the
-- reported database size does not shrink by itself. To shrink it, run this separately, on its own
-- (it briefly locks only the scheduler's log):
--   vacuum full cron.job_run_details;
--
-- CHECK the day after:
--   select status, return_message, end_time from cron.job_run_details
--   where command like '%hamlet-cron-log-retention%' order by end_time desc limit 3;
--   select min(end_time) as oldest_log_row from cron.job_run_details;
--
-- ROLLBACK (stops the clean-up; deleted log rows are not recoverable and are not needed):
--   select cron.unschedule('hamlet-cron-log-retention');

do $schedule$
begin
  if exists (select 1 from cron.job where jobname = 'hamlet-cron-log-retention') then
    perform cron.unschedule('hamlet-cron-log-retention');
  end if;

  perform cron.schedule(
    'hamlet-cron-log-retention',
    '23 2 * * *',
    $job$
      /* hamlet-cron-log-retention */
      delete from cron.job_run_details where end_time < now() - interval '7 days';
    $job$
  );
end;
$schedule$;
