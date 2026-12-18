import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asAnon, asServiceRole, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

const adminId = 'aaaaaaaa-0000-4000-8000-000000000001';
const guestId = 'ffffffff-0000-4000-8000-000000000006';
const partnerId = 'bbbbbbbb-0000-4000-8000-000000000001';
const otherPartnerId = 'bbbbbbbb-0000-4000-8000-000000000002';

const ymd = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

describe('RayProp partner workspace', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    await createTestUser(db, { id: adminId, email: 'a@hamlet.test', fullName: 'Admin', role: 'admin' });
    await createTestUser(db, { id: guestId, email: 'g@hamlet.test', fullName: 'Guest', role: 'guest' });
    await createTestUser(db, { id: partnerId, email: 'p@hamlet.test', fullName: 'Partner One', role: 'partner' });
    await createTestUser(db, { id: otherPartnerId, email: 'p2@hamlet.test', fullName: 'Partner Two', role: 'partner' });
  });

  const assign = (who: string, active = true) =>
    asUser(db, adminId, tx => tx.query(`select public.admin_assign_provider_partner('rayprop', $1::uuid, $2)`, [who, active]));

  const createRequest = async (n = 1) => {
    const { rows } = await asServiceRole(db, tx =>
      tx.query(
        `select * from public.create_external_booking_request($1::uuid, $2, $3, 'Lekki Terrace', 'Lekki', $4::date, $5::date, 2, null, 'available', 'sess-key-1', 'abcd1234')`,
        [guestId, `HML-${String(n).padStart(10, '0')}`, `listing-${n}`, ymd(5), ymd(7)],
      ),
    );
    return rows[0].request_id as string;
  };

  const respond = (who: string, id: string, answer: string, note: string | null = null) =>
    asUser(db, who, tx => tx.query(`select public.partner_respond_rayprop_booking_request($1::uuid, $2, $3)`, [id, answer, note]));

  it('keeps the assignment table service-only and the functions closed to anonymous callers', async () => {
    await expect(asUser(db, adminId, tx => tx.query(`select * from public.provider_partner_assignments`))).rejects.toThrow(/permission denied/i);
    await expect(asAnon(db, tx => tx.query(`select * from public.partner_list_rayprop_booking_requests()`))).rejects.toThrow(/permission denied/i);
    await expect(asUser(db, partnerId, tx => tx.query(`select public.assign_new_rayprop_request_to_partner()`))).rejects.toThrow(/permission denied/i);
  });

  it('only lets admins assign, and only to active network members', async () => {
    await expect(asUser(db, partnerId, tx => tx.query(`select public.admin_assign_provider_partner('rayprop', $1::uuid, true)`, [partnerId]))).rejects.toThrow(/Administrator access required/);
    await expect(assign(guestId)).rejects.toThrow(/Partner Network member/);
    await expect(assign(partnerId)).resolves.toBeTruthy();
  });

  it('refuses a partner-role account that has no active membership (assign matches use)', async () => {
    await db.query(`update public.partner_network_memberships set status = 'suspended' where user_id = $1`, [partnerId]);
    await expect(assign(partnerId)).rejects.toThrow(/Partner Network member/);
  });

  it('routes new requests to the assigned partner and hides them from other partners', async () => {
    await assign(partnerId);
    const id = await createRequest();
    const mine = await asUser(db, partnerId, tx => tx.query(`select * from public.partner_list_rayprop_booking_requests()`));
    expect(mine.rows.map(r => r.id)).toEqual([id]);
    expect(Object.keys(mine.rows[0])).not.toContain('guest_id');
    await expect(asUser(db, otherPartnerId, tx => tx.query(`select * from public.partner_list_rayprop_booking_requests()`))).resolves.toMatchObject({ rows: [] });
    await expect(respond(otherPartnerId, id, 'available')).rejects.toThrow(/not found or not assigned/);
  });

  it('records the answer, audits it, and lets the partner change it until an admin acts', async () => {
    await assign(partnerId);
    const id = await createRequest();
    await respond(partnerId, id, 'available', 'Free those dates');
    await respond(partnerId, id, 'unavailable', 'Sorry, double-booked');
    const src = await db.query(`select availability_status, operator_note, jsonb_array_length(timeline) as n from public.external_booking_request_sources where request_id = $1`, [id]);
    expect(src.rows[0]).toMatchObject({ availability_status: 'unavailable', operator_note: 'Sorry, double-booked' });
    expect(src.rows[0].n).toBeGreaterThanOrEqual(2);
    const audit = await db.query(`select action from public.admin_audit_log where actor_id = $1 order by created_at`, [partnerId]);
    expect(audit.rows.map(r => r.action)).toEqual(['rayprop_availability_available', 'rayprop_availability_unavailable']);
    const status = await db.query(`select status from public.external_booking_requests where id = $1`, [id]);
    expect(status.rows[0].status).toBe('requested');
  });

  it('locks answers once an admin has acted, and rejects invalid answers', async () => {
    await assign(partnerId);
    const id = await createRequest();
    await expect(respond(partnerId, id, 'maybe')).rejects.toThrow(/available or unavailable/);
    await asUser(db, adminId, tx => tx.query(`select public.transition_external_booking_request($1::uuid, 'declined', 'No')`, [id]));
    await expect(respond(partnerId, id, 'available')).rejects.toThrow(/no longer awaiting/);
  });

  it('stops routing when the assignment is deactivated', async () => {
    await assign(partnerId);
    const id = await createRequest();
    await assign(partnerId, false);
    await expect(respond(partnerId, id, 'available')).rejects.toThrow(/not found or not assigned/);
  });

  it('rolls back cleanly', async () => {
    const { readFileSync } = await import('node:fs');
    const sql = readFileSync('supabase/rollbacks/20261218170000_rayprop_assign_requires_membership.rollback.sql', 'utf8');
    await db.exec(sql);
    await db.query(`update public.partner_network_memberships set status = 'suspended' where user_id = $1`, [partnerId]);
    await expect(assign(partnerId)).resolves.toBeTruthy();
  });
});
