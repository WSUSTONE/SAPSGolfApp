-- RLS policies for profile-photos storage bucket
-- This migration assumes the bucket "profile-photos" has been created in Supabase Storage
-- Run this after creating the bucket via Supabase Dashboard or API

-- Constrain uploads at the Storage layer (RLS can't see file size/content-type,
-- only the object's path/metadata after the fact) -- 2MB max, images only.
UPDATE storage.buckets
   SET file_size_limit    = 2097152, -- 2MB, in bytes
       allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
 WHERE id = 'profile-photos';

-- Note: storage.objects already has RLS enabled by default in Supabase, and
-- the SQL editor's role doesn't own that table, so don't re-run
-- ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY here -- it fails with
-- "must be owner of table objects" even though it'd be a no-op anyway.

-- Path convention (see 20260701_add_player_profile_photo.sql): objects are stored
-- flat as profile-photos/{player_id}.{ext} -- there is no subfolder, so
-- storage.foldername(name) is always empty here and can't identify the owner.
-- Extract the player_id from the filename instead, then resolve the calling
-- user's own player_id via player_auth_mappings (auth.uid() is the Supabase
-- auth user id, not the player id -- this codebase always joins through
-- player_auth_mappings to go from one to the other). Wrapped in a function
-- with exception handling so a malformed/non-uuid object name in this bucket
-- can't blow up policy evaluation for unrelated rows -- it just fails the
-- ownership check.
CREATE OR REPLACE FUNCTION public.storage_profile_photo_player_id(p_object_name text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN split_part(p_object_name, '.', 1)::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.storage_profile_photo_player_id(text) TO authenticated;

-- Policy: Authenticated users can read any profile photo
DROP POLICY IF EXISTS "Profile photos are publicly readable" ON storage.objects;
CREATE POLICY "Profile photos are publicly readable"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'profile-photos');

-- Policy: Users can only upload to their own profile photo path
-- Path pattern: /profile-photos/{player_id}.{ext}
DROP POLICY IF EXISTS "Users can upload their own profile photo" ON storage.objects;
CREATE POLICY "Users can upload their own profile photo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'profile-photos'
  AND EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND pam.player_id    = public.storage_profile_photo_player_id(name)
  )
);

-- Policy: Users can only update their own profile photo
DROP POLICY IF EXISTS "Users can update their own profile photo" ON storage.objects;
CREATE POLICY "Users can update their own profile photo"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND pam.player_id    = public.storage_profile_photo_player_id(name)
  )
)
WITH CHECK (
  bucket_id = 'profile-photos'
  AND EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND pam.player_id    = public.storage_profile_photo_player_id(name)
  )
);

-- Policy: Users can delete their own profile photo
DROP POLICY IF EXISTS "Users can delete their own profile photo" ON storage.objects;
CREATE POLICY "Users can delete their own profile photo"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND pam.player_id    = public.storage_profile_photo_player_id(name)
  )
);

