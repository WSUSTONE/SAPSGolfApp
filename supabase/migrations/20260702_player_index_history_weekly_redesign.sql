-- =============================================================================
-- Redesign player_index_history from "one row = season start" to "one row per
-- (player, season, week)" so week-to-week index changes are trackable and a
-- missing row means there was no calculable index that week (a gap, not a
-- zero). The season-level starting_index / ending_index now live on
-- player_season_recap instead (it already has exactly those two columns,
-- correctly scoped per-season -- unlike players.index, which spans all
-- seasons). Seeding player_season_recap.starting_index is a separate,
-- follow-up migration pending confirmation that finalize_season_recap won't
-- collide with a pre-existing row at season end.
-- =============================================================================


-- ── 1. Clear the old single-row-per-season data ──────────────────────────────
-- These rows used the retired "one row = season start" model. Nothing else
-- reads this table besides the Index History leaderboard page, which is
-- stale/needs its own redesign to match the new per-week shape (flagged
-- separately -- not fixed in this migration).
DELETE FROM public.player_index_history;


-- ── 2. Schema: add week_number, widen uniqueness to (player, season, week) ───

ALTER TABLE public.player_index_history
  ADD COLUMN IF NOT EXISTS week_number integer;

-- Safe to make NOT NULL now that step 1 cleared every existing row.
ALTER TABLE public.player_index_history
  ALTER COLUMN week_number SET NOT NULL;

DROP INDEX IF EXISTS public.idx_player_index_history_player_season;

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_index_history_player_season_week
  ON public.player_index_history(player_id, season_id, week_number);

COMMENT ON COLUMN public.player_index_history.week_number IS
  'League week number (matches.week_number) this snapshot was calculated as '
  'of. A missing (player, season, week) row means there was no calculable '
  'index for that player that week -- treat as a gap, not a zero.';


-- ── 3. record_player_starting_index retired ──────────────────────────────────
-- Superseded: the single "starting index" concept now belongs on
-- player_season_recap.starting_index, not player_index_history (which is
-- purely weekly now). Dropped rather than left dangling against a table
-- whose unique-constraint shape it no longer matches.

DROP FUNCTION IF EXISTS public.record_player_starting_index(uuid, uuid, text);


-- ── 4. admin_backfill_player_index_history ───────────────────────────────────
-- One-time-ish admin operation. For every player rostered in the season
-- (player_season_statistics) and every week that actually has matches
-- (weeks with zero match rows -- e.g. a holiday bye week -- are naturally
-- skipped since they never enter the loop), calculates that player's
-- combined index as of that week's match date via the existing _as_of
-- function chain and writes a row only when a real value comes back.
-- Re-runnable: upserts on (player_id, season_id, week_number).

CREATE OR REPLACE FUNCTION public.admin_backfill_player_index_history(
  p_season_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin  boolean;
  v_player    RECORD;
  v_week      RECORD;
  v_value     numeric;
  v_written   integer := 0;
  v_skipped   integer := 0;
  v_players   integer := 0;
  v_weeks     integer := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT COUNT(DISTINCT pss.player_id) INTO v_players
    FROM public.player_season_statistics pss
   WHERE pss.season_id = p_season_id;

  SELECT COUNT(DISTINCT m.week_number) INTO v_weeks
    FROM public.matches m
   WHERE m.season_id = p_season_id;

  FOR v_player IN
    SELECT DISTINCT pss.player_id
      FROM public.player_season_statistics pss
     WHERE pss.season_id = p_season_id
  LOOP
    FOR v_week IN
      SELECT m.week_number AS week_number, MAX(m.date) AS week_date
        FROM public.matches m
       WHERE m.season_id = p_season_id
       GROUP BY m.week_number
       ORDER BY m.week_number
    LOOP
      v_value := public.compute_player_combined_index_as_of(v_player.player_id, p_season_id, v_week.week_date);

      IF v_value IS NULL THEN
        v_skipped := v_skipped + 1;
      ELSE
        INSERT INTO public.player_index_history (player_id, season_id, week_number, index_value, source)
        VALUES (v_player.player_id, p_season_id, v_week.week_number, v_value, 'admin_backfill')
        ON CONFLICT (player_id, season_id, week_number) DO UPDATE
          SET index_value = EXCLUDED.index_value,
              recorded_at = now();
        v_written := v_written + 1;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'success',             true,
    'players',             v_players,
    'weeks',               v_weeks,
    'rows_written',        v_written,
    'rows_skipped_no_data', v_skipped
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_backfill_player_index_history(uuid) TO authenticated;
