import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite, type Transaction } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

/**
 * Minimal Supabase GoTrue / PostgREST compatibility bootstrap so the repository's
 * real SQL migrations, RLS policies, role grants, and SECURITY DEFINER RPCs run
 * unmodified on an isolated in-memory PostgreSQL instance without Docker.
 */
const SUPABASE_AUTH_BOOTSTRAP_SQL = `
create schema if not exists auth;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email varchar(255) unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    current_user
  )::text;
$$;

-- Minimal Supabase Storage catalogue for migration/RLS tests. File bytes remain outside PGlite.
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create or replace function storage.foldername(object_name text)
returns text[]
language sql
immutable
as $function$
  select case
    when position('/' in object_name) = 0 then array[]::text[]
    else (string_to_array(object_name, '/'))[1:array_length(string_to_array(object_name, '/'), 1) - 1]
  end;
$function$;
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, delete on storage.objects to authenticated, service_role;
grant select, insert, update on storage.buckets to authenticated, service_role;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.role() to anon, authenticated, service_role;

-- Supabase gives anon, authenticated and service_role full privileges on every new table in public
-- by default. Mirror that so the migrated test database has the same starting point as production
-- and the privilege-tightening migration is exercised for real.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

export type AccountRole = 'guest' | 'partner' | 'admin';

export interface TestMigrationScript {
  fileName: string;
  sql: string;
}

/**
 * Initializes an already-open PGlite instance and guarantees failed initialization does not leak
 * its WASM database. The original migration/bootstrap error is rethrown; if cleanup also fails,
 * both errors are retained in an AggregateError rather than hiding the initialization failure.
 */
export async function initializeMigratedTestDb(
  db: PGlite,
  migrationScripts: readonly TestMigrationScript[],
): Promise<PGlite> {
  try {
    await db.exec(SUPABASE_AUTH_BOOTSTRAP_SQL);

    for (const migration of migrationScripts) {
      try {
        await db.exec(migration.sql);
      } catch (error) {
        if (error instanceof Error) {
          error.message = `Migration ${migration.fileName} failed: ${error.message}`;
        }
        throw error;
      }
    }

    return db;
  } catch (initializationError) {
    try {
      await db.close();
    } catch (cleanupError) {
      throw new AggregateError(
        [initializationError, cleanupError],
        'Test database initialization failed and cleanup also failed.',
      );
    }

    throw initializationError;
  }
}

async function createMigratedTestDbExcluding(excludedFiles: ReadonlySet<string>): Promise<PGlite> {
  // Load migration files before opening the database so a filesystem error cannot leak one.
  const entries = await readdir(MIGRATIONS_DIR);
  const migrationFiles = entries
    .filter(name => name.endsWith('.sql') && !excludedFiles.has(name))
    .sort();
  const migrationScripts = await Promise.all(
    migrationFiles.map(async fileName => ({
      fileName,
      sql: await readFile(path.join(MIGRATIONS_DIR, fileName), 'utf8'),
    })),
  );

  const db = await PGlite.create();
  return initializeMigratedTestDb(db, migrationScripts);
}

export async function createMigratedTestDb(): Promise<PGlite> {
  return createMigratedTestDbExcluding(new Set());
}

/**
 * Production-shape test fixture for core payouts. It intentionally omits the
 * owner-agent table, booking snapshot/triggers, and API-grant migrations while
 * retaining the repository's other migrations, including core payout hardening.
 */
export async function createCorePayoutTestDb(): Promise<PGlite> {
  return createMigratedTestDbExcluding(new Set([
    '20261130140000_owner_agent_deal_offers.sql',
    '20261130143000_hybrid_booking_commercial_snapshot.sql',
    '20261130210000_restore_owner_agent_deal_offer_api_grants.sql',
  ]));
}

export async function resetTestData(db: PGlite): Promise<void> {
  await db.exec(`
    truncate table
      public.admin_notifications,
      public.property_share_events,
      public.property_enquiries,
      public.share_attribution_sessions,
      public.partner_share_links,
      public.wayfinder_events,
      public.property_wayfinder_verifications,
      public.property_wayfinder_secrets,
      public.property_wayfinder_steps,
      public.property_wayfinder_waypoints,
      public.property_wayfinder_guides,
      public.admin_bootstrap_emails,
      public.booking_notifications,
      public.booking_feedback,
      public.booking_caution_deposits,
      public.partner_referral_rewards,
      public.partner_referrals,
      public.property_availability_blocks,
      public.booking_payment_records,
      public.booking_issues,
      public.bookings,
      public.property_private_records,
      public.property_access,
      public.properties,
      public.partner_applications,
      public.partner_network_memberships,
      public.admin_audit_log,
      public.profiles,
      auth.users
    restart identity cascade;

    insert into public.currency_exchange_rates (
      currency, currency_pair, ngn_per_unit, buffer_rate, source, effective_at, expires_at, is_active
    )
    values
      ('USD', 'NGN/USD', 1600.0000, 0.1000, 'hamlet_configured_reference', now(), null, true),
      ('GBP', 'NGN/GBP', 2000.0000, 0.1000, 'hamlet_configured_reference', now(), null, true)
    on conflict (currency) do update
      set ngn_per_unit = excluded.ngn_per_unit,
          buffer_rate = excluded.buffer_rate,
          source = excluded.source,
          effective_at = now(),
          expires_at = null,
          is_active = true;
  `);
}

export async function createTestUser(
  db: PGlite,
  input: {
    id?: string;
    email: string;
    fullName?: string;
    role?: AccountRole;
    partnerSignup?: {
      role?: string;
      company?: string;
      phone?: string;
    };
  },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into auth.users (id, email, raw_user_meta_data)
     values (
       coalesce($1::uuid, gen_random_uuid()),
       $2,
       jsonb_build_object('full_name', coalesce($3::text, '')) || coalesce($4::jsonb, '{}'::jsonb)
     )
     returning id`,
    [
      input.id ?? null,
      input.email,
      input.fullName,
      input.partnerSignup
        ? JSON.stringify({
            hamlet_partner_signup: true,
            hamlet_partner_role: input.partnerSignup.role ?? 'property_owner',
            hamlet_partner_company: input.partnerSignup.company ?? input.fullName,
            phone: input.partnerSignup.phone,
          })
        : null,
    ],
  );
  const userId = rows[0].id;

  if (input.role && input.role !== 'guest') {
    await db.query(
      `update public.profiles set role = $2 where id = $1::uuid`,
      [userId, input.role],
    );

    // Legacy partner fixtures represent an already-onboarded partner account.
    // Keep test fixtures aligned with the membership entitlement introduced by
    // the partner-network model instead of relying on profiles.role alone.
    if (input.role === 'partner') {
      const partnerCompany = input.fullName?.trim();
      await db.query(
        `insert into public.partner_network_memberships (
           user_id, primary_role, company, phone, status
         )
         values ($1::uuid, 'property_owner', $2, '+2348000000000', 'active')
         on conflict (user_id) do nothing`,
        [userId, partnerCompany && partnerCompany.length >= 2 ? partnerCompany : 'Test Partner'],
      );
    }
  }

  return userId;
}

