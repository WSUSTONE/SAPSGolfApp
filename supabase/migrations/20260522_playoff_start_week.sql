-- =============================================================================
-- Add playoff_start_week to seasons.
-- Weeks >= playoff_start_week are excluded from both half-season standings.
-- first_half:  week_number <= split_week_number - 1  (weeks 1-8)
-- second_half: week_number >= split_week_number
--              AND week_number < playoff_start_week   (weeks 9-15)
-- playoff:     week_number >= playoff_start_week      (weeks 16-17, not in standings)
-- =============================================================================

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS playoff_start_week integer DEFAULT NULL;

COMMENT ON COLUMN public.seasons.playoff_start_week IS
'First week number considered a playoff week. Weeks >= this value are excluded from both half-season standings. NULL means no playoff weeks.';

-- Set for the active 2026 season
UPDATE public.seasons
SET playoff_start_week = 16
WHERE is_active = true;
