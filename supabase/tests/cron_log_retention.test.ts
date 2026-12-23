import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SQL_PATH = path.resolve(process.cwd(), 'supabase/operations/schedule-cron-log-retention.sql');

// pg_cron is not available in PGlite, so this is a stand-in for the few parts the script uses.
const FAKE_CRON = `
  create schema cron;
  create table cron.job (jobid bigint generated always as identity, jobname text unique, schedule text, command text);
  create table cron.job_run_details (runid bigint generated always as identity, end_time timestamptz);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as
    $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid $$;
  create function cron.unschedule(n text) returns boolean language sql as
    $$ delete from cron.job where jobname = n returning true $$;
  insert into cron.job (jobname, schedule, command) values ('some-other-job', '* * * * *', 'select 1');
  insert into cron.job_run_details (end_time) values
    (now() - interval '40 days'), (now() - interval '8 days'), (now() - interval '6 days'), (now()), (null);
`;

describe('cron log retention', () => {
  let db: PGlite;
  let script: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(FAKE_CRON);
    script = await readFile(SQL_PATH, 'utf8');
  });
  afterAll(() => db.close());

  it('schedules one daily job, even when run twice, and leaves other jobs alone', async () => {
    await db.exec(script);
    await db.exec(script);
    const { rows } = await db.query<{ jobname: string; schedule: string }>(
      'select jobname, schedule from cron.job order by jobname',
    );
    expect(rows).toEqual([
      { jobname: 'hamlet-cron-log-retention', schedule: '23 2 * * *' },
      { jobname: 'some-other-job', schedule: '* * * * *' },
    ]);
  });

  it('deletes only finished log rows older than 7 days', async () => {
    const { rows } = await db.query<{ command: string }>(
      "select command from cron.job where jobname = 'hamlet-cron-log-retention'",
    );
    await db.exec(rows[0].command);
    const left = await db.query<{ total: number; old: number }>(
      "select count(*)::int as total, (count(*) filter (where end_time < now() - interval '7 days'))::int as old from cron.job_run_details",
    );
    expect(left.rows[0]).toEqual({ total: 3, old: 0 });
  });
});
