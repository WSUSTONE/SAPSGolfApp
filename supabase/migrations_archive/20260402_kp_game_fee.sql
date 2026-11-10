-- Add separate KP game entry fee to seasons.
-- pot_game_fee covers pot game enrollment ($100).
-- kp_game_fee covers KP (Closest to Pin) game enrollment ($20).
-- A player in both owes pot_game_fee + kp_game_fee.

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS kp_game_fee numeric(10,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.seasons.kp_game_fee IS 'Entry fee for the KP (Closest to Pin) game per player for this season';
