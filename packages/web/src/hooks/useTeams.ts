import { useState, useEffect, useCallback } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

export interface DisplayTeam {
  id: string;
  name: string;
  season_id?: string;
  team_players: Array<{
    id: string;
    player_id: string;
    name: string;
    email: string;
    phone: string | null;
    index: number;
    date_of_birth: string | null;
    created_at: string | null;
    updated_at: string | null;
    year_joined: number | null;
    position: number;
  }>;
}

export const useTeams = (seasonId?: string) => {
  const supabase = useSupabase();
  const log = useDebugLogger('teams', 'useTeams');
  const [teams, setTeams] = useState<DisplayTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchTeams = useCallback(async () => {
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
              index,
              year_joined
            )
          )
        `)
        .eq('season_id', seasonId);

      if (error) throw error;

      const transformedTeams: DisplayTeam[] = (data || []).map(team => ({
        ...team,
        team_players: (team.team_players || [])
          .map((tp: any) => ({
            id: tp.id,
            player_id: tp.player_id,
            name: tp.players?.name || 'Unknown',
            email: tp.players?.email || '',
            phone: tp.players?.phone || null,
            index: tp.players?.index || 0,
            date_of_birth: tp.players?.date_of_birth || null,
            created_at: tp.players?.created_at || null,
            updated_at: tp.players?.updated_at || null,
            year_joined: tp.players?.year_joined ?? null,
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
  }, [supabase, seasonId, log]);

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  return { teams, loading, error, refetch: fetchTeams };
};
