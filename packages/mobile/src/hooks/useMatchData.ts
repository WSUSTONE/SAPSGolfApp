import { supabaseClient } from '../services/supabaseClient';
import { CourseHole, Score, NinePlayed } from '@saps-golf/shared/';
import { useEffect, useState, useCallback } from 'react';
import { calculateNetScore, getPlayerStrokeCountForHole, getDifferentialStrokeIndexesForNine } from '../../../shared/src/utils/scoreCalculations';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './useAuth'; // Added useAuth

const getCourseData = async (courseName: string, teeId: string): Promise<CourseHole[]> => {
  if (!courseName) {
    console.error('getCourseData called without a courseName.');
    return []; // Or throw an error
  }

  console.log(`Fetching course data for: ${courseName}`);
  const { data, error } = await supabase
    .from('course_data')
    .select('id, course_name, hole_number, par, stroke_index, yardage, tee_id, course_id') // Columns from course_data for CourseHole
    .eq('course_name', courseName)
    .eq('tee_id', teeId) // Filter by tee_id
    .order('hole_number', { ascending: true });

  if (error) {
    console.error('Error fetching course data:', error);
    throw error; // Or return empty array / handle error appropriately
  }

  if (!data || data.length === 0) {
    console.warn(`No hole data found for course: ${courseName}. Returning empty array.`);
    return [];
  }
  
  // Ensure the fetched data conforms to the CourseHole interface
  return data.map(h => ({
    id: String(h.id),
    course: h.course_name, // Map course_name from table to course property in CourseHole
    hole_number: h.hole_number,
    par: h.par,
    stroke_index: h.stroke_index,
    yardage: h.yardage,
    tee_id: h.tee_id,
    course_id: h.course_id, // Include course_id if it's part of your CourseHole interface and selected
  }));
};

const getInitialScores = (holes: CourseHole[], allPlayers: PlayerScoringData[], matchId: string): Score[] => {
  console.warn(`getInitialScores called for ${holes.length} holes and ${allPlayers.length} players. Using placeholder data.`);
  const initialScores: Score[] = [];
  allPlayers.forEach(player => {
    holes.forEach(hole => {
      initialScores.push({
        hole_id: hole.id,
        player_id: player.player_id, // Use player_id from PlayerScoringData
        match_id: matchId,
        score: null,
        hole_number: hole.hole_number,
      });
    });
  });
  return initialScores;
};

interface UseMatchDataProps {
  matchId: string;
  playerId: string; // This is the current user's ID
  courseName?: string; // Optional, from route params
  initialNinePlayedProp?: NinePlayed; // Optional, from route params
}

