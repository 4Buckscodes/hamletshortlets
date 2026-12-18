-- Reconcile production security posture using the live public_properties view shape.
-- Location fields are projected through to_jsonb(properties.*), not physical columns.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hamlet_public_view_owner') THEN
    CREATE ROLE hamlet_public_view_owner NOLOGIN NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

ALTER ROLE hamlet_public_view_owner NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO hamlet_public_view_owner;
GRANT CREATE ON SCHEMA public TO hamlet_public_view_owner;

-- Rebuild the public projection using only columns that exist in production.
-- Optional location fields are typed NULLs until the matching columns are deployed.
GRANT SELECT (
  id, title, property_type, area, public_address, nightly_rate, cleaning_fee,
  mandatory_charges, refundable_deposit, bedrooms, bathrooms, capacity, bed_setup,
  amenities, image_urls, house_rules, status, verification, trust_label,
  first_available_date, availability_confirmation_status, created_at, updated_at,
  tour_video_provider, tour_video_id, slug
) ON TABLE public.properties TO hamlet_public_view_owner;

-- The preceding hardening migration creates the view and transfers its owner.
-- Do not CREATE OR REPLACE it here: once owned by the dedicated role, postgres
-- is intentionally no longer allowed to replace it.


DROP POLICY IF EXISTS "HAMLET public view owner reads approved properties" ON public.properties;
CREATE POLICY "HAMLET public view owner reads approved properties"
  ON public.properties
  FOR SELECT
  TO hamlet_public_view_owner
  USING (status = 'approved');

-- Preserve the existing view definition and output contract. Earlier migration history may
-- already have transferred ownership, so only transfer when the current migration role owns it.
DO $$
DECLARE
  current_view_owner name;
BEGIN
  SELECT pg_get_userbyid(c.relowner)::name
    INTO current_view_owner
  FROM pg_class c
  WHERE c.oid = 'public.public_properties'::regclass;

  IF current_view_owner = 'hamlet_public_view_owner' THEN
    NULL; -- already hardened
  ELSIF current_view_owner = current_user THEN
    GRANT hamlet_public_view_owner TO CURRENT_USER;
    ALTER VIEW public.public_properties OWNER TO hamlet_public_view_owner;
    REVOKE hamlet_public_view_owner FROM CURRENT_USER;
  ELSE
    RAISE NOTICE 'Skipping public_properties ownership transfer: migration role % does not own view (owner is %)',
      current_user, current_view_owner;
  END IF;
END
$$;
REVOKE CREATE ON SCHEMA public FROM hamlet_public_view_owner;
GRANT SELECT ON public.public_properties TO anon, authenticated;

-- These RPCs are intentionally callable by guests or signed-in users. Remove the implicit
-- PUBLIC grant and retain explicit grants only for the intended API roles.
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

-- net is an internal HTTP extension schema. It is absent in lightweight PGlite tests,
-- so apply these restrictions only where the extension schema is installed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'net') THEN
    REVOKE ALL ON SCHEMA net FROM PUBLIC, anon, authenticated;
    GRANT USAGE ON SCHEMA net TO postgres, supabase_admin, supabase_functions_admin, service_role;
    REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA net TO postgres, supabase_functions_admin, service_role;
  END IF;
END
$$;

-- Prevent future functions created by either production migration owner from inheriting
-- broad API-role EXECUTE grants. Existing application RPC grants are left untouched.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
