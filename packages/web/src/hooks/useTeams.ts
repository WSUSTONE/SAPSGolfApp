import { useState, useEffect } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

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
        if (!seasonId) {
          setTeams([]);
          setLoading(false);
          return;
        }

        const { data, error } = await supabase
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

        if (error) throw error;

        const transformedTeams: DisplayTeam[] = (data || []).map(team => ({
          id: team.id,
          name: team.name,
          team_players: (team.team_players || [])
            .map((tp: any) => ({
              id: tp.id,
              player_id: tp.player_id,
              player_name: tp.players?.name || 'Unknown',
              player_index: tp.players?.index || 0,
              position: tp.position,
            }))
            .sort((a: any, b: any) => a.position - b.position),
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
