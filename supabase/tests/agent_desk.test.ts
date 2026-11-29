import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asAnon, asServiceRole, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb.ts';

/**
 * Agent Desk: agents (service role) write suggestions; only administrators can read
 * them or decide them; every decision is audited.
 */
describe('Agent Desk queue', () => {
  let db: PGlite;
  let adminId: string;
  let partnerId: string;

  const upsert = (severity: string, key = 'booking:b1:partner_slow', agent = 'booking-watchdog') =>
    asServiceRole(db, async tx => {
      const { rows } = await tx.query<{ r: string }>(
        `select public.upsert_agent_suggestion($1,'partner_slow',$2,'booking','b1','HM-1 slow','summary','call them','{}'::jsonb,'/admin/bookings',$3) as r`,
        [agent, severity, key],
      );
      return rows[0].r;
    });

  const suggestionId = async () =>
    (await db.query<{ id: string }>(`select id from public.agent_suggestions order by created_at limit 1`)).rows[0].id;
  const statusOf = async () =>
    (await db.query<{ status: string; severity: string }>(`select status, severity from public.agent_suggestions limit 1`)).rows[0];

  beforeAll(async () => { db = await createMigratedTestDb(); });
  afterAll(async () => { await db.close(); });
  beforeEach(async () => {
    await resetTestData(db);
    await db.exec('truncate table public.agent_runs, public.agent_suggestions');
    adminId = await createTestUser(db, { email: 'ops@hamlet.test', fullName: 'HAMLET Ops', role: 'admin' });
    partnerId = await createTestUser(db, { email: 'p@hamlet.test', fullName: 'Partner', role: 'partner' });
  });

  it('creates once, then refreshes the same row instead of duplicating', async () => {
    expect(await upsert('medium')).toBe('created');
    expect(await upsert('high')).toBe('refreshed');
    const { rows } = await db.query<{ n: number; severity: string }>(`select count(*)::int as n, max(severity) as severity from public.agent_suggestions`);
    expect(rows[0]).toEqual({ n: 1, severity: 'high' });
  });

  it('only service role can write; browsers cannot call the upsert or resolve functions', async () => {
    await expect(asUser(db, adminId, tx => tx.query(`select public.upsert_agent_suggestion('x','k','low','booking','b','t','s','r','{}'::jsonb,null,'d')`))).rejects.toThrow();
    await expect(asAnon(db, tx => tx.query(`select public.resolve_stale_agent_suggestions('x', '{}')`))).rejects.toThrow();
    await expect(asUser(db, adminId, tx => tx.query(`insert into public.agent_suggestions (agent,kind,target_type,title,summary,dedupe_key) values ('a','k','booking','t','s','d')`))).rejects.toThrow();
  });

  it('shows suggestions to administrators only', async () => {
    await upsert('high');
    const asAdmin = await asUser(db, adminId, tx => tx.query(`select id from public.agent_suggestions`));
    expect(asAdmin.rows).toHaveLength(1);
    expect((await asUser(db, partnerId, tx => tx.query(`select id from public.agent_suggestions`))).rows).toHaveLength(0);
    await expect(asAnon(db, tx => tx.query(`select id from public.agent_suggestions`))).rejects.toThrow();
  });

  it('lets only an administrator decide, audits it, and requires a reason to dismiss', async () => {
    await upsert('high');
    const id = await suggestionId();
    await expect(asUser(db, partnerId, tx => tx.query(`select public.decide_agent_suggestion($1,'approved',null)`, [id]))).rejects.toThrow(/administrators/i);
    await expect(asUser(db, adminId, tx => tx.query(`select public.decide_agent_suggestion($1,'dismissed','no')`, [id]))).rejects.toThrow(/reason/i);
    await expect(asUser(db, adminId, tx => tx.query(`select public.decide_agent_suggestion($1,'deleted',null)`, [id]))).rejects.toThrow(/Unsupported/);

    await asUser(db, adminId, tx => tx.query(`select public.decide_agent_suggestion($1,'dismissed','Already handled by phone')`, [id]));
    const row = (await db.query<{ status: string; decided_by: string; decision_note: string }>(`select status, decided_by::text, decision_note from public.agent_suggestions`)).rows[0];
    expect(row).toEqual({ status: 'dismissed', decided_by: adminId, decision_note: 'Already handled by phone' });
    const audit = await db.query<{ action: string }>(`select action from public.admin_audit_log where action like 'agent_suggestion_%'`);
    expect(audit.rows).toEqual([{ action: 'agent_suggestion_dismissed' }]);
  });

  it('keeps a dismissed finding quiet unless it gets worse', async () => {
    await upsert('medium');
    const id = await suggestionId();
    await asUser(db, adminId, tx => tx.query(`select public.decide_agent_suggestion($1,'dismissed','Partner is travelling')`, [id]));
    await upsert('medium');
    expect((await statusOf()).status).toBe('dismissed');
    await upsert('critical');
    expect(await statusOf()).toEqual({ status: 'pending', severity: 'critical' });
  });

  it('closes findings an agent no longer sees, only for that agent', async () => {
    await upsert('high', 'booking:b1:partner_slow');
    await upsert('high', 'booking:b2:partner_slow');
    await upsert('high', 'property:p1', 'listing-verifier');
    const closed = await asServiceRole(db, async tx =>
      (await tx.query<{ n: number }>(`select public.resolve_stale_agent_suggestions('booking-watchdog', array['booking:b1:partner_slow']) as n`)).rows[0].n);
    expect(closed).toBe(1);
    const rows = (await db.query<{ dedupe_key: string; status: string }>(`select dedupe_key, status from public.agent_suggestions order by dedupe_key`)).rows;
    expect(rows).toEqual([
      { dedupe_key: 'booking:b1:partner_slow', status: 'pending' },
      { dedupe_key: 'booking:b2:partner_slow', status: 'resolved' },
      { dedupe_key: 'property:p1', status: 'pending' },
    ]);
  });

  it('lets administrators read run history but nobody else', async () => {
    await db.exec(`insert into public.agent_runs (agent, status) values ('booking-watchdog','succeeded')`);
    expect((await asUser(db, adminId, tx => tx.query(`select 1 from public.agent_runs`))).rows).toHaveLength(1);
    expect((await asUser(db, partnerId, tx => tx.query(`select 1 from public.agent_runs`))).rows).toHaveLength(0);
  });
});
