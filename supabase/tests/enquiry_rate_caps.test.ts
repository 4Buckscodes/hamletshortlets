import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  asAnon,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb';

const VERIFIED_ALL = {
  ownership: 'verified',
  identity: 'verified',
  authority: 'verified',
  inspection: 'verified',
};

// Regression cover for the production-captured limits in
// 20261218080516_harden_public_enquiry_and_share_visit_limits.sql:
//   anonymous callers: 20 / 10 min per property, 300 / 10 min site-wide;
//   per email: 5 / hour; stricter email shape; signed-in callers are exempt from the anonymous caps.
describe('submit_property_enquiry rate caps and validation', () => {
  let db: PGlite;
  let adminId: string;
  let ownerId: string;
  let guestId: string;
  let propA: string;
  let propB: string;

  async function createApprovedProperty(title: string): Promise<string> {
    const id = await asUser(db, ownerId, async tx => {
      const { rows } = await tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title,
            property_type: 'Serviced apartment',
            area: 'Ikoyi',
            public_address: '8 Bourdillon Road, Ikoyi',
            nightly_rate: 150_000,
            cleaning_fee: 25_000,
            mandatory_charges: [{ label: 'Cleaning & turnover (mandatory)', amount: 25_000 }],
            refundable_deposit: 100_000,
            bedrooms: 2,
            bathrooms: 2,
            capacity: 4,
            bed_setup: '2 Queen beds',
            amenities: ['24/7 Power'],
            image_urls: ['/images/prop/living-1.jpg'],
            house_rules: ['No smoking'],
          }),
          JSON.stringify({
            authority_basis: 'Registered title deed',
            submitted_role: 'Owner',
            docs: [{ label: 'Title deed', status: 'self_reported' }],
          }),
        ],
      );
      return rows[0].id;
    });
    await asUser(db, adminId, async tx => {
      await tx.query(
        `select public.review_partner_property($1, 'approved', $2, $3::jsonb)`,
        [id, 'Verified across all four HAMLET pillars.', JSON.stringify(VERIFIED_ALL)],
      );
    });
    return id;
  }

  // Seeds n anonymous enquiries (distinct emails, so the per-email cap is not what trips).
  async function seedAnonymous(propertyId: string, n: number, tag: string, ageMinutes = 0) {
    await db.query(
      `insert into public.property_enquiries (property_id, guest_user_id, guest_name, guest_email, message, created_at)
       select $1, null, 'Seed Visitor', $2 || g || '@example.com', 'Seeded enquiry message body', now() - ($3 || ' minutes')::interval
       from generate_series(1, $4::int) g`,
      [propertyId, tag, String(ageMinutes), n],
    );
  }

  const submit = (propertyId: string, email: string, name = 'Test Visitor', msg = 'Is early check-in possible?') =>
    asAnon(db, async tx => {
      const { rows } = await tx.query<{ res: { status: string } }>(
        `select public.submit_property_enquiry($1, $2, $3, $4, null, null, null) as res`,
        [propertyId, name, email, msg],
      );
      return rows[0].res;
    });

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    await db?.close();
  });
  beforeEach(async () => {
    await resetTestData(db);
    adminId = await createTestUser(db, { email: 'ops@hamlet.rest', fullName: 'HAMLET Ops', role: 'admin' });
    ownerId = await createTestUser(db, { email: 'owner@hamlet.rest', fullName: 'Owner', role: 'partner' });
    guestId = await createTestUser(db, { email: 'guest@example.com', fullName: 'Signed In Guest', role: 'guest' });
    propA = await createApprovedProperty('Ikoyi Two-Bedroom A');
    propB = await createApprovedProperty('Lekki Two-Bedroom B');
  });

  it('accepts an anonymous enquiry below every cap', async () => {
    await seedAnonymous(propA, 19, 'below');
    await expect(submit(propA, 'fresh@example.com')).resolves.toMatchObject({ status: 'open' });
  });

  it('blocks the 21st anonymous enquiry for one property within 10 minutes', async () => {
    await seedAnonymous(propA, 20, 'cap');
    await expect(submit(propA, 'blocked@example.com')).rejects.toThrow(/lot of enquiries for this stay/);
  });

  it('keeps the per-property cap from locking out other properties', async () => {
    await seedAnonymous(propA, 20, 'iso');
    await expect(submit(propB, 'other@example.com')).resolves.toMatchObject({ status: 'open' });
  });

  it('stops counting anonymous enquiries older than 10 minutes', async () => {
    await seedAnonymous(propA, 20, 'old', 11);
    await expect(submit(propA, 'later@example.com')).resolves.toMatchObject({ status: 'open' });
  });

  it('applies the site-wide ceiling of 300 anonymous enquiries per 10 minutes', async () => {
    // 300 anonymous rows spread over two properties, then a third property with none of its own,
    // so only the site-wide ceiling can trip.
    await db.query(
      `insert into public.property_enquiries (property_id, guest_user_id, guest_name, guest_email, message)
       select case when g % 2 = 0 then $1 else $2 end, null, 'Seed Visitor', 'site' || g || '@example.com', 'Seeded enquiry message body'
       from generate_series(1, 300) g`,
      [propA, propB],
    );
    const propC = await createApprovedProperty('Victoria Island Studio C');
    await expect(submit(propC, 'sitewide@example.com')).rejects.toThrow(/lot of enquiries right now/);
  });

  it('does not apply the anonymous caps to a signed-in guest', async () => {
    await seedAnonymous(propA, 20, 'auth');
    const res = await asUser(db, guestId, async tx => {
      const { rows } = await tx.query<{ res: { status: string } }>(
        `select public.submit_property_enquiry($1, 'Signed In Guest', 'signedin@example.com', 'Is early check-in possible?', null, null, null) as res`,
        [propA],
      );
      return rows[0].res;
    });
    expect(res.status).toBe('open');
  });

  it('blocks the 6th enquiry from the same email within an hour', async () => {
    for (let i = 0; i < 5; i++) {
      await submit(propA, 'repeat@example.com');
    }
    await expect(submit(propA, 'repeat@example.com')).rejects.toThrow(/several enquiries already/);
  });

  it.each([
    ['no domain dot', 'someone@localhost'],
    ['trailing dot', 'someone@example.'],
    ['space inside', 'some one@example.com'],
    ['double at', 'a@b@example.com'],
  ])('rejects a malformed email (%s)', async (_label, email) => {
    await expect(submit(propA, email)).rejects.toThrow(/valid email/);
  });

  it('rejects an unapproved or unknown property', async () => {
    await expect(submit('does-not-exist', 'x@example.com')).rejects.toThrow(/not currently available/);
  });
});
