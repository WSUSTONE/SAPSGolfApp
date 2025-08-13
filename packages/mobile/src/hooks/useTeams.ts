import { useState, useEffect } from 'react';
import { supabase } from '../config/supabase';

export interface TeamPlayer {
  id: string;
  player_id: string;
  player_name: string;
  player_index: number;
  position: number;
}

export interface Team {
  id: string;
  name: string;
  team_players: TeamPlayer[];
}

const useTeams = () => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchTeams = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch teams with their players from the database view
      const { data, error } = await supabase
        .from('teams_with_players_view')
        .select('*');

      if (error) {
        throw error;
      }

      // Transform the flat data into a nested structure
      const teamsMap = new Map<string, Team>();

      data?.forEach((row: any) => {
        if (!row.team_id || !row.team_name) return;
        
        let team = teamsMap.get(row.team_id);

        if (!team) {
          team = {
            id: row.team_id,
            name: row.team_name,
            team_players: [],
          };
          teamsMap.set(row.team_id, team);
        }

        if (row.team_player_id && row.player_id && row.player_name && 
            row.player_index !== null && row.position !== null) {
          team.team_players.push({
            id: row.team_player_id,
            player_id: row.player_id,
            player_name: row.player_name,
            player_index: row.player_index,
            position: row.position,
          });
        }
      });

      // Sort team players by position
      const sortedTeams = Array.from(teamsMap.values()).map(team => ({
        ...team,
        team_players: [...team.team_players].sort((a, b) => a.position - b.position)
      }));

      setTeams(sortedTeams);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch teams');
      setError(error);
      // In a production app, you might want to log this to an error tracking service
      if (__DEV__) {
        // Only log in development
        // eslint-disable-next-line no-console
        console.warn('Error fetching teams:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeams();
  }, []);

  return { teams, loading, error, refresh: fetchTeams };
};

export default useTeams;
