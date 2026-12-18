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
    await db?.close();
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
          authority_basis: 'Registered property ownership and management mandate',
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

  it('prevents guests and partners from triggering the global overdue-booking sweep', async () => {
    await resetTestData(db);
    const guestId = await createTestUser(db, {
      email: 'expiry.guest@hamlet.test',
      fullName: 'Expiry Guest',
      role: 'guest',
    });
    const partnerId = await createTestUser(db, {
      email: 'expiry.partner@hamlet.test',
      fullName: 'Expiry Partner',
      role: 'partner',
    });
    const adminId = await createTestUser(db, {
      email: 'expiry.admin@hamlet.test',
      fullName: 'Expiry Admin',
      role: 'admin',
    });

    const propertyId = await asUser(db, partnerId, async tx => {
      const result = await tx.query<{ id: string }>(
        `select public.submit_partner_property($1::jsonb, $2::jsonb) as id`,
        [
          JSON.stringify({
            title: 'Expiry Security Test Stay',
            property_type: 'Apartment',
            area: 'Yaba',
            public_address: 'Yaba, Lagos',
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
          JSON.stringify({ authority_basis: 'Registered property ownership and management mandate', submitted_role: 'Property Owner', docs: [] }),
        ],
      );
      return result.rows[0].id;
    });

    await asUser(db, adminId, tx =>
      tx.query(
        `select public.review_partner_property($1, 'approved', 'Verified security fixture.', $2::jsonb)`,
        [propertyId, JSON.stringify({
          ownership: 'verified',
          identity: 'verified',
          authority: 'verified',
          inspection: 'verified',
        })],
      ),
    );

    const bookingId = await asUser(db, guestId, async tx => {
      const result = await tx.query<{ id: string }>(
        `insert into public.bookings (
          reference, property_id, guest_id, check_in, check_out, guest_count,
          accommodation_subtotal, mandatory_total, hamlet_guest_fee, guest_total
        ) values (
          'HML-EXPIRY-SECURITY', $1, $2::uuid, current_date + 10, current_date + 12,
          1, 200000, 0, 40000, 240000
        ) returning id`,
        [propertyId, guestId],
      );
      return result.rows[0].id;
    });

    await asUser(db, partnerId, tx =>
      tx.query(`select public.transition_booking($1, 'awaiting_payment')`, [bookingId]),
    );
    await db.query(
      `update public.bookings set payment_deadline = now() - interval '20 minutes' where id = $1`,
      [bookingId],
    );

    const guestSweep = await asUser(db, guestId, async tx => {
      const result = await tx.query<{ count: number }>(
        `select public.expire_overdue_bookings() as count`,
      );
      return result.rows[0].count;
    });
    expect(guestSweep).toBe(0);

    const partnerSweep = await asUser(db, partnerId, async tx => {
      const result = await tx.query<{ count: number }>(
        `select public.expire_overdue_bookings() as count`,
      );
      return result.rows[0].count;
    });
    expect(partnerSweep).toBe(0);

    const stillAwaitingPayment = await db.query<{ status: string }>(
      `select status from public.bookings where id = $1`,
      [bookingId],
    );
    expect(stillAwaitingPayment.rows[0]?.status).toBe('awaiting_payment');

    const adminSweep = await asUser(db, adminId, async tx => {
      const result = await tx.query<{ count: number }>(
        `select public.expire_overdue_bookings() as count`,
      );
      return result.rows[0].count;
    });
    expect(adminSweep).toBe(1);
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

  describe('partner-share oracle and suspended actors (audit H-01..H-03)', () => {
    let partnerId: string;
    let otherPartnerId: string;
    let adminId: string;
    let guestId: string;
    let propertyId: string;

    beforeAll(async () => {
      await resetTestData(db);
      partnerId = await createTestUser(db, { email: 'h.partner@hamlet.test', fullName: 'H Partner', role: 'partner' });
      otherPartnerId = await createTestUser(db, { email: 'h.other@hamlet.test', fullName: 'H Other', role: 'partner' });
      adminId = await createTestUser(db, { email: 'h.admin@hamlet.test', fullName: 'H Admin', role: 'admin' });
      guestId = await createTestUser(db, { email: 'h.guest@hamlet.test', fullName: 'H Guest', role: 'guest' });

      propertyId = await asUser(db, partnerId, async tx => {
        const result = await tx.query<{ submit_partner_property: string }>(
          `select public.submit_partner_property($1::jsonb, $2::jsonb)`,
          [
            JSON.stringify({
              title: 'Oracle Test Stay', property_type: 'Apartment', area: 'Lekki',
              public_address: 'Lekki, Lagos', nightly_rate: 100000, cleaning_fee: 0,
              mandatory_charges: [], refundable_deposit: 0, bedrooms: 1, bathrooms: 1,
              capacity: 2, bed_setup: '1 Queen bed', amenities: ['Wi-Fi'],
              image_urls: ['/test.jpg'], house_rules: [],
            }),
            JSON.stringify({
              authority_basis: 'Registered property ownership and management mandate',
              submitted_role: 'Property Owner', docs: [],
            }),
          ],
        );
        return result.rows[0].submit_partner_property;
      });
      await asUser(db, adminId, tx =>
        tx.query(
          `select public.review_partner_property($1, 'approved', 'Oracle regression fixture.', $2::jsonb)`,
          [propertyId, JSON.stringify({
            ownership: 'verified', identity: 'verified', authority: 'verified', inspection: 'verified',
          })],
        ),
      );
    });

    const canShare = (caller: string, target: string) =>
      asUser(db, caller, async tx => {
        const r = await tx.query<{ ok: boolean }>(
          `select public.can_partner_share_property($1, $2::uuid) as ok`,
          [propertyId, target],
        );
        return r.rows[0].ok;
      });

    it('answers only about the caller, so other accounts cannot be probed', async () => {
      expect(await canShare(partnerId, partnerId)).toBe(true);
      expect(await canShare(otherPartnerId, partnerId)).toBe(false);
      expect(await canShare(guestId, partnerId)).toBe(false);
      expect(await canShare(guestId, otherPartnerId)).toBe(false);
    });

    it('lets admins and trusted server contexts ask about any partner', async () => {
      expect(await canShare(adminId, partnerId)).toBe(true);
      const direct = await db.query<{ ok: boolean }>(
        `select public.can_partner_share_property($1, $2::uuid) as ok`,
        [propertyId, partnerId],
      );
      expect(direct.rows[0].ok).toBe(true);
    });

    it('keeps the private helper unreachable from API roles', async () => {
      const grants = await db.query<{ role: string; can: boolean }>(`
        select r as role, has_function_privilege(r, 'public.can_partner_share_property_internal(text,uuid)', 'EXECUTE') as can
        from unnest(array['anon', 'authenticated']) r
      `);
      expect(grants.rows.every(row => row.can === false)).toBe(true);
      await expect(
        asUser(db, guestId, tx =>
          tx.query(`select public.can_partner_share_property_internal($1, $2::uuid)`, [propertyId, partnerId]),
        ),
      ).rejects.toThrow(/permission denied/i);
      const anon = await db.query<{ can: boolean }>(
        `select has_function_privilege('anon', 'public.can_partner_share_property(text,uuid)', 'EXECUTE') as can`,
      );
      expect(anon.rows[0].can).toBe(false);
    });

    it('still lets definer flows (share link, deal terms) use the helper for the real partner', async () => {
      const link = await asUser(db, partnerId, async tx => {
        const r = await tx.query<{ link: { status: string } }>(
          `select public.get_or_create_partner_share_link($1) as link`,
          [propertyId],
        );
        return r.rows[0].link;
      });
      expect(link.status).toBe('active');
      const terms = await asUser(db, partnerId, async tx => {
        const r = await tx.query<{ t: { authorised: boolean } }>(
          `select public.get_partner_property_deal_terms($1, $2::uuid) as t`,
          [propertyId, partnerId],
        );
        return r.rows[0].t;
      });
      expect(terms.authorised).toBe(true);
    });

    it('blocks suspended admins and partners from workflow RPCs', async () => {
      await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [adminId]);
      await expect(
        asUser(db, adminId, tx =>
          tx.query(`select public.transition_booking_issue($1::uuid, 'investigating', 'x')`,
            ['00000000-0000-4000-8000-0000000000aa']),
        ),
      ).rejects.toThrow(/account is not active/i);
      const bookingId = await asUser(db, guestId, async tx => {
        const r = await tx.query<{ id: string }>(
          `insert into public.bookings (
            reference, property_id, guest_id, check_in, check_out, guest_count,
            accommodation_subtotal, mandatory_total, hamlet_guest_fee, guest_total
          ) values ('HML-SUSPEND-H03', $1, $2::uuid, current_date + 10, current_date + 12,
            1, 200000, 0, 40000, 240000) returning id`,
          [propertyId, guestId],
        );
        return r.rows[0].id;
      });
      await expect(
        asUser(db, adminId, tx =>
          tx.query(`select public.transition_booking($1, 'checking')`, [bookingId]),
        ),
      ).rejects.toThrow(/not authorised to manage|account is not active/i);
      expect(
        (await db.query<{ status: string }>(`select status from public.bookings where id = $1`, [bookingId])).rows[0].status,
      ).toBe('requested');
      // Reinstated admin can act again.
      await db.query(`update public.profiles set account_status = 'active' where id = $1`, [adminId]);
      await asUser(db, adminId, tx =>
        tx.query(`select public.transition_booking($1, 'checking')`, [bookingId]),
      );
      await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [adminId]);
      await expect(
        asUser(db, adminId, tx =>
          tx.query(`select public.revoke_property_assignment($1, $2::uuid, 'n')`, [propertyId, partnerId]),
        ),
      ).rejects.toThrow(/account is not active/i);

      await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [partnerId]);
      await expect(
        asUser(db, partnerId, tx =>
          tx.query(`select public.revoke_property_assignment($1, $2::uuid, 'n')`, [propertyId, partnerId]),
        ),
      ).rejects.toThrow(/account is not active/i);
      await db.query(`update public.profiles set account_status = 'active' where id in ($1, $2)`, [adminId, partnerId]);
    });
  });
});
