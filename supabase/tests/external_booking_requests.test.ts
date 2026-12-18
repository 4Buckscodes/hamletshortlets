import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asAnon, asServiceRole, asUser, createMigratedTestDb, createTestUser, resetTestData } from './helpers/testDb';

const guestId = 'ffffffff-0000-4000-8000-000000000006';
const otherGuestId = 'ffffffff-0000-4000-8000-000000000007';
const adminId = 'aaaaaaaa-0000-4000-8000-000000000001';

const FN = `public.create_external_booking_request(
  $1::uuid, $2, $3, $4, $5, $6::date, $7::date, $8::int, $9, $10, $11, $12)`;

function args(guest: string, ref: string, listing = 'listing-1', offsetDays = 5, nights = 2) {
  return [
    guest,
    ref,
    listing,
    'Lekki Terrace Apartment',
    'Lekki Phase 1, Lagos',
    new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10),
    new Date(Date.now() + (offsetDays + nights) * 86_400_000).toISOString().slice(0, 10),
    2,
    'Late arrival',
    'available',
    'visitor-session-key-1',
    'abcd1234',
  ];
}

const refFor = (n: number) => `HML-${String(n).padStart(10, '0')}`;

describe('external (API-backed) booking requests', () => {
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
    await createTestUser(db, { id: otherGuestId, email: 'g2@hamlet.test', fullName: 'Other', role: 'guest' });
  });

  const create = (guest: string, ref: string, listing?: string, offset?: number) =>
    asServiceRole(db, tx => tx.query(`select * from ${FN}`, args(guest, ref, listing, offset)));

  it('lets only the server create requests, never a guest, partner or visitor directly', async () => {
    await expect(asUser(db, guestId, tx => tx.query(`select * from ${FN}`, args(guestId, refFor(1))))).rejects.toThrow(/permission denied/i);
    await expect(asAnon(db, tx => tx.query(`select * from ${FN}`, args(guestId, refFor(1))))).rejects.toThrow(/permission denied/i);
    const { rows } = await create(guestId, refFor(1));
    expect(rows[0]).toMatchObject({ booking_reference: refFor(1), request_status: 'requested' });
  });

  it('refuses admins, unknown users and suspended guests', async () => {
    await expect(create(adminId, refFor(1))).rejects.toThrow(/active HAMLET guest account/);
    await expect(create('11111111-1111-4111-8111-111111111111', refFor(1))).rejects.toThrow(/active HAMLET guest account/);
    await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [guestId]);
    await expect(create(guestId, refFor(2))).rejects.toThrow(/active HAMLET guest account/);
  });

  it('returns the same request when an identical one is sent again', async () => {
    const first = await create(guestId, refFor(1));
    const second = await create(guestId, refFor(2));
    expect(second.rows[0].request_id).toBe(first.rows[0].request_id);
    const count = await db.query(`select count(*)::int as n from public.external_booking_requests`);
    expect(count.rows[0]).toEqual({ n: 1 });
  });

  it('caps open requests per guest at 10 without affecting other guests', async () => {
    for (let i = 0; i < 10; i += 1) await create(guestId, refFor(i + 1), `listing-${i}`);
    await expect(create(guestId, refFor(99), 'listing-extra')).rejects.toThrow(/several open requests/);
    await expect(create(otherGuestId, refFor(100), 'listing-extra')).resolves.toBeTruthy();
  });

  it('caps requests per day at 20 even when earlier ones were closed', async () => {
    const closeAll = () =>
      db.query(`update public.external_booking_requests set status = 'cancelled' where guest_id = $1`, [guestId]);
    for (let i = 0; i < 10; i += 1) await create(guestId, refFor(i + 1), `listing-${i}`);
    await closeAll();
    for (let i = 10; i < 20; i += 1) await create(guestId, refFor(i + 1), `listing-${i}`);
    await closeAll();
    await expect(create(guestId, refFor(99), 'listing-extra')).rejects.toThrow(/Daily request limit/);
  });

  it('keeps provider identity away from the guest, who can read only their own safe row', async () => {
    await create(guestId, refFor(1));
    await create(otherGuestId, refFor(2), 'listing-2');
    const own = await asUser(db, guestId, tx => tx.query(`select * from public.external_booking_requests`));
    expect(own.rows).toHaveLength(1);
    expect(Object.keys(own.rows[0])).not.toEqual(expect.arrayContaining(['provider_listing_id']));
    await expect(asUser(db, guestId, tx => tx.query(`select * from public.external_booking_request_sources`))).rejects.toThrow(/permission denied/i);
    const asAdmin = await asUser(db, adminId, tx => tx.query(`select * from public.admin_list_external_booking_requests()`));
    expect(asAdmin.rows).toHaveLength(2);
    expect(asAdmin.rows[0]).toHaveProperty('provider_listing_id');
    await expect(asUser(db, guestId, tx => tx.query(`select * from public.admin_list_external_booking_requests()`))).rejects.toThrow(/Administrator access required/);
  });

  it('lets an admin decline an open request and records the reason in its audit timeline', async () => {
    const created = await create(guestId, refFor(201));
    const requestId = created.rows[0].request_id as string;
    const reason = 'Apartment does not accept one-night bookings.';

    await asUser(db, adminId, tx =>
      tx.query(
        `select public.transition_external_booking_request($1::uuid, $2, $3)`,
        [requestId, 'declined', reason],
      ),
    );

    const request = await db.query(
      `select status from public.external_booking_requests where id = $1`,
      [requestId],
    );
    expect(request.rows[0].status).toBe('declined');

    const source = await db.query(
      `select operator_note, timeline from public.external_booking_request_sources where request_id = $1`,
      [requestId],
    );
    expect(source.rows[0].operator_note).toBe(reason);
    expect(source.rows[0].timeline).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: 'Booking request declined by HAMLET',
          detail: reason,
        }),
      ]),
    );

    const audit = await db.query(
      `select action, target from public.admin_audit_log where target = $1`,
      [refFor(201)],
    );
    expect(audit.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'external_booking_declined', target: refFor(201) }),
      ]),
    );
  });

  it('does not allow a declined request to be reopened through an invalid transition', async () => {
    const created = await create(guestId, refFor(202));
    const requestId = created.rows[0].request_id as string;

    await asUser(db, adminId, tx =>
      tx.query(
        `select public.transition_external_booking_request($1::uuid, $2, $3)`,
        [requestId, 'declined', 'Minimum stay not met.'],
      ),
    );

    await expect(
      asUser(db, adminId, tx =>
        tx.query(
          `select public.transition_external_booking_request($1::uuid, $2, $3)`,
          [requestId, 'requested', 'Attempt to reopen a declined request.'],
        ),
      ),
    ).rejects.toThrow(/Invalid booking request transition/i);

    const request = await db.query(
      `select status from public.external_booking_requests where id = $1`,
      [requestId],
    );
    expect(request.rows[0].status).toBe('declined');
  });

  it('rejects past dates and malformed references', async () => {
    await expect(create(guestId, refFor(1), 'listing-1', -3)).rejects.toThrow(/invalid/);
    await expect(create(guestId, 'HML-short')).rejects.toThrow(/invalid/);
  });
});
