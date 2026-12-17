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

-- The view owner can read only the base columns referenced by public_properties.
GRANT SELECT (
  id, title, property_type, area, public_address, nightly_rate, mandatory_charges,
  cleaning_fee, refundable_deposit, bedrooms, bathrooms, capacity, bed_setup,
  amenities, image_urls, house_rules, status, verification, trust_label,
  first_available_date, availability_confirmation_status, created_at, updated_at,
  tour_video_provider, tour_video_id, slug
) ON TABLE public.properties TO hamlet_public_view_owner;

DROP POLICY IF EXISTS "HAMLET public view owner reads approved properties" ON public.properties;
CREATE POLICY "HAMLET public view owner reads approved properties"
  ON public.properties
  FOR SELECT
  TO hamlet_public_view_owner
  USING (status = 'approved');

-- Preserve the existing view definition and output contract; change only its execution owner.
ALTER VIEW public.public_properties OWNER TO hamlet_public_view_owner;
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

-- net is an internal HTTP extension schema. API roles do not need direct schema access.
REVOKE ALL ON SCHEMA net FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA net TO postgres, supabase_admin, supabase_functions_admin, service_role;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA net TO postgres, supabase_functions_admin, service_role;

-- Prevent future functions created by either production migration owner from inheriting
-- broad API-role EXECUTE grants. Existing application RPC grants are left untouched.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
