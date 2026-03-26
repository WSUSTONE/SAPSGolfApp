-- ============================================================================
-- Migration: Fix scramble import team identity collisions
-- ============================================================================
-- Prior implementations matched season teams to tournament teams by name.
-- If multiple teams share a name, players can be assigned to the wrong
-- tournament team. This migration maps by deterministic team order/position.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.import_season_teams_to_tournament(
  p_tournament_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id   uuid;
  v_latest_draft_id uuid;
  v_team        RECORD;
  v_member      RECORD;
  v_new_team_id uuid;
  v_existing_team_id uuid;
  v_existing_player_id uuid;
  v_team_order int := 0;
  v_teams_imported  int := 0;
  v_players_imported int := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Only admins can import season teams';
  END IF;

  SELECT season_id INTO v_season_id
    FROM public.tournaments
   WHERE id = p_tournament_id;

  IF v_season_id IS NULL THEN
    RAISE EXCEPTION 'Tournament not found or has no season';
  END IF;

  SELECT d.id INTO v_latest_draft_id
    FROM public.drafts d
   WHERE d.season_id = v_season_id
   ORDER BY d.created_at DESC, d.id DESC
   LIMIT 1;

  FOR v_team IN
    SELECT t.id, t.name
      FROM public.teams t
     WHERE t.season_id = v_season_id
     ORDER BY t.name, t.id
  LOOP
    v_team_order := v_team_order + 1;

    SELECT id INTO v_existing_team_id
      FROM public.tournament_teams
     WHERE tournament_id = p_tournament_id
       AND position = v_team_order
     LIMIT 1;

    IF v_existing_team_id IS NOT NULL THEN
      v_new_team_id := v_existing_team_id;

      UPDATE public.tournament_teams
         SET name = v_team.name,
             position = v_team_order,
             updated_at = now()
       WHERE id = v_existing_team_id;
    ELSE
      INSERT INTO public.tournament_teams (tournament_id, name, position)
      VALUES (p_tournament_id, v_team.name, v_team_order)
      RETURNING id INTO v_new_team_id;

      v_teams_imported := v_teams_imported + 1;
    END IF;

    FOR v_member IN
      WITH draft_roster AS (
        SELECT dp.player_id, dp.position_bucket AS position, p."index"
          FROM public.draft_picks dp
          JOIN public.players p ON p.id = dp.player_id
         WHERE v_latest_draft_id IS NOT NULL
           AND dp.draft_id = v_latest_draft_id
           AND dp.team_id = v_team.id
           AND dp.player_id IS NOT NULL
      )
      SELECT dr.player_id, dr.position, dr."index"
        FROM draft_roster dr
      UNION ALL
      SELECT tp.player_id, tp.position, p."index"
        FROM public.team_players tp
        JOIN public.players p ON p.id = tp.player_id
       WHERE tp.team_id = v_team.id
         AND NOT EXISTS (SELECT 1 FROM draft_roster)
      ORDER BY position
    LOOP
      SELECT id INTO v_existing_player_id
        FROM public.tournament_players
       WHERE tournament_id = p_tournament_id
         AND player_id = v_member.player_id
       LIMIT 1;

      IF v_existing_player_id IS NOT NULL THEN
        UPDATE public.tournament_players
           SET team_id = v_new_team_id,
               index_override = v_member."index",
               position = v_member.position,
               is_active = true,
               updated_at = now()
         WHERE id = v_existing_player_id;
      ELSE
        INSERT INTO public.tournament_players (
          tournament_id, player_id, team_id, index_override, position, is_active
        ) VALUES (
          p_tournament_id, v_member.player_id, v_new_team_id,
          v_member."index", v_member.position, true
        );
      END IF;

      v_players_imported := v_players_imported + 1;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'teams_imported', v_teams_imported,
    'players_imported', v_players_imported
  );
END;
$$;

COMMIT;
