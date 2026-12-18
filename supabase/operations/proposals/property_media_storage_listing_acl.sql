-- PROPOSAL ONLY — NOT A DEPLOYABLE MIGRATION.
--
-- Restrict Storage catalogue listing for the public property-media bucket. Public-object URL reads
-- remain governed by the bucket's existing public flag; this policy is about listing object paths.
-- Do not execute against production until Storage upload/list/delete flows have been rehearsed in an
-- isolated Supabase project and the migration-history drift is resolved.

BEGIN;

DROP POLICY IF EXISTS "Public can view property media" ON storage.objects;
DROP POLICY IF EXISTS "Property media listing by uploader or admin" ON storage.objects;

CREATE POLICY "Property media listing by uploader or admin"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'property-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.has_role('admin')
    )
  );

COMMIT;
