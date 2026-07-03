-- Add profile_photo_url column to players table
-- This allows players to have a profile photo stored in Supabase Storage

ALTER TABLE public.players
ADD COLUMN IF NOT EXISTS profile_photo_url text;

-- Add comment to document the column
COMMENT ON COLUMN public.players.profile_photo_url IS 'URL to the player profile photo stored in Supabase Storage (profile-photos bucket)';

-- Image Transformation Notes:
-- Supabase Storage supports on-the-fly image transformation via CDN query params:
-- Example: https://xxx.supabase.co/storage/v1/object/public/profile-photos/{player_id}.jpg?width=200&height=200&resize=cover
-- - resize=cover: centers and crops to fit dimensions
-- - width/height: limits output size
-- - quality: compresses (e.g., quality=80)
-- Use transformed URLs for consistent profile avatars across web and mobile
