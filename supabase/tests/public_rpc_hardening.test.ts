import { readFileSync } from 'node:fs';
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

describe('anonymous enquiry and share-visit hardening (20261218120000)', () => {
  let db: PGlite;
  let adminId: string;
  let ownerId: string;
  let agentId: string;
  let propA: string;
  let propB: string;
  let token: string;
  let linkId: string;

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
            mandatory_charges: [{ label: 'Cleaning (mandatory)', amount: 25_000 }],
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
        `select public.review_partner_property($1, 'approved', 'Verified across all four pillars.', $2::jsonb)`,
        [id, JSON.stringify(VERIFIED_ALL)],
      );
    });
    return id;
  }

  const enquire = (property: string, email: string, key: string | null = null, tok: string | null = null) =>
    asAnon(db, async tx => {
      const { rows } = await tx.query<{ res: { status: string } }>(
        `select public.submit_property_enquiry($1,'Ngozi Guest',$2,'Is early check-in possible around 1pm?',null,$3,$4) as res`,
        [property, email, tok, key],
      );
      return rows[0].res;
    });

  const visit = (session: string, key: string | null = null) =>
    asAnon(db, async tx => {
      const { rows } = await tx.query<{ res: { valid: boolean; reason?: string } }>(
        `select public.record_share_link_visit($1,$2,$3) as res`,
        [token, session, key],
      );
      return rows[0].res;
    });

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });
  afterAll(async () => {
    if (db) await db.close();
  });

  beforeEach(async () => {
    await resetTestData(db);
    adminId = await createTestUser(db, { email: 'ops@hamlet.rest', fullName: 'HAMLET Ops', role: 'admin' });
    ownerId = await createTestUser(db, { email: 'owner@hamlet.rest', fullName: 'Chidi Owner', role: 'partner' });
    agentId = await createTestUser(db, { email: 'agent@hamlet.rest', fullName: 'Amaka Agent', role: 'partner' });
    propA = await createApprovedProperty('Ikoyi Waterfront Two-Bedroom');
    propB = await createApprovedProperty('Lekki Garden Studio');
    const res = await asUser(db, agentId, async tx => {
      const { rows } = await tx.query<{ r: { share_token: string } }>(
        `select public.get_or_create_partner_share_link($1) as r`,
        [propA],
      );
      return rows[0].r;
    });
    token = res.share_token;
    const link = await db.query<{ id: string }>(`select id from public.partner_share_links where share_token = $1`, [token]);
    linkId = link.rows[0].id;
  });

  it('rejects enquiry emails that only contain an @', async () => {
    for (const bad of ['a@', '@b', 'x@y', 'not an@email.com', 'a@@b.com']) {
      await expect(enquire(propA, bad)).rejects.toThrow(/valid email/i);
    }
    expect((await enquire(propA, 'guest@example.com')).status).toBe('open');
  });

  it('caps anonymous enquiries per property without locking out other stays', async () => {
    for (let i = 0; i < 20; i += 1) {
      await enquire(propA, `guest${i}@example.com`);
    }
    await expect(enquire(propA, 'guest99@example.com')).rejects.toThrow(/this stay/i);
    expect((await enquire(propB, 'guest99@example.com')).status).toBe('open');
  });

  it('namespaces a caller-chosen enquiry idempotency key to the share link', async () => {
    await enquire(propA, 'a1@example.com', 'shared-key', token);
    const rows = await db.query<{ idempotency_key: string }>(
      `select idempotency_key from public.property_share_events where event_type = 'enquiry_submitted'`,
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].idempotency_key).toBe(`enquiry:${linkId}:shared-key`);
  });

  it('namespaces a caller-chosen visit idempotency key to link and session', async () => {
    await visit('vsess_namespacing_0001', 'victim-key');
    const rows = await db.query<{ idempotency_key: string }>(
      `select idempotency_key from public.property_share_events where event_type = 'link_visited'`,
    );
    expect(rows.rows[0].idempotency_key).toBe(`visit:${linkId}:vsess_namespacing_0001:victim-key`);
    // A second visitor reusing the same key still records their own visit.
    await visit('vsess_namespacing_0002', 'victim-key');
    const n = await db.query<{ n: number }>(`select count(*)::int n from public.property_share_events where event_type = 'link_visited'`);
    expect(n.rows[0].n).toBe(2);
  });

  it('limits new attribution sessions per link per hour, but not returning visitors', async () => {
    await visit('vsess_returning_visitor_01');
    await db.query(
      `insert into public.share_attribution_sessions
         (session_key, share_link_id, property_id, partner_id, status, first_visited_at, last_visited_at, expires_at)
       select 'vsess_bulk_' || g, $1, $2, $3, 'active', now(), now(), now() + interval '30 days'
       from generate_series(1, 499) g`,
      [linkId, propA, agentId],
    );
    // 500 sessions now exist for this link in the last hour: a brand-new session is refused...
    const refused = await visit('vsess_brand_new_visitor_01');
    expect(refused).toMatchObject({ valid: false, reason: 'rate_limited' });
    // ...but the visitor who already has a session is still served.
    const again = await visit('vsess_returning_visitor_01');
    expect(again.valid).toBe(true);
  });

  it('re-applying is a no-op and the rollback restores the original behaviour', async () => {
    const migration = readFileSync(
      'supabase/migrations/20261218120000_harden_public_enquiry_and_share_visit_limits.sql',
      'utf8',
    );
    const rollback = readFileSync(
      'supabase/rollbacks/20261218120000_harden_public_enquiry_and_share_visit_limits.rollback.sql',
      'utf8',
    );
    await db.exec(migration); // idempotent
    await expect(enquire(propA, 'x@y')).rejects.toThrow(/valid email/i);

    await db.exec(rollback);
    expect((await enquire(propA, 'x@y')).status).toBe('open'); // original weak check is back
    await db.exec(rollback); // rollback is idempotent too

    await db.exec(migration); // leave the schema hardened for later tests
    await expect(enquire(propA, 'x2@y')).rejects.toThrow(/valid email/i);
  });
});
