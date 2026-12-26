import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asAnon, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

const TEXT = 'Does the Ikate home have an inverter?';

describe('team messages (Boardroom)', () => {
  let db: PGlite;
  let adminId: string;
  let guestId: string;
  let partnerId: string;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await db.exec('truncate table public.team_messages, public.admin_notifications');
    await resetTestData(db);
    adminId = await createTestUser(db, { email: 'ops@hamlet.rest', fullName: 'HAMLET Ops', role: 'admin' });
    guestId = await createTestUser(db, { email: 'guest@example.com', fullName: 'Guest', role: 'guest' });
    partnerId = await createTestUser(db, { email: 'owner@example.com', fullName: 'Owner', role: 'partner' });
  });

  type Tx = Parameters<Parameters<typeof asAnon>[1]>[0];
  const send = async (tx: Tx, contact = 'ada@example.com', o: { text?: string; urgent?: boolean; key?: string } = {}) =>
    (
      await tx.query<{ r: { status: string; reference?: string } }>(
        'select public.submit_team_message($1, $2, $3, $4, $5) as r',
        ['Ada Obi', contact, o.text ?? TEXT, o.urgent ?? false, o.key ?? null],
      )
    ).rows[0].r;
  const only = async () => (await db.query<Record<string, unknown>>('select * from public.team_messages')).rows[0];

  it('takes a message from an anonymous visitor, who cannot read it back', async () => {
    const result = await asAnon(db, tx => send(tx));
    expect(result.reference).toMatch(/^HML-MSG-[0-9A-F]{10}$/);
    expect(await only()).toMatchObject({ status: 'new', assigned_muse: 'guest_care', reply_kind: 'email', sender_user_id: null });
    await expect(asAnon(db, tx => tx.query('select * from public.team_messages'))).rejects.toThrow(/permission denied/);
  });

  it('shows messages to admins only, not to guests (even the sender) or partners', async () => {
    await asUser(db, guestId, tx => send(tx));
    expect((await only()).sender_user_id).toBe(guestId);
    const count = (id: string) =>
      asUser(db, id, async tx => (await tx.query('select id from public.team_messages')).rows.length);
    expect(await count(guestId)).toBe(0);
    expect(await count(partnerId)).toBe(0);
    expect(await count(adminId)).toBe(1);
  });

  it('hides messages from a suspended admin and refuses their changes', async () => {
    await asAnon(db, tx => send(tx));
    const { id } = await only();
    await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [adminId]);
    expect(await asUser(db, adminId, async tx => (await tx.query('select id from public.team_messages')).rows.length)).toBe(0);
    await expect(asUser(db, adminId, tx => tx.query('select public.admin_erase_team_message($1)', [id]))).rejects.toThrow(/Only active admin/);
  });

  it('refuses direct writes and admin functions to everyone else', async () => {
    await asAnon(db, tx => send(tx));
    const { id } = await only();
    for (const user of [guestId, partnerId]) {
      await expect(asUser(db, user, tx => tx.query(`select public.admin_update_team_message($1, 'closed', null, null, null)`, [id]))).rejects.toThrow(/Only active admin/);
      await expect(asUser(db, user, tx => tx.query('select public.admin_erase_team_message($1)', [id]))).rejects.toThrow(/Only active admin/);
    }
    await expect(asAnon(db, tx => tx.query('select public.admin_erase_team_message($1)', [id]))).rejects.toThrow(/permission denied/);
    await expect(asUser(db, adminId, tx => tx.query(`update public.team_messages set status = 'closed'`))).rejects.toThrow(/permission denied/);
  });

  it('accepts a Nigerian phone number and stores it without spaces', async () => {
    await asAnon(db, tx => send(tx, '+234 (803) 555-0123'));
    expect(await only()).toMatchObject({ reply_kind: 'phone', reply_contact: '+2348035550123' });
  });

  it.each(['someone@localhost', 'a@b@example.com', '12345', 'call me'])('rejects the contact %s', async contact => {
    await expect(asAnon(db, tx => send(tx, contact))).rejects.toThrow(/valid email address or phone/);
  });

  it('rejects a message that is too short or too long', async () => {
    await expect(asAnon(db, tx => send(tx, undefined, { text: 'hi' }))).rejects.toThrow(/between 10 and/);
    await expect(asAnon(db, tx => send(tx, undefined, { text: 'x'.repeat(1501) }))).rejects.toThrow(/between 10 and/);
  });

  it('does not store a retried message twice', async () => {
    const key = '11111111-1111-4111-8111-111111111111';
    await asAnon(db, tx => send(tx, undefined, { key }));
    expect(await asAnon(db, tx => send(tx, undefined, { key }))).toEqual({ status: 'received' });
    expect((await db.query('select 1 from public.team_messages')).rows).toHaveLength(1);
  });

  it('stops the sixth message in an hour from one contact, and the 61st anonymous one in ten minutes', async () => {
    for (let i = 0; i < 5; i += 1) await asAnon(db, tx => send(tx));
    await expect(asAnon(db, tx => send(tx))).rejects.toThrow(/several messages already/);
    await db.exec(`insert into public.team_messages (reference, sender_name, reply_kind, reply_contact, message)
      select 'S' || g, 'Seed', 'email', 's' || g || '@example.com', 'Seeded message' from generate_series(1, 55) g`);
    await expect(asAnon(db, tx => send(tx, 'new@example.com'))).rejects.toThrow(/a lot of messages/);
    await expect(asUser(db, guestId, tx => send(tx, 'signed@example.com'))).resolves.toMatchObject({ status: 'received' });
  });

  it('notifies the team without any personal detail, and not once per message', async () => {
    await asAnon(db, tx => send(tx));
    await asAnon(db, tx => send(tx, 'second@example.com'));
    await asAnon(db, tx => send(tx, 'third@example.com', { urgent: true }));
    const { rows } = await db.query<{ event_type: string }>(
      `select * from public.admin_notifications where event_type like 'team_message%' order by event_type`,
    );
    expect(rows.map(r => r.event_type)).toEqual(['team_message_received', 'team_message_urgent']);
    expect(JSON.stringify(rows)).not.toMatch(/Ada|example\.com|inverter/);
  });

  it('records status changes in the audit log and keeps the draft', async () => {
    await asAnon(db, tx => send(tx));
    const { id } = await only();
    await asUser(db, adminId, tx => tx.query(`select public.admin_update_team_message($1, 'answered', 'checker', 'Yes, it does.', 'Sent')`, [id]));
    expect(await only()).toMatchObject({ status: 'answered', assigned_muse: 'checker', draft_reply: 'Yes, it does.' });
    expect((await only()).answered_at).not.toBeNull();
    const { rows } = await db.query(`select detail from public.admin_audit_log where action = 'team_message_status_changed'`);
    expect(rows).toEqual([{ detail: 'new to answered' }]);
  });

  it('erases who sent it and what it said', async () => {
    await asUser(db, guestId, tx => send(tx));
    const { id } = await only();
    await asUser(db, adminId, tx => tx.query('select public.admin_erase_team_message($1)', [id]));
    const row = await only();
    expect(JSON.stringify(row)).not.toMatch(/Ada|example\.com|inverter/);
    expect(row).toMatchObject({ sender_user_id: null, reply_kind: 'erased', status: 'closed' });
  });

  it('rolls back cleanly, but only when no customer messages would be lost', async () => {
    const read = (p: string) => readFile(new URL(p, import.meta.url), 'utf8');
    const rollback = await read('../rollbacks/20261226140000_team_messages_boardroom.rollback.sql');
    await asAnon(db, tx => send(tx));
    await expect(db.exec(rollback)).rejects.toThrow(/Rollback refused/);
    await db.exec('rollback');
    await db.exec('truncate table public.team_messages');
    await db.exec(rollback);
    expect((await db.query<{ t: string | null }>(`select to_regclass('public.team_messages')::text as t`)).rows[0].t).toBeNull();
    await db.exec(await read('../migrations/20261226140000_team_messages_boardroom.sql'));
  });
});
