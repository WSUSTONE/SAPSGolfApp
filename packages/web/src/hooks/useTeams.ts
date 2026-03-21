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

        // Transform the data to match DisplayTeam format
        const transformedTeams: DisplayTeam[] = (data || []).map(team => ({
          id: team.id,
          name: team.name,
          team_players: (team.team_players || []).length > 0
            ? (team.team_players || []).map(tp => ({
              id: tp.id,
              player_id: tp.player_id,
              player_name: tp.players?.name || 'Unknown',
              player_index: tp.players?.index || 0,
              position: tp.position,
            }))
            : (assignedByTeam.get(team.id) || []).map((tp, idx) => ({
              id: `draft-pick-${team.id}-${idx}`,
              player_id: tp.player_id,
              player_name: tp.player_name,
              player_index: tp.player_index,
              position: tp.position,
            }))
        }));

        setTeams(transformedTeams);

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
