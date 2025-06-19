import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { calculateNineHoleHandicapSlopeAndRating, getAllocatedDifferentialStrokes } from '../../utils/scoreCalculations';
import { 
  TestDataOperationResult} from './types';
import { 
  createSuccessResult, 
  createErrorResult, 
  _simulateHoleScore
} from './utils';

export class PlayerMatchService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
     * Populates player matches for all matches in a specific week of a season
     * @param seasonId The ID of the season
     * @param weekNumber The week number to process (1-based)
     * @returns Operation result with counts of processed matches and any errors
     */
    async populatePlayerMatchesForWeek(
      seasonId: string,
      weekNumber: number
    ): Promise<TestDataOperationResult<{ matchesProcessed: number; matchesWithErrors: number }>> {
      try {
        // Determine which positions play front nine based on week number (odd/even)
        // Odd weeks: positions 1-3 play front, 4-6 play back
        // Even weeks: positions 4-6 play front, 1-3 play back
        const frontNinePositions = weekNumber % 2 === 1 ? [1, 2, 3] : [4, 5, 6];
        
        // Get all matches for the specified season and week
        const { data: matches, error: matchesError } = await this.supabase
          .from('matches')
          .select('id')
          .eq('season_id', seasonId)
          .eq('week_number', weekNumber);
  
        if (matchesError) throw matchesError;
        if (!matches || matches.length === 0) {
          return createSuccessResult(
            { matchesProcessed: 0, matchesWithErrors: 0 },
            'No matches found for the specified season and week'
          );
        }
  
        let matchesWithErrors = 0;
        
        // Process each match
        for (const match of matches) {
          try {
            const { error: populateError } = await this.supabase.rpc(
              'populate_player_matches',
              {
                match_id_param: match.id,
                nine_played_front_ranks: frontNinePositions
              }
            );
            
            if (populateError) {
              console.error(`Error populating player matches for match ${match.id}:`, populateError);
              matchesWithErrors++;
            }
          } catch (error) {
            console.error(`Error processing match ${match.id}:`, error);
            matchesWithErrors++;
          }
        }
        
        const processedCount = matches.length - matchesWithErrors;
        const message = `Successfully processed ${processedCount} matches. ${matchesWithErrors} matches had errors.`;
        
        if (matchesWithErrors > 0) {
          return createErrorResult(
            new Error(`Failed to process ${matchesWithErrors} matches`),
            message
          );
        }
        
        return createSuccessResult(
          { matchesProcessed: processedCount, matchesWithErrors },
          message
        );
        
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
        console.error('Error populating player matches for week:', error);
        
        return createErrorResult(
          error instanceof Error ? error : new Error(errorMessage),
          `Failed to populate player matches: ${errorMessage}`
        );
      }
    }

  

 async simulateMatchWeekResultsForSeason(
     seasonId: string,
     weekNumber: number = 1
   ): Promise<TestDataOperationResult<{ matchesSimulated: number; playerMatchesUpdated: number; scoresCreated: number }>> {
     try {
       let matchesSimulatedCount = 0;
       let playerMatchesUpdatedCount = 0;
       let scoresCreatedCount = 0;
 
       // 1. Fetch all matches for the given season and week number
       const { data: matchesData, error: matchesError } = await this.supabase
         .from('matches')
         .select('id, course_id, home_team_id, away_team_id')
         .eq('season_id', seasonId)
         .eq('week_number', weekNumber);
 
       if (matchesError) throw matchesError;
 
       if (!matchesData || matchesData.length === 0) {
         return createSuccessResult(
           { matchesSimulated: 0, playerMatchesUpdated: 0, scoresCreated: 0 },
           `No matches found for season ${seasonId}, week ${weekNumber}. Nothing to simulate.`
         );
       }
 
       const allScoresToInsert: any[] = [];
       const allPlayerMatchUpdates: any[] = [];
       const allMatchUpdates: any[] = [];
 
       for (const match of matchesData) {
         // 2. Fetch all player_matches for this match, including player and opponent details
         const { data: playerMatchesData, error: pmError } = await this.supabase
           .from('player_matches')
           .select(`
             id,
             player_id,
             opponent_id,
             tee_id,
             nine_played,
             player:players!player_matches_player_id_fkey!inner (id, index, name),
             opponent:players!player_matches_opponent_id_fkey!inner (id, index, name)
           `)
           .eq('match_id', match.id);
 
         if (pmError) {
           console.error(`Error fetching player_matches for match ${match.id}:`, pmError);
           continue; // Skip this match
         }
 
         if (!playerMatchesData || playerMatchesData.length === 0) {
           console.warn(`No player_matches found for match ${match.id}. Skipping.`);
           continue;
         }
 
         // Fetch all team players for the two teams in this match to create a player -> team map
         const { data: teamPlayersData, error: tpError } = await this.supabase
           .from('team_players')
           .select('player_id, team_id')
           .in('team_id', [match.home_team_id, match.away_team_id]);
 
         if (tpError) {
           console.error(`Error fetching team_players for match ${match.id}:`, tpError);
           continue;
         }
 
         const playerTeamMap = new Map((teamPlayersData || []).map(p => [p.player_id, p.team_id]));
 
         const processedPlayerMatchIds = new Set<string>();
         const teamScoresForMatch: { [teamId: string]: number[] } = {
           [match.home_team_id]: [],
           [match.away_team_id]: [],
         };
 
         for (const pm of playerMatchesData) {
           if (processedPlayerMatchIds.has(pm.id)) continue;
 
           const playerTeamId = playerTeamMap.get(pm.player_id);
 
           // Ensure we have all the data needed for simulation
           if (!pm.player || !pm.opponent || typeof pm.player.index !== 'number' || typeof pm.opponent.index !== 'number' || !pm.tee_id || !pm.nine_played || !playerTeamId) {
             console.warn(`Skipping player_match ${pm.id} due to missing critical data (player, opponent, index, tee, nine, or team).`);
             continue;
           }
 
           const player = pm.player as { id: string; index: number; name: string };
           const opponent = pm.opponent as { id: string; index: number; name: string };
 
           // 3. Fetch tee data (slope and rating)
           const { data: teeData, error: teeError } = await this.supabase
             .from('tees')
             .select('slope, rating') // Using single slope/rating as per schema
             .eq('id', pm.tee_id)
             .single();
 
           if (teeError || !teeData) {
             console.error(`Error fetching tee data for tee_id ${pm.tee_id}:`, teeError);
             continue;
           }
 
           // 4. Fetch hole data for the specific nine to calculate par and get stroke indexes
           const startHole = pm.nine_played === 'front' ? 1 : 10;
           const endHole = pm.nine_played === 'front' ? 9 : 18;
 
           const { data: holesData, error: holesError } = await this.supabase
             .from('course_data')
             .select('par, hole_number, stroke_index')
             .eq('course_id', match.course_id)
             .gte('hole_number', startHole)
             .lte('hole_number', endHole)
             .order('hole_number');
 
           if (holesError || !holesData || holesData.length !== 9) {
             console.error(`Error fetching hole data for match ${match.id}, nine ${pm.nine_played}:`, holesError);
             continue;
           }
 
           const ninePar = holesData.reduce((sum, hole) => sum + hole.par, 0);
 
           const nineDetails = {
             slope: teeData.slope,
             rating: teeData.rating / 2, // Halving rating for 9 holes
             par: ninePar,
             startHole,
             endHole,
           };
 
           if (nineDetails.slope === null || nineDetails.rating === null || nineDetails.par === null) {
             console.warn(`Skipping player_match ${pm.id} due to missing slope/rating/par for ${pm.nine_played} nine on tee ${pm.tee_id}.`);
             continue;
           }
 
           // 5. Calculate course handicap for each player
           const playerHandicap = calculateNineHoleHandicapSlopeAndRating(player.index, nineDetails.rating, nineDetails.slope, nineDetails.par);
           const opponentHandicap = calculateNineHoleHandicapSlopeAndRating(opponent.index, nineDetails.rating, nineDetails.slope, nineDetails.par);
 
           // 6. Simulate scores for each hole on the nine
           // Initialize totals for this player_match
           const playerTotals = { gross: 0, net: 0, points: 0 };
           const opponentTotals = { gross: 0, net: 0, points: 0 };
 
           // Calculate differential handicap strokes for the match.
           let playerStrokesMap: Map<number, number>;
           let opponentStrokesMap: Map<number, number>;
 
           const handicapDifference = playerHandicap - opponentHandicap;
 
           if (handicapDifference > 0) {
             // Player gets strokes
             playerStrokesMap = getAllocatedDifferentialStrokes(Math.round(handicapDifference), holesData);
             opponentStrokesMap = new Map<number, number>();
           } else if (handicapDifference < 0) {
             // Opponent gets strokes
             opponentStrokesMap = getAllocatedDifferentialStrokes(Math.round(Math.abs(handicapDifference)), holesData);
             playerStrokesMap = new Map<number, number>();
           } else {
             // No strokes given
             playerStrokesMap = new Map<number, number>();
             opponentStrokesMap = new Map<number, number>();
           }
           
           for (const hole of holesData) {
             // Simulate gross scores for the current hole
             let playerGrossScoreForHole = _simulateHoleScore(player.index, hole.par);
             let opponentGrossScoreForHole = _simulateHoleScore(opponent.index, hole.par);
 
             // Calculate net scores for the hole
             let playerNetScoreForHole = playerGrossScoreForHole - (playerStrokesMap.get(hole.hole_number) || 0);
             let opponentNetScoreForHole = opponentGrossScoreForHole - (opponentStrokesMap.get(hole.hole_number) || 0);
 
             // Apply Net Double Bogey cap
             if (playerNetScoreForHole > hole.par + 2) {
               playerNetScoreForHole = hole.par + 2;
               playerGrossScoreForHole = playerNetScoreForHole + (playerStrokesMap.get(hole.hole_number) || 0);
             }
             if (opponentNetScoreForHole > hole.par + 2) {
               opponentNetScoreForHole = hole.par + 2;
               opponentGrossScoreForHole = opponentNetScoreForHole + (opponentStrokesMap.get(hole.hole_number) || 0);
             }
 
             // Accumulate gross and net scores for the nine
             playerTotals.gross += playerGrossScoreForHole;
             opponentTotals.gross += opponentGrossScoreForHole;
             playerTotals.net += playerNetScoreForHole;
             opponentTotals.net += opponentNetScoreForHole;
 
             // Award hole points
             if (playerNetScoreForHole < opponentNetScoreForHole) {
               playerTotals.points += 1;
             } else if (opponentNetScoreForHole < playerNetScoreForHole) {
               opponentTotals.points += 1;
             } else { // Tied hole
               playerTotals.points += 0.5;
               opponentTotals.points += 0.5;
             }
 
             // Add scores for both players for this hole to the batch insert array
             allScoresToInsert.push(
               { match_id: match.id, player_id: player.id, opponent_id: opponent.id, hole_number: hole.hole_number, gross_score: playerGrossScoreForHole },
               { match_id: match.id, player_id: opponent.id, opponent_id: player.id, hole_number: hole.hole_number, gross_score: opponentGrossScoreForHole }
             );
           }
 
           // Add overall match points (SAPS rules: 3 points for low net, total 12 points for the match including hole points)
           if (playerTotals.net < opponentTotals.net) {
             playerTotals.points += 3;
           } else if (opponentTotals.net < playerTotals.net) {
             opponentTotals.points += 3;
           } else { // Tied net overall
             playerTotals.points += 1.5;
             opponentTotals.points += 1.5;
           }
 
           // Ensure total points for the match sum to 12
           const currentTotalPoints = playerTotals.points + opponentTotals.points;
           if (currentTotalPoints !== 12) {
             console.warn(`Match ${match.id}, Player ${player.id} vs ${opponent.id}: Total points ${currentTotalPoints} is not 12. Adjusting opponent points to ${12 - playerTotals.points}. Player points: ${playerTotals.points}`);
             opponentTotals.points = 12 - playerTotals.points;
             if (opponentTotals.points < 0) opponentTotals.points = 0; // Ensure opponent points are not negative
           }
 
           // Find the reciprocal player_match record
           const opponentPm = playerMatchesData.find(p => p.player_id === opponent.id && p.opponent_id === player.id);
           
           // 5. Prepare updates for both player_match records
           allPlayerMatchUpdates.push({
             id: pm.id,
             points: playerTotals.points,
             gross_score: playerTotals.gross,
             net_score: playerTotals.net,
             opponent_points: opponentTotals.points,
             opponent_gross_score: opponentTotals.gross,
             opponent_net_score: opponentTotals.net,
           });
           playerMatchesUpdatedCount++;
           processedPlayerMatchIds.add(pm.id);
 
           if (opponentPm) {
             allPlayerMatchUpdates.push({
               id: opponentPm.id,
               points: opponentTotals.points,
               gross_score: opponentTotals.gross,
               net_score: opponentTotals.net,
               opponent_points: playerTotals.points,
               opponent_gross_score: playerTotals.gross,
               opponent_net_score: playerTotals.net,
             });
             playerMatchesUpdatedCount++;
             processedPlayerMatchIds.add(opponentPm.id);
           }
           
           // Add player points to their respective teams for later calculation
           const opponentTeamId = playerTeamMap.get(opponent.id);
           if (playerTeamId && teamScoresForMatch[playerTeamId]) {
             teamScoresForMatch[playerTeamId].push(playerTotals.points);
           }
           if (opponentTeamId && teamScoresForMatch[opponentTeamId]) {
              teamScoresForMatch[opponentTeamId].push(opponentTotals.points);
           }
         }
 
         // 6. Calculate and prepare match-level updates (team scores)
         const homeTeamScore = (teamScoresForMatch[match.home_team_id] || []).sort((a, b) => b - a).slice(0, 4).reduce((sum, pts) => sum + pts, 0);
         const awayTeamScore = (teamScoresForMatch[match.away_team_id] || []).sort((a, b) => b - a).slice(0, 4).reduce((sum, pts) => sum + pts, 0);
 
         allMatchUpdates.push({
           id: match.id,
           home_team_score: homeTeamScore,
           away_team_score: awayTeamScore,
           status: 'completed',
         });
         matchesSimulatedCount++;
       }
 
       // 7. Execute all database operations in batches
       if (allScoresToInsert.length > 0) {
         const { error: scoresError } = await this.supabase.from('scores').insert(allScoresToInsert);
         if (scoresError) throw new Error(`Failed to insert scores: ${scoresError.message}`);
         scoresCreatedCount = allScoresToInsert.length;
       }
 
       if (allPlayerMatchUpdates.length > 0) {
         const { error: pmUpdateError } = await this.supabase.from('player_matches').upsert(allPlayerMatchUpdates);
         if (pmUpdateError) throw new Error(`Failed to update player_matches: ${pmUpdateError.message}`);
       }
 
       if (allMatchUpdates.length > 0) {
         const { error: matchUpdateError } = await this.supabase.from('matches').upsert(allMatchUpdates);
         if (matchUpdateError) throw new Error(`Failed to update matches: ${matchUpdateError.message}`);
       }
 
       return createSuccessResult(
         { matchesSimulated: matchesSimulatedCount, playerMatchesUpdated: playerMatchesUpdatedCount, scoresCreated: scoresCreatedCount },
         `Successfully simulated ${matchesSimulatedCount} matches. Updated ${playerMatchesUpdatedCount} player matches and created ${scoresCreatedCount} score entries.`
       );
     } catch (error) {
       console.error('Error simulating match week results:', error);
       return createErrorResult(
         error as Error,
         'Failed to simulate match week results'
       );
     }
   }
 
}
