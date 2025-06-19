import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { TestDataOperationResult } from './types';
import { createSuccessResult, createErrorResult } from './utils';

export class TeamPositionService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
     * Reorders team positions based on player handicap index.
     * Players with lower index (better golfers) should have lower position numbers.
     */
    async reorderTeamPositionsByIndex(teamId: string): Promise<TestDataOperationResult<{ updatedCount: number }>> {
    try {
      console.log(`Starting reorderTeamPositionsByIndex for team: ${teamId}`);
      
      // 1. Get all players for this team with their indices
      const { data: teamPlayers, error: fetchError } = await this.supabase
        .from('team_players')
        .select('id, player_id, position, team_id')
        .eq('team_id', teamId);
  
      if (fetchError) {
        console.error('Error fetching team players:', fetchError);
        throw fetchError;
      }
      
      console.log(`Found ${teamPlayers?.length || 0} team players:`, teamPlayers);
      
      if (!teamPlayers || teamPlayers.length === 0) {
        console.log('No players found for this team');
        return createSuccessResult(
          { updatedCount: 0 },
          'No players found for this team.'
        );
      }
  
      // 2. Get player details with handicap indices
      const playerIds = teamPlayers.map(tp => tp.player_id);
      console.log('Player IDs to fetch:', playerIds);
      
      const { data: players, error: playersError } = await this.supabase
        .from('players')
        .select('id, name, index')
        .in('id', playerIds);
  
      if (playersError) {
        console.error('Error fetching players:', playersError);
        throw playersError;
      }
      
      console.log(`Found ${players?.length || 0} players with indices:`, players);
      
      if (!players || players.length === 0) {
        console.log('No player data found');
        return createSuccessResult(
          { updatedCount: 0 },
          'No player data found.'
        );
      }
  
      // 3. Create a map of player_id to index for easy lookup
      const playerIndexMap = new Map();
      players.forEach(player => {
        playerIndexMap.set(player.id, player.index);
        console.log(`Player ${player.id} (${player.name}) has index: ${player.index}`);
      });
  
      // 4. Sort team players by index (ascending - lower index = better golfer)
      const sortedTeamPlayers = [...teamPlayers].sort((a, b) => {
        const indexA = playerIndexMap.get(a.player_id) || 999;
        const indexB = playerIndexMap.get(b.player_id) || 999;
        console.log(`Comparing: Player ${a.player_id} (index ${indexA}) vs Player ${b.player_id} (index ${indexB})`);
        return indexA - indexB;
      });
      
      console.log('Sorted team players:', sortedTeamPlayers);
  
      // 5. Update positions if they've changed
      const updates = [];
      let updatedCount = 0;
      const TEMP_POSITION = 99; // Temporary position outside normal range
  
      for (let i = 0; i < sortedTeamPlayers.length; i++) {
        const newPosition = i + 1; // Positions start at 1
        const teamPlayer = sortedTeamPlayers[i];
        
        console.log(`Player ${teamPlayer.player_id}: Current position ${teamPlayer.position}, New position ${newPosition}`);
        
        if (teamPlayer.position !== newPosition) {
          updates.push({
            id: teamPlayer.id,
            tempPosition: TEMP_POSITION + i, // Use temporary unique positions
            finalPosition: newPosition
          });
          updatedCount++;
          console.log(`Position change needed for player ${teamPlayer.player_id}: ${teamPlayer.position} -> ${newPosition}`);
        } else {
          console.log(`No position change needed for player ${teamPlayer.player_id}`);
        }
      }
  
      console.log(`Total updates needed: ${updates.length}`);
      console.log('Updates to apply:', updates);
      
      // 6. Perform the updates in two phases to avoid unique constraint violations
      if (updates.length > 0) {
        // Phase 1: Move all players to temporary positions
        for (const update of updates) {
          const { error: tempUpdateError } = await this.supabase
            .from('team_players')
            .update({ position: update.tempPosition })
            .eq('id', update.id);
  
          if (tempUpdateError) {
            console.error(`Error moving player ${update.id} to temporary position:`, tempUpdateError);
            throw tempUpdateError;
          }
          console.log(`Moved player ${update.id} to temporary position ${update.tempPosition}`);
        }
        
        // Short delay to ensure all temporary updates are processed
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Phase 2: Move all players to their final positions
        for (const update of updates) {
          const { error: finalUpdateError } = await this.supabase
            .from('team_players')
            .update({ position: update.finalPosition })
            .eq('id', update.id);
  
          if (finalUpdateError) {
            console.error(`Error updating team player position for ID ${update.id}:`, finalUpdateError);
            throw finalUpdateError;
          }
          console.log(`Successfully updated position for team_player ID ${update.id} to position ${update.finalPosition}`);
        }
        
        console.log(`Successfully updated ${updates.length} team player positions`);
      } else {
        console.log('No position updates needed');
      }
  
      return createSuccessResult(
        { updatedCount },
        `Updated positions for ${updatedCount} players on team.`
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      return createErrorResult(
        error as Error,
        `Failed to reorder team positions: ${errorMessage}`
      );
    }
  }
  /**
   * Reorders team positions for all teams in a season based on player handicap index.
   * Players with lower index (better golfers) should have lower position numbers.
   */
  async reorderAllTeamPositionsInSeason(seasonId: string): Promise<TestDataOperationResult<{ teamsUpdated: number, playersUpdated: number }>> {
    try {
      console.log(`Starting reorderAllTeamPositionsInSeason for season: ${seasonId}`);
      
      // 1. Get all teams for this season
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select('id, name')
        .eq('season_id', seasonId);
  
      if (teamsError) {
        console.error('Error fetching teams:', teamsError);
        throw teamsError;
      }
      
      console.log(`Found ${teams?.length || 0} teams in season ${seasonId}:`, teams);
      
      if (!teams || teams.length === 0) {
        console.log('No teams found for this season');
        return createSuccessResult(
          { teamsUpdated: 0, playersUpdated: 0 },
          'No teams found for this season.'
        );
      }
  
      // 2. Reorder positions for each team
      let totalTeamsUpdated = 0;
      let totalPlayersUpdated = 0;
  
      for (const team of teams) {
        console.log(`Processing team: ${team.id} (${team.name})`);
        
        const result = await this.reorderTeamPositionsByIndex(team.id);
        
        if (result.success && result.data && result.data.updatedCount > 0) {
          totalTeamsUpdated++;
          totalPlayersUpdated += result.data.updatedCount;
          console.log(`Updated ${result.data.updatedCount} player positions for team ${team.id}`);
        } else if (!result.success) {
          console.warn(`Failed to update team ${team.id}: ${result.message}`);
        } else {
          console.log(`No position changes needed for team ${team.id}`);
        }
      }
  
      const message = `Updated positions for ${totalPlayersUpdated} players across ${totalTeamsUpdated} teams.`;
      console.log(`Completed reordering. ${message}`);
      
      return createSuccessResult(
        { teamsUpdated: totalTeamsUpdated, playersUpdated: totalPlayersUpdated },
        message
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      console.error('Error in reorderAllTeamPositionsInSeason:', error);
      return createErrorResult(
        error as Error,
        `Failed to reorder team positions: ${errorMessage}`
      );
    }
  }
}
