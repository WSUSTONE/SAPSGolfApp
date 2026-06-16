-- Migration: Add split half absence columns to player_season_recap
-- This allows historical seasons to show first/second half absences

ALTER TABLE public.player_season_recap
ADD COLUMN IF NOT EXISTS first_half_absences integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS second_half_absences integer DEFAULT 0;

-- Update the refresh function to calculate these fields
-- First check if the refresh function exists and needs updating

-- Add comments for documentation
COMMENT ON COLUMN public.player_season_recap.first_half_absences IS 'Number of absences in first half of split season';
COMMENT ON COLUMN public.player_season_recap.second_half_absences IS 'Number of absences in second half of split season';
