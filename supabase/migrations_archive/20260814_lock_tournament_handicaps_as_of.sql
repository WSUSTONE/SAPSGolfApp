-- Admin RPC: lock_tournament_handicaps_as_of(p_tournament_id, p_week_number)
--
-- For every active player in the tournament, reads their computed index from
-- player_index_history for the given week (the same data that drives the
-- index graph), then stamps it into tournament_players.index_override.
--
-- Falls back to compute_player_combined_index_as_of if no history row exists
-- for that player/week (e.g. a new player with no prior scores).
--
-- Use case: week 17 ended Aug 3. Test scores entered for Thursday/Saturday
-- rounds inflated or zeroed some players' live index. Running this with
-- p_week_number = 17 restores the clean pre-tournament indexes for the event.
--
-- Re-runnable: calling again with a different week number overwrites.

CREATE OR REPLACE FUNCTION public.lock_tournament_handicaps_as_of(
  p_tournament_id uuid,
  p_week_number   integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin   boolean;
  v_season_id  uuid;
  v_week_date  date;
  rec          record;
  v_index      numeric;
  v_source     text;
  v_updated    integer := 0;
  v_skipped    integer := 0;
  v_results    jsonb   := '[]'::jsonb;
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

  -- Resolve season from tournament
  SELECT t.season_id INTO v_season_id
    FROM public.tournaments t
   WHERE t.id = p_tournament_id;

  IF v_season_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Tournament not found or has no season');
  END IF;

  -- Get the match date for this week (to use as fallback as-of date)
  SELECT MAX(m.date) INTO v_week_date
    FROM public.matches m
   WHERE m.season_id   = v_season_id
     AND m.week_number = p_week_number;

  FOR rec IN
    SELECT tp.id AS tp_id, tp.player_id, p.name AS player_name
      FROM public.tournament_players tp
      JOIN public.players p ON p.id = tp.player_id
     WHERE tp.tournament_id = p_tournament_id
       AND tp.is_active = true
     ORDER BY p.name
  LOOP
    v_index  := NULL;
    v_source := NULL;

    -- Primary: read from the index history table (same as the index graph)
    SELECT pih.index_value INTO v_index
      FROM public.player_index_history pih
     WHERE pih.player_id   = rec.player_id
       AND pih.season_id   = v_season_id
       AND pih.week_number = p_week_number;

    IF v_index IS NOT NULL THEN
      v_source := 'history_week_' || p_week_number;
    ELSIF v_week_date IS NOT NULL THEN
      -- Fallback: recompute as-of the week's match date
      v_index  := public.compute_player_combined_index_as_of(rec.player_id, v_season_id, v_week_date);
      v_source := 'computed_as_of_' || v_week_date::text;
    END IF;

    IF v_index IS NOT NULL THEN
      UPDATE public.tournament_players
         SET index_override = v_index,
             updated_at     = NOW()
       WHERE id = rec.tp_id;

      v_updated := v_updated + 1;
    ELSE
      v_skipped := v_skipped + 1;
    END IF;

    v_results := v_results || jsonb_build_object(
      'player_id',   rec.player_id,
      'player_name', rec.player_name,
      'index',       v_index,
      'source',      v_source,
      'locked',      v_index IS NOT NULL
    );
  END LOOP;

  RETURN jsonb_build_object(
    'week_number', p_week_number,
    'week_date',   v_week_date,
    'updated',     v_updated,
    'skipped',     v_skipped,
    'players',     v_results
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.lock_tournament_handicaps_as_of(uuid, integer) TO authenticated;
