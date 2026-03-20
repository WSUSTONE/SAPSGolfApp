-- =============================================================================
-- Fix function name conflict for populate_player_matches_for_match
-- This drops all overloaded versions explicitly to resolve the conflict
-- =============================================================================

-- Drop all overloaded versions of populate_player_matches_for_match
-- We need to specify each signature to drop them individually
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match(uuid, time) CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_match(uuid, time, integer) CASCADE;

-- Drop all overloaded versions of populate_player_matches_for_week
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(uuid, integer) CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(uuid, integer, time) CASCADE;
DROP FUNCTION IF EXISTS public.populate_player_matches_for_week(uuid, integer, time, integer) CASCADE;

-- Now we have a clean slate for the new function signatures
-- Note: Run this first, then run the main migration file
