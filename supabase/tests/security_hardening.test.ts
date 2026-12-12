import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import {
  asAnon,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

describe('Production security hardening', () => {
  let db: PGlite;

  beforeAll(async () => {
    db = await createMigratedTestDb();
  });

  afterAll(async () => {
    await db.close();
  });

  it('runs the public listing view under a dedicated non-login, non-BYPASSRLS owner', async () => {
    const owner = await db.query<{
      owner_name: string;
      can_login: boolean;
      bypass_rls: boolean;
      has_create_public: boolean;
    }>(`
      select
        r.rolname as owner_name,
        r.rolcanlogin as can_login,
        r.rolbypassrls as bypass_rls,
        has_schema_privilege(r.oid, 'public', 'CREATE') as has_create_public
      from pg_class c
      join pg_roles r on r.oid = c.relowner
      where c.oid = 'public.public_properties'::regclass
    `);

    expect(owner.rows[0]).toEqual({
      owner_name: 'hamlet_public_view_owner',
      can_login: false,
      bypass_rls: false,
      has_create_public: false,
    });

    const rawPrivateAccess = await db.query<{ can_read: boolean }>(`
      select has_column_privilege(
        'hamlet_public_view_owner',
        'public.properties',
        'review_note',
        'SELECT'
      ) as can_read
    `);
    expect(rawPrivateAccess.rows[0]?.can_read).toBe(false);

    const requiredSourceAccess = await db.query<{ can_read: boolean }>(`
      select has_column_privilege(
        'hamlet_public_view_owner',
        'public.properties',
        'nightly_rate',
        'SELECT'
      ) as can_read
    `);
    expect(requiredSourceAccess.rows[0]?.can_read).toBe(true);
  });

  it('keeps public discovery available while guests cannot read raw property rows', async () => {
    await resetTestData(db);
    const partnerId = await createTestUser(db, {
      email: 'security.partner@hamlet.test',
      fullName: 'Security Partner',
      role: 'partner',
    });
    const adminId = await createTestUser(db, {
      email: 'security.admin@hamlet.test',
      fullName: 'Security Admin',
      role: 'admin',
    });
    const guestId = await createTestUser(db, {
      email: 'security.guest@hamlet.test',
      fullName: 'Security Guest',
      role: 'guest',
    });

    const propertyId = await asUser(db, partnerId, async tx => {
      const result = await tx.query<{ submit_partner_property: string }>(`
        select public.submit_partner_property($1::jsonb, $2::jsonb)
      `, [
        JSON.stringify({
          title: 'Security Test Stay',
          property_type: 'Apartment',
          area: 'Lekki',
          public_address: 'Lekki, Lagos',
          nightly_rate: 100000,
          cleaning_fee: 0,
          mandatory_charges: [],
          refundable_deposit: 0,
          bedrooms: 1,
          bathrooms: 1,
          capacity: 2,
          bed_setup: '1 Queen bed',
          amenities: ['Wi-Fi'],
          image_urls: ['/test.jpg'],
          house_rules: [],
        }),
        JSON.stringify({
          authority_basis: 'Owner',
          submitted_role: 'Property Owner',
          docs: [],
        }),
      ]);
      return result.rows[0].submit_partner_property;
    });

    await asUser(db, adminId, async tx => {
      await tx.query(
        `select public.review_partner_property($1, 'approved', 'Security regression fixture.', $2::jsonb)`,
        [propertyId, JSON.stringify({
          ownership: 'verified',
          identity: 'verified',
          authority: 'verified',
          inspection: 'verified',
        })],
      );
    });

    const publicRows = await asAnon(db, async tx => {
      const result = await tx.query<{ id: string; guest_nightly_ngn: number }>(
        `select id, guest_nightly_ngn from public.public_properties where id = $1`,
        [propertyId],
      );
      return result.rows;
    });
    expect(publicRows).toHaveLength(1);
    expect(publicRows[0]?.guest_nightly_ngn).toBeGreaterThan(100000);

    const guestRawRows = await asUser(db, guestId, async tx => {
      const result = await tx.query<{ id: string }>(
        `select id from public.properties where id = $1`,
        [propertyId],
      );
      return result.rows;
    });
    expect(guestRawRows).toHaveLength(0);
  });

  it('does not leave the five public RPCs executable through the implicit PUBLIC grant', async () => {
    const grants = await db.query<{ signature: string; public_execute: boolean }>(`
      select
        p.oid::regprocedure::text as signature,
        coalesce(bool_or(x.grantee = 0 and x.privilege_type = 'EXECUTE'), false) as public_execute
      from pg_proc p
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
      where p.oid in (
        'public.get_public_property_calendar(text[])'::regprocedure,
        'public.get_unavailable_property_ids(date,date)'::regprocedure,
        'public.record_share_link_visit(text,text,text)'::regprocedure,
        'public.resolve_referral_code(text)'::regprocedure,
        'public.submit_property_enquiry(text,text,text,text,text,text,text)'::regprocedure
      )
      group by p.oid
    `);

    expect(grants.rows).toHaveLength(5);
    expect(grants.rows.every(row => row.public_execute === false)).toBe(true);
  });
});