const useMatchData = ({ matchId, playerId: currentUserId, courseName: courseNameFromProp, initialNinePlayedProp }: UseMatchDataProps) => {
  const { user } = useAuth(); 
  const [matchData, setMatchData] = useState<PlayerMatchInfo | null>(null); // Changed from PlayerMatch to PlayerMatchInfo for clarity
  const [allPlayersData, setAllPlayersData] = useState<PlayerScoringData[]>([]);
  const [holes, setHoles] = useState<CourseHole[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [currentRoundScores, setCurrentRoundScores] = useState<Record<string, number>>({}); 
  const [matchOpponentId, setMatchOpponentId] = useState<string | null>(null);
  const [initialNinePlayed, setInitialNinePlayed] = useState<NinePlayed>(NinePlayed.Front);
  const [resolvedCourseName, setResolvedCourseName] = useState<string>('');

  const loadOfflineScores = useCallback(async (playerIds: string[]) => {
    try {
      const offlineScoresKey = `offline_scores_${matchId}`;
      const storedScores = await AsyncStorage.getItem(offlineScoresKey);
      if (storedScores) {
        const parsedScores: Score[] = JSON.parse(storedScores);
        const relevantScores = parsedScores.filter(s => playerIds.includes(s.player_id));
        setScores(relevantScores);
        const newCurrentRoundScores: Record<string, number> = {};
        relevantScores.forEach(score => {
          newCurrentRoundScores[`${score.player_id}_${score.hole_id}`] = score.score;
        });
        setCurrentRoundScores(newCurrentRoundScores);
        console.log('[DEBUG] Loaded offline scores:', relevantScores);
      }
    } catch (e) {
      console.error('Failed to load offline scores:', e);
    }
  }, [matchId]);

  const fetchData = useCallback(async () => {
    console.log('[DEBUG] useMatchData fetchData triggered for matchId:', matchId, 'userId:', currentUserId);
    setLoading(true);
    setError(null);

    if (!matchId || !currentUserId) {
      setError(new Error('Match ID or User ID is missing.'));
      setLoading(false);
      return;
    }

    try {
      // 1. Fetch core match details from 'matches' table
      const { data: matchDetailsData, error: matchDetailsError } = await supabaseClient
        .from('matches')
        .select('id, home_team_id, away_team_id, course, week_number') 
        .eq('id', matchId)
        .single();

      if (matchDetailsError) throw matchDetailsError;
      if (!matchDetailsData) throw new Error('Match details not found.');

      const { home_team_id, away_team_id, course: matchCourseName } = matchDetailsData;
      const finalCourseName = courseNameFromProp || matchCourseName || 'Heron Lakes Golf Course';
      setResolvedCourseName(finalCourseName);

      // 2. Fetch team names
      const { data: teamsData, error: teamsError } = await supabaseClient
        .from('teams')
        .select('id, name')
        .in('id', [home_team_id, away_team_id]);
      
      if (teamsError) throw teamsError;
      const homeTeamName = teamsData?.find(t => t.id === home_team_id)?.name || 'Home Team';
      const awayTeamName = teamsData?.find(t => t.id === away_team_id)?.name || 'Away Team';

      // 3. Fetch team rosters (player_id, , and embedded player details)
      const fetchTeamRoster = async (teamId: string) => {
        // Explicitly type the expected shape of data from team_players join
        type TeamPlayerRosterEntry = {
          player_id: string;
          position: number;
          players: {
            id: string;
            name: string;
            index: number; // Changed from handicap to index
            tee_id?: string; // Add tee_id here
          } | null; // players can be null if join fails or player deleted
        };
        const { data, error } = await supabaseClient
          .from('team_players')
          .select(`
            player_id,
            position,
            players!team_players_player_id_fkey (id, name, index, tee_id)
          `)
          .eq('team_id', teamId);
        if (error) {
            console.error(`Error fetching roster for team ${teamId}:`, error);
            throw error;
        }
        const processedData = (data || []).map(tp => (
          {
            ...tp,
            players: Array.isArray(tp.players) ? tp.players[0] : tp.players
          }
        ));
        return (processedData as TeamPlayerRosterEntry[] | null) || [];
      };

      const homeTeamRoster = await fetchTeamRoster(home_team_id);
      const awayTeamRoster = await fetchTeamRoster(away_team_id);

      // 4. Identify current user's team, position, and opponent
      let currentUserTeamId: string | null = null;
      let currentUserPosition: number | null = null;
      let opponentPlayerId: string | null = null;
      let opponentPosition: number | null = null;
      let opponentTeamId: string | null = null;

      const findUserInRoster = (roster: Array<{player_id: string; position: number; players: any}>, teamId: string) => {
        const userEntry = roster.find(p => p.player_id === currentUserId);
        if (userEntry) {
          currentUserTeamId = teamId;
          currentUserPosition = userEntry.position;
        }
        return userEntry;
      };

      if (findUserInRoster(homeTeamRoster, home_team_id)) {
        const opponentEntry = awayTeamRoster.find(p => p.position === currentUserPosition);
        if (opponentEntry) {
          opponentPlayerId = opponentEntry.player_id;
          opponentPosition = opponentEntry.position;
          opponentTeamId = away_team_id;
        }
      } else if (findUserInRoster(awayTeamRoster, away_team_id)) {
        const opponentEntry = homeTeamRoster.find(p => p.position === currentUserPosition);
        if (opponentEntry) {
          opponentPlayerId = opponentEntry.player_id;
          opponentPosition = opponentEntry.position;
          opponentTeamId = home_team_id;
        }
      }

      if (!currentUserPosition) {
        console.error('Current user not found in match rosters. User ID:', currentUserId, 'Match ID:', matchId);
        console.log('Home Roster:', homeTeamRoster.map(p=>p.player_id));
        console.log('Away Roster:', awayTeamRoster.map(p=>p.player_id));
        throw new Error('Current user not found in match rosters.');
      }
      if (!opponentPlayerId) {
        console.warn(`Opponent not found for user ${currentUserId} with position ${currentUserPosition}. This might be a bye week or data issue.`);
      } 
      setMatchOpponentId(opponentPlayerId);
      
      // 5. Determine initialNinePlayed based on current user's position (temporary logic)
      let determinedNinePlayed: NinePlayed = NinePlayed.Front; 
      if (initialNinePlayedProp) {
        determinedNinePlayed = initialNinePlayedProp;
      } else if (currentUserPosition >= 1 && currentUserPosition <= 3) {
        determinedNinePlayed = NinePlayed.Front;
      } else if (currentUserPosition >= 4 && currentUserPosition <= 6) {
        determinedNinePlayed = NinePlayed.Back;
      }
      setInitialNinePlayed(determinedNinePlayed);

      // 6. Construct allPlayersData for current user and opponent
      // This must happen BEFORE fetching course data if tee_id comes from here
      const allPlayersForScoring: PlayerScoringData[] = [];
      const currentUserPlayerEntry = homeTeamRoster.find(p => p.player_id === currentUserId) || awayTeamRoster.find(p => p.player_id === currentUserId);
      let opponentIndex = 0;
      let currentUserIndex = 0;

      if (currentUserPlayerEntry && currentUserPlayerEntry.players && currentUserPosition !== null && currentUserTeamId) {
        currentUserIndex = currentUserPlayerEntry.players.index;
        allPlayersForScoring.push({
          id: currentUserPlayerEntry.player_id, // This is player_matches.id
          match_id: matchId,
          player_id: currentUserPlayerEntry.players.id, // Changed to use players.id from nested object
          name: currentUserPlayerEntry.players.name,
          handicap: currentUserPlayerEntry.players.index,
          team_id: currentUserTeamId,
          team_name: currentUserTeamId === home_team_id ? homeTeamName : awayTeamName,
          position: currentUserPosition,
          tee_id: currentUserPlayerEntry.players.tee_id || 'default_tee_id', // Use actual tee_id, fallback if necessary
          nine_played: determinedNinePlayed, // Use determinedNinePlayed
          entitledSIsForDifferential: [], // Placeholder
          directStrokeCountPerHole: {}, // Placeholder
        });
      }

      if (opponentPlayerId && opponentPosition !== null && opponentTeamId) {
        const opponentPlayerDetailsEntry = homeTeamRoster.find(p => p.player_id === opponentPlayerId) || awayTeamRoster.find(p => p.player_id === opponentPlayerId);
        if (opponentPlayerDetailsEntry && opponentPlayerDetailsEntry.players) {
          opponentIndex = opponentPlayerDetailsEntry.players.index;
          allPlayersForScoring.push({
            id: opponentPlayerDetailsEntry.player_id, // This is player_matches.id
            match_id: matchId,
            player_id: opponentPlayerDetailsEntry.players.id, // Changed to use players.id from nested object
            name: opponentPlayerDetailsEntry.players.name,
            handicap: opponentPlayerDetailsEntry.players.index,
            team_id: opponentTeamId,
            team_name: opponentTeamId === home_team_id ? homeTeamName : awayTeamName,
            position: opponentPosition,
            tee_id: opponentPlayerDetailsEntry.players.tee_id || 'default_tee_id', // Use actual tee_id for opponent
            nine_played: determinedNinePlayed, // Opponent plays the same nine by default
            entitledSIsForDifferential: [], // Placeholder
            directStrokeCountPerHole: {}, // Placeholder
          });
        }
      }

      // Now that allPlayersForScoring is populated, we can get the tee_id
      const currentUserActualTeeId = allPlayersForScoring.find(p => p.player_id === currentUserId)?.tee_id;
      if (!currentUserActualTeeId) {
        console.warn("Warning: Current user's tee_id not found after populating allPlayersForScoring. Using 'default_tee_id'. This might lead to incorrect course data.");
        // Fallback to a default tee_id if necessary, or handle error more strictly
      }
      const all18CourseHoles: CourseHole[] = await getCourseData(finalCourseName, currentUserActualTeeId || 'default_tee_id');
      
      // Select the 9 holes for the current ninePlayed (for display and initial score objects)
      const nineHolesForDisplayAndInitialScores = determinedNinePlayed === NinePlayed.Front 
        ? all18CourseHoles.slice(0, 9) 
        : all18CourseHoles.slice(9, 18);

      // Stroke calculation logic moved after all necessary data is prepared
      for (const player of allPlayersForScoring) {
        const playerDirectStrokes: { [holeNumber: number]: number } = {};
        for (const hole of all18CourseHoles) {
          playerDirectStrokes[hole.hole_number] = getPlayerStrokeCountForHole(
            Number(player.handicap), // Ensure handicap is a number
            hole.stroke_index  // stroke_index from CourseHole
          );
        }
        player.directStrokeCountPerHole = playerDirectStrokes;
      }

      if (allPlayersForScoring.length === 2) {
        const player1 = allPlayersForScoring[0];
        const player2 = allPlayersForScoring[1];
        const p1Handicap = Number(player1.handicap); // Assuming player1 is currentUser
        const p2Handicap = Number(player2.handicap); // Assuming player2 is opponent

        if (isNaN(p1Handicap) || isNaN(p2Handicap)) {
          console.warn(`Invalid handicap data for ${player1.name} (${p1Handicap}) or ${player2.name} (${p2Handicap}). Cannot calculate differential strokes.`);
          player1.entitledSIsForDifferential = [];
          player2.entitledSIsForDifferential = [];
        } else {
          const sIsForCurrentNine = nineHolesForDisplayAndInitialScores.map(h => h.stroke_index);

          // Calculate SIs on which Player 1 (currentUser) gets strokes from Player 2 (opponent)
          player1.entitledSIsForDifferential = getDifferentialStrokeIndexesForNine(
            p1Handicap,
            p2Handicap,
            sIsForCurrentNine,
            determinedNinePlayed === NinePlayed.Front ? 'front' : 'back'
          );

          // Calculate SIs on which Player 2 (opponent) gets strokes from Player 1 (currentUser)
          player2.entitledSIsForDifferential = getDifferentialStrokeIndexesForNine(
            p2Handicap,
            p1Handicap,
            sIsForCurrentNine,
            determinedNinePlayed === NinePlayed.Front ? 'front' : 'back'
          );
        }
      }

      setAllPlayersData(allPlayersForScoring);

      // 7. Set up holes for display and initial scores (all18CourseHoles and nineHolesForDisplayAndInitialScores are already defined)
      setHoles(nineHolesForDisplayAndInitialScores);

      const initialScores = getInitialScores(nineHolesForDisplayAndInitialScores, allPlayersForScoring, matchId);
      setScores(initialScores);
      
      await loadOfflineScores(allPlayersForScoring.map(p => p.id));

      // Set a minimal matchData state, if needed by other components for context
      if (currentUserPlayerEntry?.players) {
        setMatchData({
          id: currentUserPlayerEntry.players.id, // This is the player_match record id
          match_id: matchId,
          player_id: currentUserId,
          name: currentUserPlayerEntry.players.name, // Changed from player_name
          team_id: currentUserTeamId || '',
          team_name: currentUserTeamId === home_team_id ? homeTeamName : awayTeamName,
          handicap: currentUserPlayerEntry.players.index,
          position: currentUserPosition || undefined,
          tee_id: currentUserPlayerEntry.players.tee_id || currentUserActualTeeId || 'default_tee_id', // Add tee_id
          nine_played: determinedNinePlayed, // Add nine_played
        });
      }

    } catch (e) {
      console.error('Error in useMatchData fetchData:', e);
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [matchId, currentUserId, courseNameFromProp, initialNinePlayedProp, loadOfflineScores]);

  useEffect(() => {
    if (user) { 
        fetchData();
    }
  }, [fetchData, user]);

  const reloadData = () => {
    fetchData();
  };

  const updateScore = useCallback(async (playerId: string, holeNumber: number, newRawScore: number | null) => {
    const holeToUpdate = holes.find(h => h.hole_number === holeNumber);
    if (!holeToUpdate) {
      console.error(`[updateScore] Hole ${holeNumber} not found in current nine. Cannot update score.`);
      return;
    }
    const holeIdToUpdate = holeToUpdate.id;

    const scoreIndex = scores.findIndex(s => s.hole_id === holeIdToUpdate && s.player_id === playerId);
    let newScores = [...scores];

    const scoreData: Score = {
      match_id: matchId!,
      player_id: playerId,
      hole_id: holeIdToUpdate,
      hole_number: holeNumber, // Storing hole number for convenience
      score: newRawScore,
      // net_score and points can be calculated or set later if needed by other functions
    };

    if (scoreIndex > -1) {
      newScores[scoreIndex] = { ...newScores[scoreIndex], ...scoreData }; // Ensure all fields are updated
    } else {
      newScores.push(scoreData);
    }
    setScores(newScores);

    // Update currentRoundScores for immediate UI reflection if ScorecardScreen uses it directly
    const newCurrentRoundScores: Record<string, number> = {};
    newScores.forEach(score => {
      if (score.score !== null) { // Ensure score is not null before assigning
        newCurrentRoundScores[`${score.player_id}_${score.hole_id}`] = score.score;
      }
    });
    setCurrentRoundScores(newCurrentRoundScores);

    // Persist to AsyncStorage
    AsyncStorage.setItem(`offline_scores_${matchId}`, JSON.stringify(newScores))
      .catch(err => console.error('Failed to save score offline (in updateScore):', err));

    // Optional: Log net score for debugging, but actual stroke count is needed for real net score
    if (newRawScore !== null) {
      const netScore = calculateNetScore(newRawScore, 0); // Placeholder stroke count
      console.log(`[DEBUG] Updated score for player ${playerId}, hole ${holeNumber}: ${newRawScore}, Placeholder Net: ${netScore}`);
    }
  }, [matchId, holes, scores]);

  const syncScoresWithSupabase = useCallback(async () => {
    const scoresToSync = scores.filter(s => s.score !== null);
    if (scoresToSync.length === 0) {
      console.log('No scores to sync.');
      return;
    }
    console.log('[DEBUG] Attempting to sync scores:', scoresToSync);

    const recordsToUpsert = scoresToSync.map(s => ({
      match_id: matchId,
      player_id: s.player_id,
      hole_number: holes.find(h => h.id === s.hole_id)?.hole_number, // Corrected to hole_number
      score: s.score,
      round_type: initialNinePlayed, 
    })).filter(r => r.hole_number !== undefined); 

    if (recordsToUpsert.length === 0) {
        console.log('No valid records to upsert after mapping.');
        return;
    }
    console.log('[DEBUG] Records to upsert to scores_rounds:', recordsToUpsert);

    const { error: insertError } = await supabaseClient
      .from('scores_rounds') 
      .upsert(recordsToUpsert, {
        onConflict: 'match_id, player_id, hole_number, round_type', 
      });

    if (insertError) {
      console.error('Error syncing scores with Supabase:', insertError);
      throw insertError;
      console.error('Error syncing scores with Supabase:', upsertError);
      throw upsertError;
    } else {
      console.log('Scores synced successfully with Supabase.');
    }
  }, [scores, matchId, holes, initialNinePlayed]);

  return {
    matchData,
    allPlayersData,
    holes,
    scores,
    loading,
    error,
    reloadData,
    updateScore,
    currentRoundScores, 
    matchOpponentId,    
    initialNinePlayed,  
    resolvedCourseName, 
    syncScoresWithSupabase, 
  };
};

export default useMatchData;
