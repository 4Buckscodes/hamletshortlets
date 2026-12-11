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
    await db.close();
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

  it('marks a provider listing unavailable and declines the request atomically', async () => {
    await create(guestId, refFor(1));
    const request = await db.query(`select id from public.external_booking_requests where reference = $1`, [refFor(1)]);
    await asUser(db, adminId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'mark_unavailable', 'Provider confirmed sold out')`,
      [request.rows[0].id],
    ));
    const result = await db.query(`
      select r.status, s.availability_status, s.operator_note
      from public.external_booking_requests r
      join public.external_booking_request_sources s on s.request_id = r.id
      where r.id = $1
    `, [request.rows[0].id]);
    expect(result.rows[0]).toMatchObject({
      status: 'declined',
      availability_status: 'unavailable',
      operator_note: 'Provider confirmed sold out',
    });
  });

  it('declines a request without changing listing availability', async () => {
    await create(guestId, refFor(2));
    const request = await db.query(`select id from public.external_booking_requests where reference = $1`, [refFor(2)]);
    await asUser(db, adminId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'decline_request', 'Unable to fulfil this request')`,
      [request.rows[0].id],
    ));
    const result = await db.query(`
      select r.status, s.availability_status
      from public.external_booking_requests r
      join public.external_booking_request_sources s on s.request_id = r.id
      where r.id = $1
    `, [request.rows[0].id]);
    expect(result.rows[0]).toEqual({ status: 'declined', availability_status: 'available' });
  });

  it('marks a listing available without closing the booking request', async () => {
    await create(guestId, refFor(3));
    const request = await db.query(`select id from public.external_booking_requests where reference = $1`, [refFor(3)]);
    await asUser(db, adminId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'mark_available', 'Provider confirmed availability')`,
      [request.rows[0].id],
    ));
    const result = await db.query(`
      select r.status, s.availability_status
      from public.external_booking_requests r
      join public.external_booking_request_sources s on s.request_id = r.id
      where r.id = $1
    `, [request.rows[0].id]);
    expect(result.rows[0]).toEqual({ status: 'requested', availability_status: 'available' });
  });

  it('does not let a partner manage provider requests without an ownership mapping', async () => {
    const partnerId = 'bbbbbbbb-0000-4000-8000-000000000002';
    await createTestUser(db, { id: partnerId, email: 'p@hamlet.test', fullName: 'Partner', role: 'partner' });
    await create(guestId, refFor(4));
    const request = await db.query(`select id from public.external_booking_requests where reference = $1`, [refFor(4)]);
    await expect(asUser(db, partnerId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'mark_unavailable', 'Not available')`,
      [request.rows[0].id],
    ))).rejects.toThrow(/not assigned to manage this provider listing/i);
  });

  it('lets admins assign provider listings and limits partner request visibility to assigned listings', async () => {
    const partnerId = 'bbbbbbbb-0000-4000-8000-000000000002';
    const otherPartnerId = 'bbbbbbbb-0000-4000-8000-000000000003';
    await createTestUser(db, { id: partnerId, email: 'p@hamlet.test', fullName: 'Assigned Partner', role: 'partner' });
    await createTestUser(db, { id: otherPartnerId, email: 'p2@hamlet.test', fullName: 'Other Partner', role: 'partner' });
    await db.query(`insert into public.provider_listings(provider, listing_id, summary) values
      ('rayprop', 'assignment-listing-1', '{}'::jsonb), ('rayprop', 'assignment-listing-2', '{}'::jsonb)`);
    await create(guestId, refFor(5), 'assignment-listing-1');
    await create(otherGuestId, refFor(6), 'assignment-listing-2');
    await asUser(db, adminId, tx => tx.query(
      `select public.admin_assign_provider_listing('rayprop', 'assignment-listing-1', $1::uuid)`, [partnerId],
    ));
    const own = await asUser(db, partnerId, tx => tx.query(`select * from public.partner_list_external_booking_requests()`));
    expect(own.rows).toHaveLength(1);
    expect(own.rows[0]).toMatchObject({ reference: refFor(5), property_title: 'Lekki Terrace Apartment' });
    expect(own.rows[0]).not.toHaveProperty('provider_listing_id');
    const other = await asUser(db, otherPartnerId, tx => tx.query(`select * from public.partner_list_external_booking_requests()`));
    expect(other.rows).toHaveLength(0);
  });

  it('allows an assigned partner to manage a provider request but denies cross-partner actions', async () => {
    const partnerId = 'bbbbbbbb-0000-4000-8000-000000000002';
    const otherPartnerId = 'bbbbbbbb-0000-4000-8000-000000000003';
    await createTestUser(db, { id: partnerId, email: 'p@hamlet.test', fullName: 'Assigned Partner', role: 'partner' });
    await createTestUser(db, { id: otherPartnerId, email: 'p2@hamlet.test', fullName: 'Other Partner', role: 'partner' });
    await db.query(`insert into public.provider_listings(provider, listing_id, summary) values
      ('rayprop', 'action-listing-1', '{}'::jsonb)`);
    await create(guestId, refFor(7), 'action-listing-1');
    const request = await db.query(`select id from public.external_booking_requests where reference = $1`, [refFor(7)]);
    await asUser(db, adminId, tx => tx.query(
      `select public.admin_assign_provider_listing('rayprop', 'action-listing-1', $1::uuid)`, [partnerId],
    ));
    await expect(asUser(db, otherPartnerId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'mark_unavailable', 'Not available')`,
      [request.rows[0].id],
    ))).rejects.toThrow(/not assigned/i);
    await asUser(db, partnerId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'mark_unavailable', 'Provider confirmed sold out')`,
      [request.rows[0].id],
    ));
    const result = await db.query(`
      select r.status, s.availability_status from public.external_booking_requests r
      join public.external_booking_request_sources s on s.request_id = r.id where r.id = $1
    `, [request.rows[0].id]);
    expect(result.rows[0]).toEqual({ status: 'declined', availability_status: 'unavailable' });
  });


  it('allows active network members without the privileged partner role to see and manage assigned requests', async () => {
    const memberId = 'bbbbbbbb-0000-4000-8000-000000000004';
    await createTestUser(db, { id: memberId, email: 'member@hamlet.test', fullName: 'Network Member', role: 'guest' });
    await db.query(`
      insert into public.partner_network_memberships(user_id, primary_role, company, phone)
      values ($1, 'authorised_manager', 'Member Company', '+2348012345678')
    `, [memberId]);
    await db.query(`insert into public.provider_listings(provider, listing_id, summary) values ('rayprop', 'membership-listing-1', '{}'::jsonb)`);
    await create(guestId, refFor(8), 'membership-listing-1');
    const request = await db.query(`select id from public.external_booking_requests where reference = $1`, [refFor(8)]);
    await asUser(db, adminId, tx => tx.query(
      `select public.admin_assign_provider_listing('rayprop', 'membership-listing-1', $1::uuid)`, [memberId],
    ));
    const visible = await asUser(db, memberId, tx => tx.query(`select * from public.partner_list_external_booking_requests()`));
    expect(visible.rows).toHaveLength(1);
    await asUser(db, memberId, tx => tx.query(
      `select public.manage_external_booking_request($1::uuid, 'mark_available', 'Provider confirmed availability')`,
      [request.rows[0].id],
    ));
  });

  it('allows administrators to view all provider requests in the partner workspace RPC', async () => {
    await create(guestId, refFor(9), 'admin-listing-1');
    const visible = await asUser(db, adminId, tx => tx.query(`select * from public.partner_list_external_booking_requests()`));
    expect(visible.rows).toHaveLength(1);
    expect(visible.rows[0]).toHaveProperty('guest_phone');
  });

  it('does not allow assignment to inactive or unknown partners or unknown provider listings', async () => {
    const partnerId = 'bbbbbbbb-0000-4000-8000-000000000002';
    await createTestUser(db, { id: partnerId, email: 'p@hamlet.test', fullName: 'Partner', role: 'partner' });
    await db.query(`insert into public.provider_listings(provider, listing_id, summary) values ('rayprop', 'validation-listing-1', '{}'::jsonb)`);
    await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [partnerId]);
    await expect(asUser(db, adminId, tx => tx.query(
      `select public.admin_assign_provider_listing('rayprop', 'validation-listing-1', $1::uuid)`, [partnerId],
    ))).rejects.toThrow(/active HAMLET partner/i);
    await expect(asUser(db, adminId, tx => tx.query(
      `select public.admin_assign_provider_listing('rayprop', 'missing-listing', $1::uuid)`, [partnerId],
    ))).rejects.toThrow(/no longer in HAMLET inventory/i);
  });

  it('rejects past dates and malformed references', async () => {
    await expect(create(guestId, refFor(1), 'listing-1', -3)).rejects.toThrow(/invalid/);
    await expect(create(guestId, 'HML-short')).rejects.toThrow(/invalid/);
  });
});
