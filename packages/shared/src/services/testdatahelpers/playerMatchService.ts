import { SupabaseClient } from '@supabase/supabase-js';
import { SchedulerService } from '../schedulerService';
import { Database } from '../../types/supabase';
import { 
  calculateNineHoleHandicap,
  calculateNineHoleHandicapSlopeAndRating,
  getAllocatedDifferentialStrokes,
  } from '../../utils/scoreCalculations';
import { 
  TestDataOperationResult} from './types';
import { 
  createSuccessResult, 
  createErrorResult, 
  _simulateHoleScore
} from './utils';
import { NinePlayed } from '../../types/enums';

export class PlayerMatchService {
  private supabase: SupabaseClient<Database>;
  private schedulerService: SchedulerService;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    this.schedulerService = new SchedulerService(supabaseClient);
  }

  // Helper function to get tee data for a course by color
  async getTeeForCourse(courseId: string, teeColor: string = 'Blue'): Promise<any | null> {
    try {
      console.log(`Looking for tees for course ID: '${courseId}' with color: '${teeColor}'`);
      
      // Validate input parameters
      if (!courseId || !courseId.trim()) {
        console.error('Invalid courseId provided to getTeeForCourse');
        return null;
      }
      
      // Get all tees for this course - use NOT NULL filter to handle nullable course_id
      const { data: tees, error: teeError } = await this.supabase
        .from('tees')
        .select('id, name, color, slope, rating, course_id, created_at, updated_at')
        .eq('course_id', courseId)
        .not('course_id', 'is', null); // Ensure we only get tees with valid course_id

      if (teeError) {
        console.error(`Error fetching tees for course ${courseId}:`, teeError);
        return null;
      }

      // Check if we need to create tees for this course
      if (!tees || tees.length === 0) {
        console.warn(`No tees found for course ${courseId}`);
        return null;
      }

      console.log(`Found ${tees.length} tees for course ${courseId}:`, 
        tees.map(t => `${t.color} (slope: ${t.slope}, rating: ${t.rating})`).join(', '));
      
      // Normalize the target color for comparison
      const targetColorNormalized = teeColor.trim().toLowerCase();
      
      // Priority 1: Exact color match (case insensitive)
      const exactMatch = tees.find(t => {
        const teeColorNormalized = (t.color || '').trim().toLowerCase();
        return teeColorNormalized === targetColorNormalized;
      });
      
      if (exactMatch) {
        console.log(`Found exact match for '${teeColor}' tee: ${exactMatch.color}`);
        return exactMatch;
      }
      
      // Priority 2: Partial color match (contains the target color)
      const partialMatch = tees.find(t => {
        const teeColorNormalized = (t.color || '').trim().toLowerCase();
        return teeColorNormalized.includes(targetColorNormalized);
      });
      
      if (partialMatch) {
        console.log(`Found partial match for '${teeColor}' tee: ${partialMatch.color}`);
        return partialMatch;
      }
      
      // Priority 3: Default fallback - return the first available tee
      const fallbackTee = tees[0];
      console.warn(`No exact or partial match found for '${teeColor}' tee, using fallback: ${fallbackTee.color}`);
      return fallbackTee;
      
    } catch (error) {
      console.error(`Unexpected error in getTeeForCourse for course ${courseId}:`, error);
      return null;
    }
  }
  

  async _updatePlayerHcp(playerMatchId: string, playerIndex: number, 
    opponentIndex: number, slope: number, rating: number, coursePar: number): Promise<TestDataOperationResult<void>> {
    try {
      
      // Calculate the 9-hole handicaps
      console.log(`Calculating handicaps using - Player index: ${playerIndex}, Opponent index: ${opponentIndex}, Slope: ${slope}, Rating: ${rating}, Par: ${coursePar}`);
      
      const playerHandicap = calculateNineHoleHandicapSlopeAndRating(playerIndex, slope, rating, coursePar);
      const opponentHandicap = calculateNineHoleHandicapSlopeAndRating(opponentIndex, slope, rating, coursePar);
      
      console.log(`Calculated handicaps - Player: ${playerHandicap}, Opponent: ${opponentHandicap}`);
     
      
      // Update the player_matches table with the calculated handicaps
      const { error: updateError } = await this.supabase
        .from('player_matches')
        .update({
          player_hcp: playerHandicap,
          opponent_hcp: opponentHandicap
        })
        .eq('id', playerMatchId);
      
      if (updateError) {
        console.error(`Error updating player handicaps for match ${playerMatchId}`);
        return createErrorResult(
          updateError,
          `Error updating player handicaps: ${updateError.message}`
        );
      }
      
      console.log(`Successfully updated handicaps for player_match ${playerMatchId}`);
      return createSuccessResult(null, 'Player match updated with HCPs');
    } catch (error) {
      console.error(`Unexpected error updating player handicaps for player_match ${playerMatchId}:`, error);
      return createErrorResult(
        error instanceof Error ? error : new Error(String(error) || 'Unknown error'),
        `Unexpected error updating player handicaps: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async _getTeeData(teeId: string, courseId: string): Promise<any | null> {
    try {
         // Get course_data for the specific tee and holes
         const { data: courseDataRows, error: courseDataError } = await this.supabase
         .from('course_data')
         .select('*')
         .eq('tee_id', teeId);
       
       if (courseDataError) {
         console.error(`Error fetching course data for course ${courseId}:`, courseDataError);
         return null;
       }
       
       return courseDataRows;
    } catch (error) {
      console.error(`Error in _getTeeData for course ${courseId}:`, error);
      return null;
    }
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
      // 1. Populate player matches for the entire week using the service
      try {
        await this.schedulerService.populateUpcomingWeekMatches(weekNumber);
      } catch (populateError) {
        console.error(`Error populating player matches for week ${weekNumber}:`, populateError);
        const error = populateError instanceof Error ? populateError : new Error(String(populateError));
        return createErrorResult(error, `Failed to populate player matches for week ${weekNumber}`);
      }

      // 2. Get all matches for the specified season and week to update HCPs
      const { data: matches, error: matchesError } = await this.supabase
        .from('matches')
        .select('id, course_id')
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
      let courseId = matches[0].course_id;

      // 3. Process each match to update handicaps
      for (const match of matches) {
        try {
          const { data: playerMatches, error: playerMatchesError } = await this.supabase
            .from('player_matches')
            .select('id,player_id, opponent_id, tee_id, nine_played, position')
            .eq('match_id', match.id);

          if (playerMatchesError) {
            console.error(`Error getting player matches for match ${match.id}:`, playerMatchesError);
            matchesWithErrors++;
            continue;
          }

          if (!playerMatches) continue;
        
          //all of the matches for this week are at the same coure and just on different nines.  
          //Find the course_id for all of the matches, Then look up the blue and white tees slope, par and rating
          //pass all of this information into the calculatePlayerHcp function
          
          
          if (!courseId) {
            console.error(`Course ID not found for match ${match.id}`);
            return createErrorResult(
              new Error('Course ID not found'),
              `Error fetching opponent data: Course ID not found`
            );
          }
          
          console.log('_updatePlayerHcp for players');
    
          let teeBluePlayed = "blue";
          let teeWhitePlayed = "white"; //those over 60 and pos 1-3 or any pos 4-6
          let teeYellowPlayed = "yellow"; //those over 70
          
          let teeBlueForCourse;
          let teeWhiteForCourse;
          let teeYellowForCourse;
          
          // First let's check if the course exists
          const { data: course, error: courseError } = await this.supabase
            .from('courses')
            .select('*')
            .eq('id', courseId)
            .maybeSingle();
            
          console.log(`Course check: ${course ? 'Found' : 'Not found'}, ID: ${courseId}`);
          if (course) {
            console.log(`Course details: ${JSON.stringify(course)}`);
          } else {
            // Note: We don't have permission to create courses due to RLS policies
            console.log(`Course ${courseId} doesn't exist - we'll use default values`);
          }
          
          if (courseError) {
            console.error(`Error fetching course ${courseId}:`, courseError);
          }
          
          // Now fetch the exact tees we need directly by both course_id and color
          console.log(`Fetching tees directly for course ${courseId}...`);
          const { data: tees, error: teesError } = await this.supabase
            .from('tees')
            .select('*')
            .eq('course_id', courseId);

          if (!tees || tees.length === 0) {
            console.error(`No tees found for course ${courseId}`);
            return createErrorResult(
              new Error('No tees found'),
              `Error fetching tees for course ${courseId}`
            );
          }
          for( const tee of tees){
            if(tee.color === 'blue'){
              teeBlueForCourse = tee;
            }
            if(tee.color === 'white'){
              teeWhiteForCourse = tee;
            }
            if(tee.color === 'yellow'){
              teeYellowForCourse = tee;
            }
          }
          // Check what we found
          
          console.log(`Direct tee queries - Blue: ${teeBlueForCourse ? 1 : 0}, White: ${teeWhiteForCourse ? 1 : 0}, Yellow: ${teeYellowForCourse ? 1 : 0}`);
          

        
          // Check if we have all required tees
          if (teeBlueForCourse && teeWhiteForCourse && teeYellowForCourse) {
            console.log(`Found tee for course ${courseId}: blue: ${teeBlueForCourse.color} (ID: ${teeBlueForCourse.id}, slope: ${teeBlueForCourse.slope}, rating: ${teeBlueForCourse.rating})`);
            console.log(`Found tee for course ${courseId}: white: ${teeWhiteForCourse.color} (ID: ${teeWhiteForCourse.id}, slope: ${teeWhiteForCourse.slope}, rating: ${teeWhiteForCourse.rating})`);
            console.log(`Found tee for course ${courseId}: yellow: ${teeYellowForCourse.color} (ID: ${teeYellowForCourse.id}, slope: ${teeYellowForCourse.slope}, rating: ${teeYellowForCourse.rating})`);
            

            let blueFrontCoursePar = 36;
            let blueBackCoursePar = 36;
            let whiteFrontCoursePar = 36;
            let whiteBackCoursePar = 36;
            let yellowFrontCoursePar = 36;
            let yellowBackCoursePar = 36;
            
            const teeBlueCourseData = await this._getTeeData(teeBlueForCourse.id, courseId);
            const teeWhiteCourseData = await this._getTeeData(teeWhiteForCourse.id, courseId);
            const teeYellowCourseData = await this._getTeeData(teeYellowForCourse.id, courseId);

            if (!teeBlueCourseData || !teeWhiteCourseData || !teeYellowCourseData) {
              console.error(`No tee data found for course ${courseId}`);
            }
            console.log(`Found course_data: tee ${teeBlueForCourse.id}, holes 1-18`, teeBlueCourseData);
            console.log(`Found course_data: tee ${teeWhiteForCourse.id}, holes 1-18`, teeWhiteCourseData);
            console.log(`Found course_data: tee ${teeYellowForCourse.id}, holes 1-18`, teeYellowCourseData);

            //add up par for each 9 holes for each tee FrontBlue, BackBlue, etc
            for(let i = 0; i < 9; i++){
              blueFrontCoursePar += teeBlueCourseData[i].par;
              blueBackCoursePar += teeBlueCourseData[i + 9].par;
              whiteFrontCoursePar += teeWhiteCourseData[i].par;
              whiteBackCoursePar += teeWhiteCourseData[i + 9].par;
              yellowFrontCoursePar += teeYellowCourseData[i].par;
              yellowBackCoursePar += teeYellowCourseData[i + 9].par;
            }
          

                      
            // Update HCP for each player in the match
            for (const playerMatch of playerMatches) {
              if (playerMatch.tee_id && playerMatch.player_id && playerMatch.opponent_id) {
                const player = await this._getPlayerIndexAndTee(playerMatch.player_id);
                const opponent = await this._getPlayerIndexAndTee(playerMatch.opponent_id);

                let courseToUse = teeBlueCourseData;
                let teePar = blueFrontCoursePar;
                if(playerMatch.nine_played === NinePlayed.Front){
                  if(player.tee_color === "blue"){
                    courseToUse = teeBlueCourseData;
                    teePar = blueFrontCoursePar;
                  }
                  if(player.tee_color === "white"){
                    courseToUse = teeWhiteCourseData;
                    teePar = whiteFrontCoursePar;
                  }
                  if(player.tee_color === "yellow"){
                    courseToUse = teeYellowCourseData;
                    teePar = yellowFrontCoursePar;
                  }
                }else{
                  if(player.tee_color === "blue"){
                    courseToUse = teeBlueCourseData;
                    teePar = blueBackCoursePar;
                  }
                  if(player.tee_color === "white"){
                    courseToUse = teeWhiteCourseData;
                    teePar = whiteBackCoursePar;
                  }
                  if(player.tee_color === "yellow"){
                    courseToUse = teeYellowCourseData;
                    teePar = yellowBackCoursePar;
                  }
                }
                
                await this._updatePlayerHcp(
                  playerMatch.id,
                  player.index,
                  opponent.index,
                  courseToUse.slope,
                  courseToUse.rating,
                  teePar                  
                );
              }
            }
          } else {
            console.error(`No tees found for course ${courseId}`);
          }
      } catch (error) {
        console.error(`Error processing match ${match.id} for HCP update:`, error);
        matchesWithErrors++;
      }
    }

    const processedCount = matches.length - matchesWithErrors;
      const message = `Successfully processed ${processedCount} matches for HCP update. ${matchesWithErrors} matches had errors.`;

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

  /**
   * Get a player's handicap index and the appropriate tee color based on age and team position
   * @param playerId Player ID to fetch data for
   * @returns Object containing index and tee_color
   */
  async _getPlayerIndexAndTee(playerId: string): Promise<{index: number, tee_color: string}> {
    try {
      const { data: playerData, error: playerError } = await this.supabase
        .from('players')
        .select('index, date_of_birth')
        .eq('id', playerId)
        .single();
      if (playerError) throw playerError;

      const {data: teamData, error: teamError} = await this.supabase
        .from('team_players')
        .select('position')
        .eq('player_id', playerId)
        .single();
      if (teamError) throw teamError;


      if (!playerData) {
        console.error(`Player not found for ID: ${playerId}`);
        return {index: -1, tee_color: ''};
      }

      if (!teamData) {
        console.error(`Team not found for player ID: ${playerId}`);
        return {index: -1, tee_color: ''};
      }

      if(!playerData.date_of_birth){
        console.error(`Player ${playerId} has no date of birth`);
        return {index: -1, tee_color: ''};
      }

      let age = new Date().getFullYear() - new Date(playerData.date_of_birth).getFullYear();

      if(teamData.position < 4){
        if(age >=70){
          return {index: playerData.index, tee_color: 'white'};
        }else{
          return {index: playerData.index, tee_color: 'blue'};
        }
      }else{
        if(age >=70){
          return {index: playerData.index, tee_color: 'yellow'};
        }else{
          return {index: playerData.index, tee_color: 'white'};
        }
      }
    } catch (error) {
      console.error(`Error getting player index for ID ${playerId}:`, error);
      return {index: -1, tee_color: ''};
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
             player_hcp,
             opponent_hcp,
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
           if (!pm.player_id || !pm.opponent_id || !pm.player_hcp || !pm.opponent_hcp || !pm.tee_id || !pm.nine_played || !playerTeamId) {
             console.warn(`Skipping player_match ${pm.id} due to missing critical data (player, opponent, index, tee, nine, or team).`);
             continue;
           }
 
           const player = pm.player as { id: string; index: number; name: string };
           const opponent = pm.opponent as { id: string; index: number; name: string };
 
 
           // 4. Fetch hole data for the specific nine to calculate par and get stroke indexes
           const startHole = pm.nine_played === NinePlayed.Front ? 1 : 10;
           const endHole = pm.nine_played === NinePlayed.Front ? 9 : 18;
 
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
 
 
 
           // 5. Calculate course handicap for each player
           const playerHandicap = pm.player_hcp;
           const opponentHandicap = pm.opponent_hcp;
 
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
