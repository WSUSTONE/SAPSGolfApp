import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { Team } from '../../types';
import { TestDataOperationResult } from './types';
import { createSuccessResult, createErrorResult, getRandomElement } from './utils';

export class TeamGenerator {
  private supabase: SupabaseClient<Database>;
  private teamNames: string[] = [
    'Eagles', 'Birdies', 'Aces', 'Mulligans', 'Fairways',
    'Greens', 'Bunkers', 'Drivers', 'Irons', 'Wedges',
    'Putters', 'Pars', 'Birdie Makers', 'Sand Savers', 'Long Drivers'
  ];
  private usedTeamNames: Set<string> = new Set();

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  async generateTeamsWithRandomNames(
      seasonId: string,
      teamCount: 2 | 4 | 8 | 12 | 16
    ): Promise<TestDataOperationResult<Team[]>> {
      try {
        // Validate team count
        if (![2, 4, 8, 12, 16].includes(teamCount)) {
          throw new Error('Team count must be 2, 4, 8, 12, or 16');
        }
  
        // Check if season exists
        const { data: seasonData, error: seasonError } = await this.supabase
          .from('seasons')
          .select('id, name')
          .eq('id', seasonId)
          .single();
  
        if (seasonError) {
          throw new Error(`Season with ID ${seasonId} not found: ${seasonError.message}`);
        }
  
        // List of fun golf-related team name prefixes
        const prefixes = [
          'Birdie', 'Eagle', 'Albatross', 'Bogey', 'Par', 'Slice', 'Hook', 'Bunker', 'Fairway', 'Green',
          'Rough', 'Hazard', 'Mulligan', 'Divot', 'Putt', 'Chip', 'Drive', 'Wedge', 'Iron', 'Wood',
          'Hybrid', 'Tee', 'Flag', 'Caddy', 'Cart', 'Club', 'Swing', 'Links', 'Ace', 'Approach',
          'Backspin', 'Dogleg', 'Fade', 'Draw', 'Flop', 'Fore', 'Gimme', 'Golfer', 'Grip', 'Hole-in-One',
          'Lob', 'Pin', 'Pitch', 'Putter', 'Sand', 'Scratch', 'Shank', 'Stance', 'Stroke', 'Trap'
        ];
  
        // List of team name suffixes
        const suffixes = [
          'Masters', 'Champions', 'Pros', 'Legends', 'All-Stars', 'Aces', 'Sharks', 'Tigers', 'Eagles', 'Hawks',
          'Bandits', 'Crushers', 'Swingers', 'Strikers', 'Putters', 'Drivers', 'Irons', 'Woods', 'Wedges', 'Hybrids',
          'Squad', 'Crew', 'Team', 'Gang', 'Club', 'Posse', 'Troop', 'Bunch', 'Pack', 'Herd',
          'Wizards', 'Ninjas', 'Warriors', 'Knights', 'Titans', 'Giants', 'Legends', 'Heroes', 'Outlaws', 'Rebels'
        ];
  
        // Create teams with random names
        const teamsToInsert: Omit<Team, 'id' | 'created_at' | 'updated_at'>[] = [];
        const usedNames = new Set<string>();
  
        for (let i = 0; i < teamCount; i++) {
          let teamName = '';
          let attempts = 0;
          
          // Generate a unique team name
          while (attempts < 100) { // Prevent infinite loop
            const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
            const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
            teamName = `${prefix} ${suffix}`;
            
            if (!usedNames.has(teamName)) {
              usedNames.add(teamName);
              break;
            }
            attempts++;
          }
  
          // If we couldn't generate a unique name after many attempts, add a number
          if (attempts >= 100) {
            teamName = `${prefixes[Math.floor(Math.random() * prefixes.length)]} ${suffixes[Math.floor(Math.random() * suffixes.length)]} ${i + 1}`;
          }
  
          const team = {
            name: teamName,
            season_id: seasonId,
            description: `Team ${i + 1} for ${seasonData.name}`,
            is_active: true
          };
          teamsToInsert.push(team);
        }
  
        const { data, error } = await this.supabase
          .from('teams')
          .insert(teamsToInsert)
          .select();
  
        if (error) throw error;
  
        return { 
          data: data as Team[], 
          error: null, 
          success: true, 
          message: `${teamCount} teams with random names created for season ${seasonId}.` 
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
        console.error('Error generating teams with random names:', errorMessage, error);
        return {
          data: null,
          error: error as PostgrestError | Error,
          success: false,
          message: errorMessage
        };
      }
    }
    
  /**
   * Generates a specified number of test teams for a season.
   */
  async generateTestTeams(seasonId: string, count: number): Promise<TestDataOperationResult<Team[]>> {
    try {
      const teamsToInsert: Omit<Team, 'id' | 'created_at' | 'updated_at'>[] = [];
      for (let i = 0; i < count; i++) {
        const team = {
          name: `[test] Team ${Date.now() + i}`,
          season_id: seasonId,
        };
        teamsToInsert.push(team);
      }

      const { data, error } = await this.supabase
        .from('teams')
        .insert(teamsToInsert)
        .select();

      if (error) throw error;

      return { 
        data: data as Team[], 
        error: null, 
        success: true, 
        message: `${count} test teams created.` 
      };
    } catch (error) {
      let errorMessage = 'An unknown error occurred.';
      if (error && typeof error === 'object' && 'message' in error) {
        errorMessage = (error as { message: string }).message;
      }
      return { 
        data: null, 
        error: error as PostgrestError | Error, 
        success: false, 
        message: errorMessage 
      };
    }
  }

  /**
   * Removes test teams from a season
   */
  async removeTestTeams(
    seasonId: string
  ): Promise<TestDataOperationResult<{ deletedCount: number }>> {
    try {
      // First, find all teams in the season
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select('id')
        .eq('season_id', seasonId);

      if (teamsError) throw teamsError;

      if (!teams?.length) {
        return createSuccessResult(
          { deletedCount: 0 },
          'No teams found for this season'
        );
      }

      // Find teams without players
      const teamIds = teams.map(team => team.id);
      const { data: teamsWithPlayers, error: playersError } = await this.supabase
        .from('team_players')
        .select('team_id')
        .in('team_id', teamIds);

      if (playersError) throw playersError;

      // Get IDs of teams that have players
      const teamsWithPlayersSet = new Set(teamsWithPlayers?.map(t => t.team_id) || []);
      
      // Find empty teams (teams without any players)
      const emptyTeamIds = teams
        .filter(team => !teamsWithPlayersSet.has(team.id))
        .map(team => team.id);

      if (emptyTeamIds.length === 0) {
        return createSuccessResult(
          { deletedCount: 0 },
          'No empty teams found to remove'
        );
      }


      // Delete the empty teams
      const { error: deleteError } = await this.supabase
        .from('teams')
        .delete()
        .in('id', emptyTeamIds);

      if (deleteError) throw deleteError;

      return createSuccessResult(
        { deletedCount: emptyTeamIds.length },
        `Successfully removed ${emptyTeamIds.length} empty test teams`
      );
    } catch (error) {
      console.error('Error removing test teams:', error);
      return createErrorResult(
        error as Error,
        'Failed to remove test teams'
      );
    }
  }
}
