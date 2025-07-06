import { useState, useEffect } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import { Database } from '@saps-golf/shared';

// Define the type for a single row from our new database view using generated types
type TeamWithPlayerViewRow = Database['public']['Views']['teams_with_players_view']['Row'];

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

// This function transforms the flat data from the view into a nested structure
const transformViewToDisplayTeams = (data: TeamWithPlayerViewRow[] | null): DisplayTeam[] => {
  if (!data) {
    return [];
  }

  const teamsMap = new Map<string, DisplayTeam>();

  data.forEach(row => {
    // The view can return nulls, so we need to guard against that
    if (!row.team_id || !row.team_name) {
        return; 
    }
    
    let team = teamsMap.get(row.team_id);

    if (!team) {
      team = {
        id: row.team_id,
        name: row.team_name,
        team_players: [],
      };
      teamsMap.set(row.team_id, team);
    }

    // Also guard against null player data from the join
    if (row.team_player_id && row.player_id && row.player_name && row.player_index !== null && row.position !== null) {
        team.team_players.push({
            id: row.team_player_id,
            player_id: row.player_id,
            player_name: row.player_name,
            player_index: row.player_index,
            position: row.position,
        });
    }
  });

  return Array.from(teamsMap.values());
};

export const useTeams = () => {
  const supabase = useSupabase();
  const [teams, setTeams] = useState<DisplayTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchTeams = async () => {
      setLoading(true);
      setError(null);

      try {
        // Now that types are generated, Supabase knows about this view.
        const { data, error } = await supabase
          .from('teams_with_players_view')
          .select('*');

        if (error) {
          throw error;
        }

        // The 'data' is already correctly typed, no need for casting.
        const transformedData = transformViewToDisplayTeams(data);
        setTeams(transformedData);

      } catch (err) {
        console.error('Error fetching teams from view:', err);
        setError(err instanceof Error ? err : new Error('Failed to fetch teams'));
      } finally {
        setLoading(false);
      }
    };

    fetchTeams();
  }, [supabase]);

  return { teams, loading, error };
};
