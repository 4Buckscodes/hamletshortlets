import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PGlite as PGliteClient, type PGlite } from '@electric-sql/pglite';
import {
  asAnon,
  asFixtureOwner,
  asUser,
  createMigratedTestDb,
  createTestUser,
  resetTestData,
} from './helpers/testDb.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_ACL_PROPOSAL = path.resolve(
  __dirname,
  '../operations/proposals/public_view_rpc_pg_net_acl.sql',
);
const STORAGE_ACL_PROPOSAL = path.resolve(
  __dirname,
  '../operations/proposals/property_media_storage_listing_acl.sql',
);

describe('isolated public-view, SECURITY DEFINER, pg_net, and Storage ACL proposals', () => {
  let db: PGlite;
  let adminId: string;
  let partnerAId: string;
  let partnerBId: string;
  let netAbsentAtFirstApply = false;
  let netAclBefore: Record<string, boolean> | undefined;

  async function ensureRole(role: string) {
    await db.exec(`DO $role$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role} NOLOGIN; END IF; END $role$;`);
  }

  async function readNetAcl() {
    const { rows } = await db.query<Record<string, boolean>>(`
      SELECT
        EXISTS (
          SELECT 1 FROM aclexplode(n.nspacl) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'USAGE'
        ) AS public_schema_usage,
        EXISTS (
          SELECT 1 FROM aclexplode(p.proacl) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) AS public_function_execute,
        EXISTS (
          SELECT 1 FROM aclexplode(n.nspacl) acl
          WHERE acl.grantee = 'postgres'::regrole::oid AND acl.privilege_type = 'USAGE'
        ) AS postgres_schema_explicit_usage,
        EXISTS (
          SELECT 1 FROM aclexplode(p.proacl) acl
          WHERE acl.grantee = 'postgres'::regrole::oid AND acl.privilege_type = 'EXECUTE'
        ) AS postgres_function_explicit_execute,
        has_schema_privilege('anon', 'net', 'USAGE') AS anon_schema_usage,
        has_schema_privilege('authenticated', 'net', 'USAGE') AS authenticated_schema_usage,
        has_schema_privilege('service_role', 'net', 'USAGE') AS service_role_schema_usage,
        has_schema_privilege('supabase_functions_admin', 'net', 'USAGE') AS functions_admin_schema_usage,
        has_schema_privilege('postgres', 'net', 'USAGE') AS postgres_schema_usage,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_function_execute,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_function_execute,
        has_function_privilege('postgres', p.oid, 'EXECUTE') AS postgres_function_execute,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_function_execute,
        has_function_privilege('supabase_functions_admin', p.oid, 'EXECUTE') AS functions_admin_function_execute
      FROM pg_namespace n
      JOIN pg_proc p ON p.pronamespace = n.oid
      WHERE n.nspname = 'net' AND p.proname = 'http_post'
    `);
    return rows[0];
  }

  beforeAll(async () => {
    db = await createMigratedTestDb();
    await ensureRole('supabase_admin');
    await ensureRole('supabase_functions_admin');

    // Model production's pre-existing per-schema defaults so the proposal must remove those too,
    // not only PostgreSQL's global defaults.
    await db.exec(`
      ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
        GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
        GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
    `);

    // The first run proves optional net absence is safe. This is a no-op only for this isolated
    // proposal test; the actual CI database job continues to start Supabase and run its tests.
    const absent = await db.query<{ schema_name: string | null }>(
      `SELECT to_regnamespace('net')::text AS schema_name`,
    );
    netAbsentAtFirstApply = absent.rows[0].schema_name === null;
    await db.exec(await readFile(PUBLIC_ACL_PROPOSAL, 'utf8'));

    // Install a harmless pg_net-shaped fixture owned by the extension owner, with broad initial
    // PUBLIC access. Capture direct and effective pre-change ACLs before applying the proposal.
    await db.exec(`
      CREATE SCHEMA net AUTHORIZATION supabase_admin;
      SET ROLE supabase_admin;
      CREATE FUNCTION net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer)
      RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;
      RESET ROLE;
      GRANT USAGE ON SCHEMA net TO PUBLIC;
      GRANT EXECUTE ON FUNCTION net.http_post(text,jsonb,jsonb,jsonb,integer) TO PUBLIC;
    `);
    netAclBefore = await readNetAcl();
    await db.exec(await readFile(PUBLIC_ACL_PROPOSAL, 'utf8'));

    // Match the live catalogue grant so this test proves the RLS policy—not missing table grants—
    // prevents anonymous enumeration of the public bucket's object paths.
    await db.exec('GRANT SELECT ON storage.objects TO anon');
    await db.exec(await readFile(STORAGE_ACL_PROPOSAL, 'utf8'));
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  beforeEach(async () => {
    await resetTestData(db);
    await db.exec('TRUNCATE TABLE storage.objects');

    adminId = await createTestUser(db, {
      email: 'acl-proposal-admin@hamlet.test',
      fullName: 'ACL Proposal Admin',
      role: 'admin',
    });
    partnerAId = await createTestUser(db, {
      email: 'acl-proposal-a@hamlet.test',
      fullName: 'ACL Proposal Partner A',
      role: 'partner',
    });
    partnerBId = await createTestUser(db, {
      email: 'acl-proposal-b@hamlet.test',
      fullName: 'ACL Proposal Partner B',
      role: 'partner',
    });

    await asFixtureOwner(db, adminId, async tx => {
      for (const [id, status] of [
        ['acl-approved-property', 'approved'],
        ['acl-submitted-property', 'submitted'],
      ] as const) {
        await tx.query(
          `INSERT INTO public.properties (
            id, title, property_type, area, public_address, nightly_rate, cleaning_fee,
            mandatory_charges, refundable_deposit, bedrooms, bathrooms, capacity, bed_setup,
            amenities, image_urls, house_rules, status, verification, review_note
          ) VALUES (
            $1, $2, 'Apartment', 'Victoria Island', 'Test address, Lagos', 195000, 25000,
            '[]'::jsonb, 100000, 2, 2, 4, '2 queen beds', '{Wi-Fi}',
            '{https://images.example.test/property.jpg}', '{No smoking}', $3,
            '{"ownership":"verified","identity":"verified","authority":"verified","inspection":"verified"}'::jsonb,
            'Test-only private review note'
          )`,
          [id, `ACL ${status} fixture`, status],
        );
      }
    });

    await db.exec(`
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('property-media', 'property-media', true)
      ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
      INSERT INTO storage.objects (bucket_id, name)
      VALUES
        ('property-media', '${partnerAId}/living-room.jpg'),
        ('property-media', '${partnerBId}/bedroom.jpg');
    `);
  });

  it('refuses a whole-row public_properties projection before changing ACLs', async () => {
    const unsafeDb = new PGliteClient();
    try {
      await unsafeDb.exec(`
        CREATE TABLE public.properties (id text, status text, private_note text);
        CREATE VIEW public.public_properties AS
          SELECT p.id, to_jsonb(p.*) ->> 'private_note' AS private_note
          FROM public.properties p;
      `);

      await expect(unsafeDb.exec(await readFile(PUBLIC_ACL_PROPOSAL, 'utf8')))
        .rejects.toThrow(/whole-row projection/i);
    } finally {
      await unsafeDb.close();
    }
  });

  it('moves public_properties to a non-login, non-BYPASSRLS owner with approved-only row access', async () => {
    const owner = await db.query<{
      owner_name: string;
      can_login: boolean;
      bypass_rls: boolean;
      can_create_public: boolean;
      can_select_all_properties: boolean;
      can_select_id: boolean;
      can_select_private_review_note: boolean;
    }>(`
      SELECT role.rolname AS owner_name,
        role.rolcanlogin AS can_login,
        role.rolbypassrls AS bypass_rls,
        has_schema_privilege(role.oid, 'public', 'CREATE') AS can_create_public,
        has_table_privilege(role.oid, 'public.properties', 'SELECT') AS can_select_all_properties,
        has_column_privilege(role.oid, 'public.properties', 'id', 'SELECT') AS can_select_id,
        has_column_privilege(role.oid, 'public.properties', 'review_note', 'SELECT') AS can_select_private_review_note
      FROM pg_class relation
      JOIN pg_roles role ON role.oid = relation.relowner
      WHERE relation.oid = 'public.public_properties'::regclass
    `);
    expect(owner.rows[0]).toEqual({
      owner_name: 'hamlet_public_view_owner',
      can_login: false,
      bypass_rls: false,
      can_create_public: false,
      can_select_all_properties: false,
      can_select_id: true,
      can_select_private_review_note: false,
    });

    const rowsSeenByViewOwner = await db.transaction(async tx => {
      await tx.exec('SET LOCAL ROLE hamlet_public_view_owner');
      const result = await tx.query<{ id: string; status: string; public_address: string }>(
        'SELECT id, status, public_address FROM public.properties ORDER BY id',
      );
      return result.rows;
    });
    expect(rowsSeenByViewOwner.map(row => row.id)).toEqual(['acl-approved-property']);
    expect(rowsSeenByViewOwner[0]).not.toHaveProperty('review_note');

    const publicRows = await asAnon(db, tx =>
      tx.query<Record<string, unknown>>('SELECT * FROM public.public_properties ORDER BY id'),
    );
    expect(publicRows.rows).toHaveLength(1);
    expect(publicRows.rows[0]).toMatchObject({ id: 'acl-approved-property', status: 'approved' });
    expect(publicRows.rows[0]).not.toHaveProperty('review_note');

    await expect(
      asAnon(db, tx => tx.query('SELECT review_note FROM public.properties')),
    ).rejects.toThrow(/permission denied/i);
  });

  it('removes broad PUBLIC EXECUTE while retaining the explicitly reviewed API RPCs', async () => {
    const publicGrants = await db.query<{ proname: string; public_execute: boolean }>(`
      SELECT p.proname,
        coalesce(bool_or(acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'), false) AS public_execute
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      LEFT JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl ON true
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'get_public_property_calendar', 'get_unavailable_property_ids',
          'record_share_link_visit', 'resolve_referral_code', 'submit_property_enquiry'
        )
      GROUP BY p.proname
      ORDER BY p.proname
    `);
    expect(publicGrants.rows).toHaveLength(5);
    expect(publicGrants.rows.every(row => row.public_execute === false)).toBe(true);

    const apiGrants = await db.query<{ name: string; anon: boolean; authenticated: boolean; service_role: boolean }>(`
      SELECT p.proname AS name,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'get_public_property_calendar', 'get_unavailable_property_ids',
          'record_share_link_visit', 'resolve_referral_code', 'submit_property_enquiry'
        )
    `);
    expect(apiGrants.rows).toHaveLength(5);
    expect(apiGrants.rows.every(row => row.anon && row.authenticated && row.service_role)).toBe(true);

    const defaults = await db.query<{ creator: string; schema_name: string | null; grantee: string | null; privilege_type: string }>(`
      SELECT creator.rolname AS creator, schema_name.nspname AS schema_name,
        grantee.rolname AS grantee, acl.privilege_type
      FROM pg_default_acl defaults
      JOIN pg_roles creator ON creator.oid = defaults.defaclrole
      LEFT JOIN pg_namespace schema_name ON schema_name.oid = defaults.defaclnamespace
      LEFT JOIN LATERAL aclexplode(defaults.defaclacl) acl ON true
      LEFT JOIN pg_roles grantee ON grantee.oid = acl.grantee
      WHERE defaults.defaclobjtype = 'f'
        AND (defaults.defaclnamespace = 0 OR schema_name.nspname = 'public')
        AND creator.rolname IN ('postgres', 'supabase_admin')
        AND acl.privilege_type = 'EXECUTE'
    `);
    expect(defaults.rows.some(row =>
      row.grantee === null || ['anon', 'authenticated', 'service_role', 'supabase_functions_admin'].includes(row.grantee),
    )).toBe(false);
  });

  it('applies safely when optional net is absent', async () => {
    // beforeAll executes the complete proposal while this flag is true, then installs a net fixture.
    expect(netAbsentAtFirstApply).toBe(true);
  });

  it('removes PUBLIC/API net ACLs, preserves postgres cron access, and is idempotent', async () => {
    expect(netAclBefore).toEqual({
      public_schema_usage: true,
      public_function_execute: true,
      postgres_schema_explicit_usage: false,
      postgres_function_explicit_execute: false,
      anon_schema_usage: true,
      authenticated_schema_usage: true,
      postgres_schema_usage: true,
      service_role_schema_usage: true,
      functions_admin_schema_usage: true,
      anon_function_execute: true,
      authenticated_function_execute: true,
      postgres_function_execute: true,
      service_role_function_execute: true,
      functions_admin_function_execute: true,
    });

    const afterFirstApply = await readNetAcl();
    expect(afterFirstApply).toEqual({
      public_schema_usage: false,
      public_function_execute: false,
      postgres_schema_explicit_usage: true,
      postgres_function_explicit_execute: true,
      anon_schema_usage: false,
      authenticated_schema_usage: false,
      postgres_schema_usage: true,
      service_role_schema_usage: false,
      functions_admin_schema_usage: false,
      anon_function_execute: false,
      authenticated_function_execute: false,
      postgres_function_execute: true,
      service_role_function_execute: false,
      functions_admin_function_execute: false,
    });

    await db.exec(await readFile(PUBLIC_ACL_PROPOSAL, 'utf8'));
    expect(await readNetAcl()).toEqual(afterFirstApply);
  });

  it('keeps future public and net functions private to API/service roles while preserving cron', async () => {
    await db.exec(`
      CREATE FUNCTION public.proposal_public_default_acl_probe()
      RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
    `);
    const publicProbe = await db.query<{
      public_execute: boolean;
      anon: boolean;
      authenticated: boolean;
      service_role: boolean;
      supabase_functions_admin: boolean;
      postgres: boolean;
    }>(`
      SELECT
        EXISTS (
          SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) AS public_execute,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role,
        has_function_privilege('supabase_functions_admin', p.oid, 'EXECUTE') AS supabase_functions_admin,
        has_function_privilege('postgres', p.oid, 'EXECUTE') AS postgres
      FROM pg_proc p
      WHERE p.oid = 'public.proposal_public_default_acl_probe()'::regprocedure
    `);
    expect(publicProbe.rows[0]).toEqual({
      public_execute: false,
      anon: false,
      authenticated: false,
      service_role: false,
      supabase_functions_admin: false,
      postgres: true,
    });
    await db.exec('DROP FUNCTION public.proposal_public_default_acl_probe()');

    await db.exec(`
      SET ROLE supabase_admin;
      CREATE FUNCTION net.proposal_net_default_acl_probe()
      RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
      RESET ROLE;
    `);
    const netProbe = await db.query<{
      public_execute: boolean;
      anon: boolean;
      authenticated: boolean;
      service_role: boolean;
      supabase_functions_admin: boolean;
      postgres: boolean;
    }>(`
      SELECT
        EXISTS (
          SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) AS public_execute,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role,
        has_function_privilege('supabase_functions_admin', p.oid, 'EXECUTE') AS supabase_functions_admin,
        has_function_privilege('postgres', p.oid, 'EXECUTE') AS postgres
      FROM pg_proc p
      WHERE p.oid = 'net.proposal_net_default_acl_probe()'::regprocedure
    `);
    expect(netProbe.rows[0]).toEqual({
      public_execute: false,
      anon: false,
      authenticated: false,
      service_role: false,
      supabase_functions_admin: false,
      postgres: true,
    });
  });

  it('preserves property-media upload, owner delete, and admin delete behavior', async () => {
    const ownUpload = await asUser(db, partnerAId, tx =>
      tx.query<{ name: string }>(
        `INSERT INTO storage.objects (bucket_id, name)
         VALUES ('property-media', $1) RETURNING name`,
        [`${partnerAId}/new-room.jpg`],
      ),
    );
    expect(ownUpload.rows).toEqual([{ name: `${partnerAId}/new-room.jpg` }]);

    await expect(
      asUser(db, partnerAId, tx =>
        tx.query(
          `INSERT INTO storage.objects (bucket_id, name)
           VALUES ('property-media', $1)`,
          [`${partnerBId}/wrong-folder.jpg`],
        ),
      ),
    ).rejects.toThrow(/row-level security/i);

    const crossUserDelete = await asUser(db, partnerBId, tx =>
      tx.query<{ name: string }>(
        `DELETE FROM storage.objects
         WHERE bucket_id = 'property-media' AND name = $1 RETURNING name`,
        [`${partnerAId}/new-room.jpg`],
      ),
    );
    expect(crossUserDelete.rows).toEqual([]);

    const ownerDelete = await asUser(db, partnerAId, tx =>
      tx.query<{ name: string }>(
        `DELETE FROM storage.objects
         WHERE bucket_id = 'property-media' AND name = $1 RETURNING name`,
        [`${partnerAId}/new-room.jpg`],
      ),
    );
    expect(ownerDelete.rows).toEqual([{ name: `${partnerAId}/new-room.jpg` }]);

    const adminDelete = await asUser(db, adminId, tx =>
      tx.query<{ name: string }>(
        `DELETE FROM storage.objects
         WHERE bucket_id = 'property-media' AND name = $1 RETURNING name`,
        [`${partnerBId}/bedroom.jpg`],
      ),
    );
    expect(adminDelete.rows).toEqual([{ name: `${partnerBId}/bedroom.jpg` }]);
  });

  it('limits Storage object-path listing to the uploader or an admin without changing SELECT grants or the public bucket flag', async () => {
    const bucket = await db.query<{ public: boolean }>(
      "SELECT public FROM storage.buckets WHERE id = 'property-media'",
    );
    expect(bucket.rows[0]?.public).toBe(true);
    const selectGrant = await db.query<{ anon_select: boolean }>(
      `SELECT has_table_privilege('anon', 'storage.objects', 'SELECT') AS anon_select`,
    );
    expect(selectGrant.rows[0].anon_select).toBe(true);

    const anonymousRows = await asAnon(db, tx =>
      tx.query<{ name: string }>("SELECT name FROM storage.objects WHERE bucket_id = 'property-media' ORDER BY name"),
    );
    expect(anonymousRows.rows).toEqual([]);

    const partnerRows = await asUser(db, partnerAId, tx =>
      tx.query<{ name: string }>("SELECT name FROM storage.objects WHERE bucket_id = 'property-media' ORDER BY name"),
    );
    expect(partnerRows.rows.map(row => row.name)).toEqual([`${partnerAId}/living-room.jpg`]);

    const adminRows = await asUser(db, adminId, tx =>
      tx.query<{ name: string }>("SELECT name FROM storage.objects WHERE bucket_id = 'property-media' ORDER BY name"),
    );
    expect(adminRows.rows).toHaveLength(2);
  });
});
