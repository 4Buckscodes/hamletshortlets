-- PROPOSAL ONLY — NOT A DEPLOYABLE MIGRATION.
--
-- This is the corrected, isolated-test version of the public view / RPC / pg_net ACL proposal
-- discussed for PR #263. It is intentionally outside supabase/migrations. Do not execute against
-- production. It preserves an already-reviewed explicit view projection, guards the optional
-- pg_net schema, and grants the dedicated NOLOGIN view owner only the base columns used by that
-- projection. A read-only production snapshot on 2026-10-23 found the current view owned by
-- postgres and containing to_jsonb(p.*); the guard below will intentionally abort there. Reconcile
-- the view/migration history before using this proposal.
-- Production execution remains blocked on migration reconciliation, owner approval, and a tested
-- rollback / restore plan.

BEGIN;

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hamlet_public_view_owner') THEN
    CREATE ROLE hamlet_public_view_owner NOLOGIN NOINHERIT NOBYPASSRLS;
  END IF;
END
$roles$;

ALTER ROLE hamlet_public_view_owner NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO hamlet_public_view_owner;
GRANT CREATE ON SCHEMA public TO hamlet_public_view_owner;

-- Abort rather than applying column-only grants to a view that serializes a whole row.
DO $view_projection$
DECLARE
  definition text;
BEGIN
  IF to_regclass('public.public_properties') IS NULL THEN
    RAISE EXCEPTION 'Expected public.public_properties view was not found.';
  END IF;

  SELECT pg_get_viewdef('public.public_properties'::regclass, true) INTO definition;
  IF definition ~ '[[:alnum:]_]+[[:space:]]*[.][[:space:]]*[*]' THEN
    RAISE EXCEPTION 'public.public_properties uses a whole-row projection; review and replace it with an explicit allowlist before applying this proposal.';
  END IF;
END
$view_projection$;

-- Match the reviewed explicit projection in 20261212150000_harden_public_properties_view_owner.sql.
-- Do not grant whole-row SELECT: newly added columns must not become readable to the view owner
-- without an explicit review. RLS further limits these columns to approved properties.
GRANT SELECT (
  id, title, property_type, area, public_address, nightly_rate, cleaning_fee,
  mandatory_charges, refundable_deposit, bedrooms, bathrooms, capacity, bed_setup,
  amenities, image_urls, house_rules, status, verification, trust_label,
  city, public_location_summary, public_landmarks, location_accuracy, wayfinder_status,
  first_available_date, availability_confirmation_status, created_at, updated_at,
  tour_video_provider, tour_video_id, slug
) ON TABLE public.properties TO hamlet_public_view_owner;

DROP POLICY IF EXISTS "HAMLET public view owner reads approved properties" ON public.properties;
CREATE POLICY "HAMLET public view owner reads approved properties"
  ON public.properties
  FOR SELECT
  TO hamlet_public_view_owner
  USING (status = 'approved');

-- Transfer only ownership; do not replace or widen the existing public_properties projection.
-- Temporary membership and CREATE are required by PostgreSQL's ALTER VIEW OWNER checks.
GRANT hamlet_public_view_owner TO postgres;
ALTER VIEW public.public_properties OWNER TO hamlet_public_view_owner;
REVOKE hamlet_public_view_owner FROM postgres;
REVOKE CREATE ON SCHEMA public FROM hamlet_public_view_owner;
GRANT SELECT ON public.public_properties TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can read approved property listings" ON public.properties;

-- Retain the intentionally public RPC surface explicitly without a broad PUBLIC EXECUTE grant.
REVOKE EXECUTE ON FUNCTION public.get_public_property_calendar(text[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_unavailable_property_ids(date, date) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.record_share_link_visit(text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.resolve_referral_code(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.submit_property_enquiry(text, text, text, text, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_public_property_calendar(text[]) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_unavailable_property_ids(date, date) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_share_link_visit(text, text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_referral_code(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_property_enquiry(text, text, text, text, text, text, text) TO anon, authenticated, service_role;

-- pg_net is optional in isolated/local environments. Scope the guard to this ACL block so a
-- missing extension is a no-op while unrelated migration errors still fail the transaction.
-- Existing HAMLET pg_cron jobs execute net.http_post as postgres. Revoke direct and inherited
-- API/service-role grants, then preserve only the cron principal on the exact function signature.
-- No broad exception handler is used: an unrelated ACL/schema failure must abort the proposal.
DO $net$
BEGIN
  IF to_regnamespace('net') IS NOT NULL THEN
    EXECUTE 'REVOKE USAGE ON SCHEMA net FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin';
    EXECUTE 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin';

    IF to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL THEN
      EXECUTE 'GRANT USAGE ON SCHEMA net TO postgres';
      EXECUTE 'GRANT EXECUTE ON FUNCTION net.http_post(text,jsonb,jsonb,jsonb,integer) TO postgres';
    END IF;
  END IF;
END
$net$;

-- Prevent broad default EXECUTE grants for functions created by either migration owner.
-- PostgreSQL's built-in PUBLIC default is revoked globally. Production also has per-schema
-- public defaults for API roles, so clear those separately; existing RPC grants are unchanged.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin;

-- pg_net functions are owned by supabase_admin. Future extension functions retain the same
-- least-privilege cron path (postgres only), with no PUBLIC/API/service-role default grants.
DO $net_defaults$
BEGIN
  IF to_regnamespace('net') IS NOT NULL THEN
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA net REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role, supabase_functions_admin';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA net GRANT EXECUTE ON FUNCTIONS TO postgres';
  END IF;
END
$net_defaults$;

COMMIT;
