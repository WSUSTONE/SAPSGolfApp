import { useState, useEffect } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

// Define a simpler, local interface for what the UI actually needs.
// This avoids trying to force the view data into the more complex `TeamWithPlayers` type.
export interface DisplayTeam {
  id: string;
  name: string;
  team_players: Array<{
    id: string;
    player_id: string;
    player_name: string;
    player_index: number;
    position: number;
  }>;
}

// Note: transformViewToDisplayTeams function removed as we now use direct table queries

export const useTeams = (seasonId?: string) => {
  const supabase = useSupabase();
  const log = useDebugLogger('teams', 'useTeams');
  const [teams, setTeams] = useState<DisplayTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchTeams = async () => {
      setLoading(true);
      setError(null);

      try {
        // Don't fetch if no seasonId is provided
        if (!seasonId) {
          setTeams([]);
          setLoading(false);
          return;
        }

        // Build the query with season filtering
        const query = supabase
          .from('teams')
          .select(`
            id,
            name,
            season_id,
            team_players (
              id,
              player_id,
              position,
              players (
                name,
                index
              )
            )
          `)
          .eq('season_id', seasonId);

        const { data, error } = await query;

        if (error) throw error;

        const assignedByTeam = new Map<string, Array<{
          player_id: string;
          player_name: string;
          player_index: number;
          position: number;
        }>>();

        const { data: latestDrafts, error: latestDraftError } = await supabase
          .from('drafts')
          .select('id')
          .eq('season_id', seasonId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(1);

        if (latestDraftError) throw latestDraftError;

        const latestDraftId = latestDrafts && latestDrafts.length > 0 ? latestDrafts[0].id : null;

        if (latestDraftId) {
          const { data: assignedPicks, error: assignedPicksError } = await supabase
            .from('draft_picks')
            .select(`
              team_id,
              player_id,
              position_bucket,
              players (
                name,
                index
              )
            `)
            .eq('draft_id', latestDraftId)
            .not('team_id', 'is', null)
            .order('position_bucket', { ascending: true });

          if (assignedPicksError) throw assignedPicksError;

          (assignedPicks || []).forEach((pick: any) => {
            const teamId = pick.team_id as string | null;
            const playerId = pick.player_id as string | null;
            if (!teamId || !playerId) return;

            const entry = {
              player_id: playerId,
              player_name: pick.players?.name || 'Unknown',
              player_index: pick.players?.index || 0,
              position: pick.position_bucket || 0,
            };

            if (!assignedByTeam.has(teamId)) {
              assignedByTeam.set(teamId, []);
            }
            assignedByTeam.get(teamId)!.push(entry);
          });
        }

        // Transform the data to match DisplayTeam format.
        // Prefer assigned draft picks when available because team_players can be stale/incomplete
        // immediately after draft finalization.
        const transformedTeams: DisplayTeam[] = (data || []).map(team => {
          const assignedRoster = assignedByTeam.get(team.id) || [];
          const tableRoster = (team.team_players || []).map(tp => ({
            id: tp.id,
            player_id: tp.player_id,
            player_name: tp.players?.name || 'Unknown',
            player_index: tp.players?.index || 0,
            position: tp.position,
          }));

          const useAssignedRoster = assignedRoster.length > 0;
          const roster = useAssignedRoster
            ? assignedRoster.map((tp, idx) => ({
                id: `draft-pick-${team.id}-${idx}`,
                player_id: tp.player_id,
                player_name: tp.player_name,
                player_index: tp.player_index,
                position: tp.position,
              }))
            : tableRoster;

          let displayTeamName = team.name;
          if ((team.name || '').trim().toLowerCase() === 'captain tbd' && assignedRoster.length > 0) {
            const captain = assignedRoster.find((p) => p.position === 1);
            if (captain?.player_name) {
              const nameParts = captain.player_name.trim().split(/\s+/);
              const captainLastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : captain.player_name;
              displayTeamName = captainLastName;
            }
          }

          return {
            id: team.id,
            name: displayTeamName,
            team_players: roster,
          };
        });

        // If a draft exists and has assigned picks, only show teams participating in that draft.
        // This avoids showing historical/placeholder season teams (e.g., many "Captain TBD" rows).
        const hasAssignedDraftTeams = assignedByTeam.size > 0;
        const filteredTeams = hasAssignedDraftTeams
          ? transformedTeams.filter((team) => assignedByTeam.has(team.id))
          : transformedTeams;

        setTeams(filteredTeams);

      } catch (err) {
        log('Error fetching teams:', err);
        setError(err instanceof Error ? err : new Error('Failed to fetch teams'));
      } finally {
        setLoading(false);
      }
    };

    fetchTeams();
  }, [supabase, seasonId]);

  return { teams, loading, error };
};
