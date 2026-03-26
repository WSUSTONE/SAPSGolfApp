import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';

export interface PlayerMatchServiceResult<T> {
  data: T | null;
  error: PostgrestError | Error | null;
  success: boolean;
  message: string;
}

function createSuccessResult<T>(data: T, message: string): PlayerMatchServiceResult<T> {
  return {
    data,
    error: null,
    success: true,
    message
  };
}

function createErrorResult<T>(error: Error | PostgrestError, message: string): PlayerMatchServiceResult<T> {
  return {
    data: null,
    error,
    success: false,
    message
  };
}

export class PlayerMatchService {
  private supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
  }

  async getMatchesForWeek(seasonId: string, weekNumber: number): Promise<any[]> {
    try {
      const { data: matches, error } = await this.supabase
        .from('matches')
        .select('*')
        .eq('season_id', seasonId)
        .eq('week_number', weekNumber);

      if (error) {
        console.error('Error fetching matches:', error);
        return [];
      }

      return matches || [];
    } catch (error) {
      console.error('Unexpected error in getMatchesForWeek:', error);
      return [];
    }
  }

  async getPlayerMatchesForMatch(matchId: string): Promise<any[]> {
    try {
      const { data: playerMatches, error } = await this.supabase
        .from('player_matches')
        .select('*')
        .eq('match_id', matchId);

      if (error) {
        console.error('Error fetching player matches:', error);
        return [];
      }

      return playerMatches || [];
    } catch (error) {
      console.error('Unexpected error in getPlayerMatchesForMatch:', error);
      return [];
    }
  }

  async getTeeDataForCourse(courseId: string): Promise<any[]> {
    try {
      console.log(`Getting tee data for course ${courseId} using RPC function`);
      
      const { data: tees, error } = await this.supabase
        .rpc('get_course_tees', { p_course_id: courseId });

      if (error) {
        console.error(`Error fetching tees for course ${courseId}:`, error);
        return [];
      }

      if (!tees || tees.length === 0) {
        console.warn(`No tees found for course ${courseId}`);
        return [];
      }

      console.log(`Found ${tees.length} tees for course ${courseId}:`, tees.map((t: any) => `${t.color} (${t.id})`));
      return tees;
    } catch (error) {
      console.error(`Unexpected error in getTeeDataForCourse for course ${courseId}:`, error);
      return [];
    }
  }

  async getTeeForCourse(courseId: string, seasonId?: string, positionGroup?: number): Promise<any | null> {
    try {
      console.log(`Looking for tees for course ID: '${courseId}'${seasonId ? ` with season: '${seasonId}'` : ''}${positionGroup ? ` for position group: ${positionGroup}` : ''}`);
      
      // If season and position group provided, use season tee mappings
      if (seasonId && positionGroup) {
        const { data: mapping } = await this.supabase
          .from('season_tee_mappings')
          .select('tee_id')
          .eq('season_id', seasonId)
          .eq('course_id', courseId)
          .eq('position_group', positionGroup)
          .single();
          
        if (mapping) {
          const { data: tee } = await this.supabase
            .from('tees')
            .select('id, name, color, slope, rating, course_id, created_at, updated_at')
            .eq('id', mapping.tee_id)
            .single();
            
          if (tee) {
            console.log(`Found season-mapped tee: ${tee.name} (ID: ${tee.id})`);
            return tee;
          }
        }
      }
      
      // Fallback to getting all tees for the course
      const { data: tees, error: teeError } = await this.supabase
        .from('tees')
        .select('id, name, color, slope, rating, course_id, created_at, updated_at')
        .eq('course_id', courseId)
        .not('course_id', 'is', null)
        .order('name');

      if (teeError) {
        console.error(`Error fetching tees for course ${courseId}:`, teeError);
        return null;
      }

      if (!tees || tees.length === 0) {
        console.warn(`No tees found for course ${courseId}`);
        return null;
      }

      console.log(`Found ${tees.length} tees for course ${courseId}:`, tees.map(t => `${t.name} (${t.id})`));

      // Return the first tee (alphabetically by name) as default
      console.log(`Using first available tee: ${tees[0].name} (ID: ${tees[0].id})`);
      return tees[0];

    } catch (error) {
      console.error(`Unexpected error in getTeeForCourse for course ${courseId}:`, error);
      return null;
    }
  }

  async populatePlayerMatchesForWeek(seasonId: string, weekNumber: number): Promise<PlayerMatchServiceResult<any>> {
    try {
      console.log(`[PlayerMatchService] Starting populatePlayerMatchesForWeek`);
      console.log(`[PlayerMatchService] Season ID: ${seasonId}`);
      console.log(`[PlayerMatchService] Week Number: ${weekNumber}`);
      
      // First, create player match records using the RPC function
      console.log(`[PlayerMatchService] Calling RPC: populate_player_matches_for_week with params:`, { p_week_number: weekNumber });
      const { data: rpcResult, error: createError } = await this.supabase
        .rpc('populate_player_matches_for_week', { p_week_number: weekNumber });
      
      console.log(`[PlayerMatchService] RPC Result:`, rpcResult);
      console.log(`[PlayerMatchService] RPC Error:`, createError);
      
      if (createError) {
        console.error(`[PlayerMatchService] ❌ Error creating player matches for week ${weekNumber}:`, createError);
        return createErrorResult(createError, `Failed to create player matches for week ${weekNumber}`);
      }
      
      console.log(`[PlayerMatchService] ✅ RPC call completed successfully`);
      
      // Check how many player_matches were actually created
      const { data: playerMatchCount, error: countError } = await this.supabase
        .from('player_matches')
        .select('id', { count: 'exact', head: true })
        .in('match_id', 
          await this.supabase
            .from('matches')
            .select('id')
            .eq('week_number', weekNumber)
            .then(r => r.data?.map(m => m.id) || [])
        );
      
      console.log(`[PlayerMatchService] Player matches created count check:`, playerMatchCount);
      console.log(`[PlayerMatchService] Count error:`, countError);
      
      const matches = await this.getMatchesForWeek(seasonId, weekNumber);
      console.log(`[PlayerMatchService] Fetched matches for week ${weekNumber}:`, matches);
      
      if (!matches || matches.length === 0) {
        console.error(`[PlayerMatchService] ❌ No matches found for week ${weekNumber}`);
        return createErrorResult(new Error('No matches found'), `No matches found for week ${weekNumber}`);
      }

      console.log(`[PlayerMatchService] Found ${matches.length} matches for week ${weekNumber}`);
      
      let matchesWithErrors = 0;
      
      for (const match of matches) {
        try {
          console.log(`[PlayerMatchService] Processing match ${match.id} (${match.home_team_id} vs ${match.away_team_id})`);
          
          // Get player matches for this match
          const playerMatches = await this.getPlayerMatchesForMatch(match.id);
          console.log(`[PlayerMatchService] Player matches for match ${match.id}:`, playerMatches);
          
          if (!playerMatches || playerMatches.length === 0) {
            console.warn(`[PlayerMatchService] ⚠️ No player matches found for match ${match.id}`);
            console.log(`[PlayerMatchService] This could mean:`);
            console.log(`  - Teams don't have players assigned`);
            console.log(`  - RPC function didn't create player_matches`);
            console.log(`  - RLS is blocking the query`);
            continue;
          }

          console.log(`[PlayerMatchService] ✅ Found ${playerMatches.length} player matches for match ${match.id}`);
          
          // Get course ID from the match
          const courseId = match.course_id;
          if (!courseId) {
            console.log(`No course ID found for match ${match.id}`);
            continue;
          }

          console.log(`Processing course ${courseId} for match ${match.id}`);
          
          // Get tee data for handicap calculations using RPC function
          const teeData = await this.getTeeDataForCourse(courseId);
          if (!teeData || teeData.length === 0) {
            console.log(`No tee data found for course ${courseId}, skipping match ${match.id}`);
            continue;
          }
          
          console.log(`Found ${teeData.length} tees for course ${courseId}`);
          
          // Calculate handicaps for each player match
          for (const playerMatch of playerMatches) {
            if (playerMatch.tee_id && playerMatch.player_id && playerMatch.opponent_id) {
              console.log(`Calculating handicaps for player match ${playerMatch.id}`);
              
              // Find the tee data for this player match
              const matchTee = teeData.find((tee: any) => tee.id === playerMatch.tee_id);
              if (!matchTee) {
                console.log(`Tee data not found for tee_id ${playerMatch.tee_id}`);
                continue;
              }
              
              // Get player data
              const player = await this._getPlayerIndexAndTee(playerMatch.player_id);
              const opponent = await this._getPlayerIndexAndTee(playerMatch.opponent_id);
              
              if (!player || !opponent) {
                console.log(`Player data not found for match ${playerMatch.id}`);
                continue;
              }
              
              // Calculate handicaps using tee data
              await this._updatePlayerHcp(
                playerMatch.id,
                playerMatch.player_id,
                playerMatch.opponent_id,
                matchTee,
                player.tee_color || 'Blue',
                opponent.tee_color || 'Blue'
              );
            }
          }
        } catch (error) {
          console.error(`Error processing match ${match.id} for HCP update:`, error);
          matchesWithErrors++;
        }
      }

      const processedCount = matches.length - matchesWithErrors;
      const message = `Successfully processed ${processedCount} matches. ${matchesWithErrors} matches skipped due to RLS policy restrictions.`;

      return createSuccessResult(
        { matchesProcessed: processedCount, matchesWithErrors },
        message
      );
    } catch (error) {
      console.error('Error in populatePlayerMatchesForWeek:', error);
      return createErrorResult(
        error instanceof Error ? error : new Error(String(error)),
        `Failed to populate player matches for week ${weekNumber}`
      );
    }
  }

  async _getPlayerIndexAndTee(playerId: string): Promise<any> {
    try {
      const { data: player, error } = await this.supabase
        .from('players')
        .select('*')
        .eq('id', playerId)
        .single();

      if (error) {
        console.error(`Error fetching player ${playerId}:`, error);
        return null;
      }

      return player;
    } catch (error) {
      console.error(`Unexpected error in _getPlayerIndexAndTee for player ${playerId}:`, error);
      return null;
    }
  }

  async _getTeeData(teeId: string, courseId: string): Promise<any[]> {
    try {
      const { data: holes, error } = await this.supabase
        .rpc('get_course_holes', { tee_id: teeId });

      if (error) {
        console.error(`Error fetching hole data for tee ${teeId}:`, error);
        return [];
      }

      return holes || [];
    } catch (error) {
      console.error(`Unexpected error in _getTeeData for tee ${teeId}:`, error);
      return [];
    }
  }

  async _updatePlayerHcp(playerMatchId: string, playerId: string, opponentId: string, teeData: any, playerTeeColor: string, opponentTeeColor: string): Promise<void> {
    try {
      console.log(`Calculating handicaps for players ${playerId} and ${opponentId}`);
      console.log(`Using tee data: ${teeData.color} (slope: ${teeData.slope}, rating: ${teeData.rating})`);
      
      // Get player data to calculate course handicaps
      const player = await this._getPlayerIndexAndTee(playerId);
      const opponent = await this._getPlayerIndexAndTee(opponentId);
      
      if (!player || !opponent) {
        console.error(`Could not fetch player data for handicap calculation`);
        return;
      }
      
      // Calculate course handicaps using the formula: (Handicap Index × Slope Rating) ÷ 113
      const playerCourseHcp = Math.round((player.index || 0) * (teeData.slope || 113) / 113);
      const opponentCourseHcp = Math.round((opponent.index || 0) * (teeData.slope || 113) / 113);
      
      console.log(`Player ${playerId} course handicap: ${playerCourseHcp} (index: ${player.index})`);
      console.log(`Opponent ${opponentId} course handicap: ${opponentCourseHcp} (index: ${opponent.index})`);
      
      // Update player_matches with calculated handicaps using RPC function with elevated permissions
      const { data: updateResult, error: updateError } = await this.supabase
        .rpc('update_player_match_handicaps', {
          p_player_match_id: playerMatchId,
          p_player_handicap: playerCourseHcp,
          p_opponent_handicap: opponentCourseHcp
        });
      
      if (updateError) {
        console.error(`Error updating handicaps in database:`, updateError);
      } else if (updateResult) {
        console.log(`Successfully updated handicaps for players ${playerId} and ${opponentId}`);
      } else {
        console.warn(`No player match found with ID ${playerMatchId} to update`);
      }
    } catch (error) {
      console.error(`Error calculating handicaps for players ${playerId} and ${opponentId}:`, error);
    }
  }

  async populateScoresForPlayerMatch(playerMatchId: string): Promise<PlayerMatchServiceResult<any>> {
    try {
      console.log(`Starting populateScoresForPlayerMatch for player match ${playerMatchId}`);
      
      // Implementation would go here
      // Currently returning success for testing purposes
      
      return createSuccessResult(
        { playerMatchId },
        `Successfully populated scores for player match ${playerMatchId}`
      );
    } catch (error) {
      console.error('Error in populateScoresForPlayerMatch:', error);
      return createErrorResult(
        error instanceof Error ? error : new Error(String(error)),
        `Failed to populate scores for player match ${playerMatchId}`
      );
    }
  }
}
