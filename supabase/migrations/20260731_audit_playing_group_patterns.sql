-- =============================================================================
-- audit_playing_group_patterns
--
-- Compares the playing-group foursomes between two rounds of a tournament and
-- reports exact 4-player repeats and any 2-player pairs that show up together
-- in both rounds.
--
-- Returns a jsonb of the form:
--   {
--     "exact_repeats": [
--       { "round_a_group_id": "...", "round_b_group_id": "...",
--         "player_ids": [...], "player_names": [...] }
--     ],
--     "repeated_pairs": [
--       { "player_id_1": "...", "player_name_1": "...",
--         "player_id_2": "...", "player_name_2": "..." }
--     ],
--     "repeated_pair_count": N
--   }
-- =============================================================================

CREATE OR REPLACE FUNCTION public.audit_playing_group_patterns(
  p_tournament_id uuid,
  p_round_a_id    uuid,
  p_round_b_id    uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  WITH round_a_groups AS (
    SELECT g.id AS group_id,
           array_agg(p.id ORDER BY p.name) AS player_ids,
           array_agg(p.name ORDER BY p.name) AS player_names
      FROM public.tournament_playing_groups g
      JOIN public.tournament_playing_group_players gp ON gp.group_id = g.id
      JOIN public.players p ON p.id = gp.player_id
     WHERE g.tournament_id = p_tournament_id
       AND g.round_id = p_round_a_id
     GROUP BY g.id
  ),
  round_b_groups AS (
    SELECT g.id AS group_id,
           array_agg(p.id ORDER BY p.name) AS player_ids,
           array_agg(p.name ORDER BY p.name) AS player_names
      FROM public.tournament_playing_groups g
      JOIN public.tournament_playing_group_players gp ON gp.group_id = g.id
      JOIN public.players p ON p.id = gp.player_id
     WHERE g.tournament_id = p_tournament_id
       AND g.round_id = p_round_b_id
     GROUP BY g.id
  ),
  exact_repeats AS (
    SELECT a.group_id AS round_a_group_id,
           b.group_id AS round_b_group_id,
           a.player_ids,
           a.player_names
      FROM round_a_groups a
      JOIN round_b_groups b ON b.player_ids = a.player_ids
  ),
  round_a_pairs AS (
    SELECT DISTINCT
           LEAST(p1.id, p2.id) AS player_id_1,
           GREATEST(p1.id, p2.id) AS player_id_2
      FROM public.tournament_playing_groups g
      JOIN public.tournament_playing_group_players gp1 ON gp1.group_id = g.id
      JOIN public.tournament_playing_group_players gp2 ON gp2.group_id = g.id
      JOIN public.players p1 ON p1.id = gp1.player_id
      JOIN public.players p2 ON p2.id = gp2.player_id
     WHERE g.tournament_id = p_tournament_id
       AND g.round_id = p_round_a_id
       AND p1.id < p2.id
  ),
  round_b_pairs AS (
    SELECT DISTINCT
           LEAST(p1.id, p2.id) AS player_id_1,
           GREATEST(p1.id, p2.id) AS player_id_2
      FROM public.tournament_playing_groups g
      JOIN public.tournament_playing_group_players gp1 ON gp1.group_id = g.id
      JOIN public.tournament_playing_group_players gp2 ON gp2.group_id = g.id
      JOIN public.players p1 ON p1.id = gp1.player_id
      JOIN public.players p2 ON p2.id = gp2.player_id
     WHERE g.tournament_id = p_tournament_id
       AND g.round_id = p_round_b_id
       AND p1.id < p2.id
  ),
  repeated_pairs AS (
    SELECT a.player_id_1,
           a.player_id_2,
           p1.name AS player_name_1,
           p2.name AS player_name_2
      FROM round_a_pairs a
      JOIN round_b_pairs b
        ON b.player_id_1 = a.player_id_1
       AND b.player_id_2 = a.player_id_2
      JOIN public.players p1 ON p1.id = a.player_id_1
      JOIN public.players p2 ON p2.id = a.player_id_2
  )
  SELECT jsonb_build_object(
    'exact_repeats', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'round_a_group_id', e.round_a_group_id,
        'round_b_group_id', e.round_b_group_id,
        'player_ids',       e.player_ids,
        'player_names',     e.player_names
      ))
      FROM exact_repeats e
    ), '[]'::jsonb),
    'repeated_pairs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'player_id_1',     rp.player_id_1,
        'player_name_1',   rp.player_name_1,
        'player_id_2',     rp.player_id_2,
        'player_name_2',   rp.player_name_2
      ) ORDER BY rp.player_name_1, rp.player_name_2)
      FROM repeated_pairs rp
    ), '[]'::jsonb),
    'repeated_pair_count', (SELECT COUNT(*)::integer FROM repeated_pairs)
  ) INTO v_result;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.audit_playing_group_patterns(uuid, uuid, uuid) TO authenticated;