/**
 * Executes a callback inside a PostgREST-like authenticated transaction with
 * `ROLE authenticated` and `auth.uid() = userId`.
 */
export async function asUser<T>(
  db: PGlite,
  userId: string,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async tx => {
    const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
    await tx.query(
      `select
         set_config('request.jwt.claims', $1, true),
         set_config('request.jwt.claim.sub', $2, true),
         set_config('request.jwt.claim.role', 'authenticated', true)`,
      [claims, userId],
    );
    await tx.exec('set local role authenticated');
    return fn(tx);
  });
}

/**
 * Seeds rows as the database owner (grants and RLS do not apply) while `auth.uid()` still resolves
 * to `userId`, so triggers such as the property-submitter access grant behave as they do for a real
 * session. Use it for fixtures the app creates through SECURITY DEFINER RPCs, never to test what an
 * API role can do.
 */
export async function asFixtureOwner<T>(
  db: PGlite,
  userId: string,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async tx => {
    const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
    await tx.query(
      `select
         set_config('request.jwt.claims', $1, true),
         set_config('request.jwt.claim.sub', $2, true),
         set_config('request.jwt.claim.role', 'authenticated', true)`,
      [claims, userId],
    );
    return fn(tx);
  });
}

/**
 * Executes a callback with `ROLE authenticated` without a JWT `sub` claim
 * (`auth.uid()` resolves to `null`).
 */
export async function asAuthenticatedWithoutUid<T>(
  db: PGlite,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async tx => {
    await tx.exec(`
      select
        set_config('request.jwt.claims', '{"role":"authenticated"}', true),
        set_config('request.jwt.claim.sub', '', true),
        set_config('request.jwt.claim.role', 'authenticated', true);
      set local role authenticated;
    `);
    return fn(tx);
  });
}

/**
 * Executes a callback inside a PostgREST-like anonymous transaction (`ROLE anon`).
 */
export async function asAnon<T>(
  db: PGlite,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async tx => {
    await tx.exec(`
      select
        set_config('request.jwt.claims', '{"role":"anon"}', true),
        set_config('request.jwt.claim.sub', '', true),
        set_config('request.jwt.claim.role', 'anon', true);
      set local role anon;
    `);
    return fn(tx);
  });
}

/**
 * Executes a callback inside a server-side `service_role` transaction (used by
 * verified Edge Function webhook handlers, never exposed to browser clients).
 */
export async function asServiceRole<T>(
  db: PGlite,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async tx => {
    await tx.exec(`
      select
        set_config('request.jwt.claims', '{"role":"service_role"}', true),
        set_config('request.jwt.claim.sub', '', true),
        set_config('request.jwt.claim.role', 'service_role', true);
      set local role service_role;
    `);
    return fn(tx);
  });
}
