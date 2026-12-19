import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asServiceRole, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

const adminId = 'aaaaaaaa-0000-4000-8000-000000000001';
const guestId = 'ffffffff-0000-4000-8000-000000000006';
const partnerId = 'bbbbbbbb-0000-4000-8000-000000000002';
const otherPartnerId = 'bbbbbbbb-0000-4000-8000-000000000003';

describe('RayProp partner workspace', () => {
  let db: PGlite;
  let requestId: string;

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
    await createTestUser(db, { id: partnerId, email: 'p@hamlet.test', fullName: 'RayProp Partner', role: 'partner' });
    await createTestUser(db, { id: otherPartnerId, email: 'p2@hamlet.test', fullName: 'Other Partner', role: 'partner' });
    for (const id of [partnerId, otherPartnerId]) {
      await db.query(
        `insert into public.partner_network_memberships (user_id, primary_role, company, phone, status) values ($1, 'property_owner', 'Test Co', '08012345678', 'active')
         on conflict (user_id) do update set status = 'active'`,
        [id],
      );
    }
    const start = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const end = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const { rows } = await asServiceRole(db, tx =>
      tx.query<{ request_id: string }>(
        `select * from public.create_external_booking_request(
           $1::uuid, 'HML-0000000001', 'listing-1', 'Lekki Terrace Apartment', 'Lekki Phase 1, Lagos',
           $2::date, $3::date, 2, null, 'available', 'visitor-session-key-1', 'abcd1234')`,
        [guestId, start, end],
      ),
    );
    requestId = rows[0].request_id;
  });

  const assign = (partner: string, active = true) =>
    asUser(db, adminId, tx =>
      tx.query(`select public.admin_assign_provider_partner('rayprop', $1::uuid, $2)`, [partner, active]),
    );
  const list = (userId: string) =>
    asUser(db, userId, tx => tx.query<{ id: string }>(`select * from public.partner_list_rayprop_booking_requests()`));
  const respond = (userId: string, availability: string, note: string | null = null) =>
    asUser(db, userId, tx =>
      tx.query(`select public.partner_respond_rayprop_booking_request($1::uuid, $2, $3)`, [requestId, availability, note]),
    );

  it('only admins can assign the RayProp partner account', async () => {
    await expect(
      asUser(db, partnerId, tx =>
        tx.query(`select public.admin_assign_provider_partner('rayprop', $1::uuid, true)`, [partnerId]),
      ),
    ).rejects.toThrow(/Administrator access required/);
    await expect(assign(guestId)).rejects.toThrow(/active HAMLET Partner Network member/);
    // A partner role without an active network membership is not enough.
    await db.query(`update public.partner_network_memberships set status = 'suspended' where user_id = $1`, [partnerId]);
    await expect(assign(partnerId)).rejects.toThrow(/active HAMLET Partner Network member/);
  });

  it('shows requests only to the assigned partner, including ones made after assignment', async () => {
    expect((await list(partnerId)).rows).toHaveLength(0);
    await assign(partnerId);
    expect((await list(partnerId)).rows.map(r => r.id)).toEqual([requestId]);
    expect((await list(otherPartnerId)).rows).toHaveLength(0);
    await expect(list(guestId)).rejects.toThrow(/Partner Network access required/);
  });

  it('lets the assigned partner report availability, with an audit entry', async () => {
    await assign(partnerId);
    await expect(respond(otherPartnerId, 'available')).rejects.toThrow(/not assigned/);
    await expect(respond(partnerId, 'confirmed')).rejects.toThrow(/available or unavailable/);
    await respond(partnerId, 'available', 'Free for those dates');
    const { rows } = await db.query<{ availability_status: string; operator_note: string }>(
      `select availability_status, operator_note from public.external_booking_request_sources where request_id = $1`,
      [requestId],
    );
    expect(rows[0]).toEqual({ availability_status: 'available', operator_note: 'Free for those dates' });
    const log = await db.query(`select 1 from public.admin_audit_log where action = 'rayprop_availability_available'`);
    expect(log.rows).toHaveLength(1);
  });

  it('removes access when the assignment is deactivated or the request is closed', async () => {
    await assign(partnerId);
    await assign(partnerId, false);
    await expect(respond(partnerId, 'available')).rejects.toThrow(/not assigned/);
    await assign(partnerId);
    await db.query(`update public.external_booking_requests set status = 'cancelled' where id = $1`, [requestId]);
    await expect(respond(partnerId, 'available')).rejects.toThrow(/no longer awaiting/);
  });

  it('lets admins list partner accounts for the assignment picker', async () => {
    await assign(partnerId);
    const { rows } = await asUser(db, adminId, tx =>
      tx.query<{ user_id: string; is_assigned: boolean }>(`select * from public.admin_list_rayprop_partner_accounts()`),
    );
    expect(rows.find(r => r.user_id === partnerId)?.is_assigned).toBe(true);
    expect(rows.find(r => r.user_id === otherPartnerId)?.is_assigned).toBe(false);
  });
});
