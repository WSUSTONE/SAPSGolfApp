import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useAuth } from '../../contexts/AuthContext';
import { useServiceFactory } from '../../contexts/ServiceContext';
import { MatchStatus, NinePlayed, PlayerMatchExtended } from '@saps-golf/shared';
import { 
  Hole, 
  PlayerScores,
  HoleNumber,
  createEmptyScores
} from '@saps-golf/shared/types/scoreTypes';
import { getStrokeCountsPerHole, getFullHandicapStrokeCountsPerHole, calculateHolePoints, calculateNetScore, calculateTotalPoints } from '@saps-golf/shared/utils/scoreCalculations';
import { ScoreRow } from './ScoreRow';
import { PointsRow } from './PointsRow';

interface MatchScorecardState {
  loading: boolean;
  saving: boolean;
  error: string | null;
  saveError: string | null;
  playerMatch: PlayerMatchExtended;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  canEditScores: boolean;
  holes: Hole[]; // Extend Hole type to ensure strokeIndex is present
  pendingSaves: Record<string, boolean>;
  showSaveSuccess: boolean;
  showSaveError: boolean;
  editingScore: {
    holeNumber: HoleNumber;
    score: string;
    playerId?: string;
  } | null;
  playerConfirmed: boolean;
  opponentConfirmed: boolean;
  confirming: boolean;
}

const MatchScorecard: React.FC = (): React.ReactElement | null => {
  const { id: playerMatchId } = useParams<{ id: string }>();
  const { user, player, isLinked, isAdmin: userIsAdmin } = useAuth();
  const serviceFactory = useServiceFactory();
  const navigate = useNavigate();



  const [state, setState] = useState<MatchScorecardState>({
    loading: true,
    saving: false,
    error: null,
    saveError: null,
    playerMatch: null as unknown as PlayerMatchExtended,
    playerScores: createEmptyScores(),
    opponentScores: createEmptyScores(),
    canEditScores: false,
    holes: [],
    pendingSaves: {},
    showSaveSuccess: false,
    showSaveError: false,
    editingScore: null,
    playerConfirmed: false,
    opponentConfirmed: false,
    confirming: false,
  });
  
  const { playerMatch, playerScores, opponentScores, holes, loading, error, saveError } = state;
  
  const updateState = useCallback((newState: Partial<MatchScorecardState> | ((prev: MatchScorecardState) => Partial<MatchScorecardState>)): void => {
    setState(prev => ({
      ...prev,
      ...(typeof newState === 'function' ? newState(prev) : newState)
    }));
  }, []);

  // Fetch all data needed for the scorecard
  const fetchMatchData = useCallback(async () => {
    if (!user || !playerMatchId) return;

    updateState({ loading: true, error: null });

    try {
      // Use admin status from AuthContext (which properly checks the admins table)
      const isAdmin = userIsAdmin;
      console.log('Admin status for scorecard:', { userId: user.id, role: user.role, isAdmin, userIsAdmin });

      // 1. Fetch the player match data by ID
      console.log('Fetching player match data for ID:', playerMatchId);
      const playerMatchData = await serviceFactory.getMatchesService().getPlayerMatchById(playerMatchId);
      
      console.log('Player match data fetched:', {
        found: !!playerMatchData,
        player_name: playerMatchData?.player_name,
        opponent_name: playerMatchData?.opponent_name,
        player_handicap: playerMatchData?.player_handicap,
        opponent_handicap: playerMatchData?.opponent_handicap,
        course_id: playerMatchData?.course_id,
        tee_id: playerMatchData?.tee_id,
        nine_played: playerMatchData?.nine_played
      });
      
      if (!playerMatchData) {
        console.warn('No player match data found for ID:', playerMatchId);
        updateState({ loading: false, error: 'Player match not found' });
        return;
      }

      // 2. Fetch course holes for the match
      const courseHoles = await serviceFactory.getMatchesService().getCourseHoles(
        playerMatchData.course_id,
        playerMatchData.tee_id,
        playerMatchData.nine_played
      );

      if (!courseHoles || courseHoles.length === 0) {
        updateState({ loading: false, error: 'No holes found for this match' });
        return;
      }

      // 3. Determine match completion status from playerMatchData
      // Check for completed status (handle both enum and string values)
      const statusString = playerMatchData?.status as string;
      const isMatchCompleted = statusString === 'Completed' || statusString === 'completed';
      
      // For completed matches, both players are considered confirmed if they have scores
      const hasPlayerScores = !!(playerMatchData?.gross_score && playerMatchData?.net_score);
      const playerConfirmed = isMatchCompleted && hasPlayerScores;
      const opponentConfirmed = isMatchCompleted && hasPlayerScores;
      
      console.log('Match status determined:', {
        status: playerMatchData?.status,
        isCompleted: isMatchCompleted,
        hasScores: hasPlayerScores,
        playerConfirmed,
        opponentConfirmed
      });

      // 4. Get all scores for this match using ScoreService
      console.log('Fetching scores for player match ID:', playerMatchId);
      const scoreService = serviceFactory.getScoreService();
      const matchScoresResponse = await scoreService.getMatchScores(playerMatchId);
      
      console.log('Score fetch response:', {
        success: matchScoresResponse.success,
        has_data: !!matchScoresResponse.data,
        error: matchScoresResponse.error,
        player_scores_count: matchScoresResponse.data?.player ? Object.keys(matchScoresResponse.data.player).length : 0,
        opponent_scores_count: matchScoresResponse.data?.opponent ? Object.keys(matchScoresResponse.data.opponent).length : 0
      });
      
      if (!matchScoresResponse.success || !matchScoresResponse.data) {
        console.warn('Score fetching failed:', matchScoresResponse.error);
        updateState({ loading: false, error: matchScoresResponse.error || 'Failed to load scores' });
        return;
      }
      // Use the match scores directly as they should already be in the correct format
      const matchScores = matchScoresResponse.data;
      const playerScores = matchScores.player || createEmptyScores();
      const opponentScores = matchScores.opponent || createEmptyScores();

      // Allow editing if user is admin or is one of the players in the match
      const isPlayerInMatch = (isLinked && player?.id && 
                              (playerMatchData.player_id === player.id || 
                               playerMatchData.opponent_id === player.id));
      
      // Transform CourseHole[] to Hole[] format
      const transformedHoles: Hole[] = courseHoles.map(courseHole => ({
        number: courseHole.hole_number,
        par: courseHole.par,
        strokeIndex: courseHole.stroke_index,
        yards: courseHole.yardage,
      }));
      
      // Determine if scores can be edited
      // Scores can only be edited if:
      // 1. User is admin or player in match AND
      // 2. Match is not completed (status is not 'Completed') AND
      // 3. Both players haven't confirmed their scores
      const canEdit: boolean = !!(isAdmin || isPlayerInMatch) && !isMatchCompleted && !(playerConfirmed && opponentConfirmed);
      
      console.log('Scorecard edit permissions:', {
        isAdmin,
        isPlayerInMatch,
        isMatchCompleted,
        playerConfirmed,
        opponentConfirmed,
        canEdit
      });
      
      updateState({
        loading: false,
        playerMatch: playerMatchData,
        playerScores,
        opponentScores,
        canEditScores: canEdit,
        holes: transformedHoles,
        pendingSaves: {},
        showSaveSuccess: false,
        showSaveError: false,
        editingScore: null,
        // Set confirmation states from database
        playerConfirmed,
        opponentConfirmed,
      });
    } catch (error) {
      console.error('Error fetching match data:', error);
      updateState({
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to load match data. Please try again.',
      });
    }
  }, [playerMatchId, user, serviceFactory]);

  useEffect(() => {
    if (user) {
      fetchMatchData();
    }
  }, [fetchMatchData, user]);

  // Update canEditScores when confirmation states change
  useEffect(() => {
    if (!playerMatch || !user) return;
    
    const isAdmin = userIsAdmin;
    const isPlayerInMatch = (isLinked && player?.id && 
                              (playerMatch.player_id === player.id || 
                               playerMatch.opponent_id === player.id));
    const bothConfirmed = state.playerConfirmed && state.opponentConfirmed;
    
    // Scores can only be edited if:
    // 1. User is admin or player in match AND
    // 2. Both players haven't confirmed (match not finalized)
    const canEdit: boolean = !!(isAdmin || isPlayerInMatch) && !bothConfirmed;
    
    // Only update if the value has changed to avoid unnecessary re-renders
    if (state.canEditScores !== canEdit) {
      updateState(prev => ({
        ...prev,
        canEditScores: canEdit
      }));
    }
  }, [playerMatch, user, state.playerConfirmed, state.opponentConfirmed, state.canEditScores, updateState]);

  // Save scores using ScoreService
  const handleScoreSave = useCallback(async (holeNumber: HoleNumber, score: number | string | null, playerId: string): Promise<void> => {
    const scoreValue = typeof score === 'string' ? parseInt(score, 10) : score;
    if (!playerMatch) return;
    
    const isPlayer = playerId === playerMatch.player_id;
    const saveKey = `hole-${holeNumber}-${playerId}`;
    
    // Update local state optimistically
    updateState(prev => {
      // Create updated scores object
      const updatedScores = {
        ...(isPlayer ? prev.playerScores : prev.opponentScores),
        [holeNumber]: scoreValue
      };
      
      return {
        ...prev,
        pendingSaves: {
          ...prev.pendingSaves,
          [saveKey]: true
        },
        ...(isPlayer 
          ? { playerScores: updatedScores as PlayerScores }
          : { opponentScores: updatedScores as PlayerScores })
      };
    });
    
    try {
      // Save to the server
      const updateResult = await serviceFactory.getScoreService().updateScore({
        matchId: playerMatchId || '', // Use player_match_id, not match_id
        holeNumber,
        score: scoreValue,
        isPlayer: playerId === playerMatch.player_id,
        userId: user?.id
      });
      
      if (!updateResult.success) {
        throw new Error(updateResult.error || 'Failed to save score');
      }
      
      // Calculate and update match points after successful score save
      try {
        // Get current scores after the update
        const currentPlayerScores = isPlayer 
          ? { ...state.playerScores, [holeNumber]: scoreValue }
          : state.playerScores;
        const currentOpponentScores = isPlayer 
          ? state.opponentScores
          : { ...state.opponentScores, [holeNumber]: scoreValue };
        
        // Calculate hole-by-hole points and net totals
        const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
        let playerNetTotal = 0;
        let opponentNetTotal = 0;
        
        holes.forEach((hole, index) => {
          const holeNum = hole.number || (index + 1);
          const playerScore = currentPlayerScores[holeNum as HoleNumber] || 0;
          const opponentScore = currentOpponentScores[holeNum as HoleNumber] || 0;
          
          if (playerScore > 0 && opponentScore > 0) {
            // Calculate net scores
            const playerStrokes = playerStrokeCounts.get(holeNum) || 0;
            const opponentStrokes = opponentStrokeCounts.get(holeNum) || 0;
            
            const playerNetScore = calculateNetScore(playerScore, playerStrokes);
            const opponentNetScore = calculateNetScore(opponentScore, opponentStrokes);
            
            // Add to net totals
            playerNetTotal += playerNetScore;
            opponentNetTotal += opponentNetScore;
            
            // Calculate hole points
            const holePoints = calculateHolePoints(playerNetScore, opponentNetScore);
            holePointsArray.push(holePoints);
          } else {
            // No points for incomplete holes
            holePointsArray.push({ player1Points: 0, player2Points: 0 });
          }
        });
        
        // Calculate total match points using the proper function
        const totalPoints = calculateTotalPoints(holePointsArray, playerNetTotal, opponentNetTotal);
        
        // Update match points in database
        const pointsUpdateResult = await serviceFactory.getScoreService().updateMatchPoints(
          playerMatchId || '',
          totalPoints.player1Points,
          totalPoints.player2Points
        );
        
        if (!pointsUpdateResult.success) {
          console.warn('Failed to update match points:', pointsUpdateResult.error);
        }
      } catch (pointsError) {
        console.error('Error calculating/updating match points:', pointsError);
        // Don't fail the score save if points update fails
      }
      
      // Update state to show success and clear editing state
      updateState(prev => ({
        ...prev,
        pendingSaves: {
          ...prev.pendingSaves,
          [saveKey]: false
        },
        showSaveSuccess: true,
        editingScore: null // Clear editing state to exit input mode
      }));
      
      // Hide success message after 3 seconds
      setTimeout(() => {
        updateState(prev => ({
          ...prev,
          showSaveSuccess: false
        }));
      }, 3000);
      
    } catch (error) {
      console.error('Error saving score:', error);
      updateState(prev => ({
        ...prev,
        pendingSaves: {
          ...prev.pendingSaves,
          [saveKey]: false
        },
        saveError: 'Failed to save score. Please try again.',
        showSaveError: true
      }));
    }
  }, [playerMatch, serviceFactory, updateState]);

  // Handle scorecard confirmation
  const handleConfirmScorecard = useCallback(async (playerType: 'player' | 'opponent'): Promise<void> => {
    if (!playerMatch || !user) return;
    
    updateState(prev => ({ ...prev, confirming: true }));
    
    try {
      // Update local state first
      const newPlayerConfirmed = playerType === 'player' ? true : state.playerConfirmed;
      const newOpponentConfirmed = playerType === 'opponent' ? true : state.opponentConfirmed;
      
      updateState(prev => ({
        ...prev,
        [playerType === 'player' ? 'playerConfirmed' : 'opponentConfirmed']: true
      }));
      
      // Check if both players have now confirmed
      const bothConfirmed = newPlayerConfirmed && newOpponentConfirmed;
        
      if (bothConfirmed) {
        // Calculate totals for database update
        let playerGrossTotal = 0;
        let playerNetTotal = 0;
        let opponentGrossTotal = 0;
        let opponentNetTotal = 0;
        
        // Calculate stroke counts for match play points (head-to-head)
        const strokeIndexes = holes.map(h => (h as any).stroke_index || h.strokeIndex);
        
        // Convert 18-hole handicaps to 9-hole handicaps for stroke calculations
        // For 9-hole play, handicap is roughly half of 18-hole handicap, rounded to nearest integer
        const playerNineHoleHandicap = playerMatch?.player_handicap != null 
          ? Math.round(playerMatch.player_handicap / 2) 
          : 0;
        const opponentNineHoleHandicap = playerMatch?.opponent_handicap != null 
          ? Math.round(playerMatch.opponent_handicap / 2) 
          : 0;
        
        const playerMatchPlayStrokeMap = playerNineHoleHandicap > 0 && opponentNineHoleHandicap >= 0 && holes.length
          ? getStrokeCountsPerHole(
              playerNineHoleHandicap,
              opponentNineHoleHandicap,
              strokeIndexes
            )
          : new Map<number, number>();
          
        const opponentMatchPlayStrokeMap = opponentNineHoleHandicap > 0 && playerNineHoleHandicap >= 0 && holes.length
          ? getStrokeCountsPerHole(
              opponentNineHoleHandicap,
              playerNineHoleHandicap,
              strokeIndexes
            )
          : new Map<number, number>();
        
        // Calculate stroke counts for net scores (full course handicap)
        const playerFullHandicapStrokeMap = playerNineHoleHandicap > 0 && holes.length
          ? getFullHandicapStrokeCountsPerHole(
              playerNineHoleHandicap,
              strokeIndexes
            )
          : new Map<number, number>();
          
        const opponentFullHandicapStrokeMap = opponentNineHoleHandicap > 0 && holes.length
          ? getFullHandicapStrokeCountsPerHole(
              opponentNineHoleHandicap,
              strokeIndexes
            )
          : new Map<number, number>();
        
        // For back nine players, we need to remap the stroke counts from 1-9 to actual hole numbers 10-18
        const remapStrokeCountsForBackNine = (strokeMap: Map<number, number>): Map<number, number> => {
          if (playerMatch.nine_played !== 'back') return strokeMap;
          
          const remappedMap = new Map<number, number>();
          strokeMap.forEach((strokes, holeNum) => {
            // Map hole numbers 1-9 to 10-18 for back nine
            remappedMap.set(holeNum + 9, strokes);
          });
          return remappedMap;
        };
        
        const playerFullHandicapStrokeMapFinal = remapStrokeCountsForBackNine(playerFullHandicapStrokeMap);
        const opponentFullHandicapStrokeMapFinal = remapStrokeCountsForBackNine(opponentFullHandicapStrokeMap);
        const playerMatchPlayStrokeMapFinal = remapStrokeCountsForBackNine(playerMatchPlayStrokeMap);
        const opponentMatchPlayStrokeMapFinal = remapStrokeCountsForBackNine(opponentMatchPlayStrokeMap);
        
        holes.forEach((hole, index) => {
          const holeNum = hole.number || (index + 1);
          
          // Fix for back nine players: Map actual hole numbers to UI hole numbers
          const scoreKey = playerMatch.nine_played === NinePlayed.Back 
            ? ((holeNum - 9) as HoleNumber) // Map holes 10-18 to 1-9
            : (holeNum as HoleNumber);      // Keep holes 1-9 as is
          
          const playerScore = playerScores[scoreKey] || 0;
          const opponentScore = opponentScores[scoreKey] || 0;
          
          if (playerScore > 0) {
            playerGrossTotal += playerScore;
            // Use full handicap strokes for net score calculation
            const playerStrokes = playerFullHandicapStrokeMapFinal.get(holeNum) || 0;
            playerNetTotal += calculateNetScore(playerScore, playerStrokes);
          }
          
          if (opponentScore > 0) {
            opponentGrossTotal += opponentScore;
            // Use full handicap strokes for net score calculation
            const opponentStrokes = opponentFullHandicapStrokeMapFinal.get(holeNum) || 0;
            opponentNetTotal += calculateNetScore(opponentScore, opponentStrokes);
          }
        });
        
        // Calculate final match points
        const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
        let playerMatchPlayNetTotal = 0;
        let opponentMatchPlayNetTotal = 0;
        
        holes.forEach((hole, index) => {
          const holeNum = hole.number || (index + 1);
          
          // Fix for back nine players: Map actual hole numbers to UI hole numbers
          const scoreKey = playerMatch.nine_played === NinePlayed.Back 
            ? ((holeNum - 9) as HoleNumber) // Map holes 10-18 to 1-9
            : (holeNum as HoleNumber);      // Keep holes 1-9 as is
          
          const playerScore = playerScores[scoreKey] || 0;
          const opponentScore = opponentScores[scoreKey] || 0;
          
          if (playerScore > 0 && opponentScore > 0) {
            // Use head-to-head strokes for match play points calculation
            const playerStrokes = playerMatchPlayStrokeMapFinal.get(holeNum) || 0;
            const opponentStrokes = opponentMatchPlayStrokeMapFinal.get(holeNum) || 0;
            
            const playerNet = calculateNetScore(playerScore, playerStrokes);
            const opponentNet = calculateNetScore(opponentScore, opponentStrokes);
            
            // Add to match play net totals for overall comparison
            playerMatchPlayNetTotal += playerNet;
            opponentMatchPlayNetTotal += opponentNet;
            
            const holePoints = calculateHolePoints(playerNet, opponentNet);
            holePointsArray.push(holePoints);
          } else {
            holePointsArray.push({ player1Points: 0, player2Points: 0 });
          }
        });
        
        // Use match play net totals for points calculation (not full handicap net totals)
        const totalPoints = calculateTotalPoints(holePointsArray, playerMatchPlayNetTotal, opponentMatchPlayNetTotal);
        
        // Complete the match in the database
        // Note: For now, we'll use the same match structure. In a full implementation,
        // we'd need to query for the opponent's player_match record ID
        const completeResult = await serviceFactory.getScoreService().completeMatch({
          playerMatchId: playerMatchId || '',
          opponentMatchId: playerMatch.opponent_id || '', // Using opponent_id as fallback
          playerGrossTotal,
          playerNetTotal,
          opponentGrossTotal,
          opponentNetTotal,
          playerPoints: totalPoints.player1Points,
          opponentPoints: totalPoints.player2Points
        });
        
        if (!completeResult.success) {
          throw new Error(completeResult.error || 'Failed to complete match');
        }
        
        // Log detailed match completion data for verification
        console.log('🏌️ MATCH COMPLETED - Both Players Confirmed:', {
          playerMatchId: playerMatchId,
          opponentMatchId: playerMatch.opponent_id,
          playerData: {
            name: playerMatch.player_name,
            grossTotal: playerGrossTotal,
            netTotal: playerNetTotal,
            points: totalPoints.player1Points
          },
          opponentData: {
            name: playerMatch.opponent_name,
            grossTotal: opponentGrossTotal,
            netTotal: opponentNetTotal,
            points: totalPoints.player2Points
          },
          databaseResult: completeResult.data
        });
        
        // Refresh match data to get updated status and make scorecard read-only
        await fetchMatchData();
      }
      
      updateState(prev => ({ ...prev, confirming: false }));
    } catch (error) {
      console.error('Error confirming scorecard:', error);
      updateState(prev => ({ ...prev, confirming: false }));
    }
  }, [playerMatch, user, state.playerConfirmed, state.opponentConfirmed, updateState, playerMatchId, holes, playerScores, opponentScores, calculateNetScore, calculateHolePoints, calculateTotalPoints, serviceFactory]);

  // Handle admin confirmation of both scorecards
  const handleAdminConfirmBoth = useCallback(async (): Promise<void> => {
    if (!playerMatch || !user || user.role !== 'admin') return;
    
    updateState(prev => ({ ...prev, confirming: true }));
    
    try {
      // Calculate totals for database update (same logic as individual confirmation)
      let playerGrossTotal = 0;
      let playerNetTotal = 0;
      let opponentGrossTotal = 0;
      let opponentNetTotal = 0;
      
      // Calculate stroke counts for match play points (head-to-head)
      const strokeIndexes = holes.map(h => (h as any).stroke_index || h.strokeIndex);
        
      // Convert 18-hole handicaps to 9-hole handicaps for stroke calculations
      // For 9-hole play, handicap is roughly half of 18-hole handicap, rounded to nearest integer
      const playerNineHoleHandicap = playerMatch?.player_handicap != null 
        ? Math.round(playerMatch.player_handicap / 2) 
        : 0;
      const opponentNineHoleHandicap = playerMatch?.opponent_handicap != null 
        ? Math.round(playerMatch.opponent_handicap / 2) 
        : 0;
        
      const playerMatchPlayStrokeMap = playerNineHoleHandicap > 0 && opponentNineHoleHandicap >= 0 && holes.length
        ? getStrokeCountsPerHole(
            playerNineHoleHandicap,
            opponentNineHoleHandicap,
            strokeIndexes
          )
        : new Map<number, number>();
        
      const opponentMatchPlayStrokeMap = opponentNineHoleHandicap > 0 && playerNineHoleHandicap >= 0 && holes.length
        ? getStrokeCountsPerHole(
            opponentNineHoleHandicap,
            playerNineHoleHandicap,
            strokeIndexes
          )
        : new Map<number, number>();
      
      // Calculate stroke counts for net scores (full course handicap)
      const playerFullHandicapStrokeMap = playerNineHoleHandicap > 0 && holes.length
        ? getFullHandicapStrokeCountsPerHole(
            playerNineHoleHandicap,
            strokeIndexes
          )
        : new Map<number, number>();
        
      const opponentFullHandicapStrokeMap = opponentNineHoleHandicap > 0 && holes.length
        ? getFullHandicapStrokeCountsPerHole(
            opponentNineHoleHandicap,
            strokeIndexes
          )
        : new Map<number, number>();
      
      // For back nine players, we need to remap the stroke counts from 1-9 to actual hole numbers 10-18
      const remapStrokeCountsForBackNine = (strokeMap: Map<number, number>): Map<number, number> => {
        if (playerMatch.nine_played !== 'back') return strokeMap;
        
        const remappedMap = new Map<number, number>();
        strokeMap.forEach((strokes, holeNum) => {
          // Map hole numbers 1-9 to 10-18 for back nine
          remappedMap.set(holeNum + 9, strokes);
        });
        return remappedMap;
      };
      
      const playerFullHandicapStrokeMapFinal = remapStrokeCountsForBackNine(playerFullHandicapStrokeMap);
      const opponentFullHandicapStrokeMapFinal = remapStrokeCountsForBackNine(opponentFullHandicapStrokeMap);
      const playerMatchPlayStrokeMapFinal = remapStrokeCountsForBackNine(playerMatchPlayStrokeMap);
      const opponentMatchPlayStrokeMapFinal = remapStrokeCountsForBackNine(opponentMatchPlayStrokeMap);
      
      holes.forEach((hole, index) => {
        const holeNum = hole.number || (index + 1);
        
        // Fix for back nine players: Map actual hole numbers to UI hole numbers
        const scoreKey = playerMatch.nine_played === 'back' 
          ? ((holeNum - 9) as HoleNumber) // Map holes 10-18 to 1-9
          : (holeNum as HoleNumber);      // Keep holes 1-9 as is
        
        const playerScore = playerScores[scoreKey] || 0;
        const opponentScore = opponentScores[scoreKey] || 0;
        
        if (playerScore > 0) {
          playerGrossTotal += playerScore;
          // Use full handicap strokes for net score calculation
          const playerStrokes = playerFullHandicapStrokeMapFinal.get(holeNum) || 0;
          playerNetTotal += calculateNetScore(playerScore, playerStrokes);
        }
        
        if (opponentScore > 0) {
          opponentGrossTotal += opponentScore;
          // Use full handicap strokes for net score calculation
          const opponentStrokes = opponentFullHandicapStrokeMapFinal.get(holeNum) || 0;
          opponentNetTotal += calculateNetScore(opponentScore, opponentStrokes);
        }
      });
      
      // Calculate final match points
      const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
      let playerMatchPlayNetTotal = 0;
      let opponentMatchPlayNetTotal = 0;
      
      holes.forEach((hole, index) => {
        const holeNum = hole.number || (index + 1);
        
        // Fix for back nine players: Map actual hole numbers to UI hole numbers
        const scoreKey = playerMatch.nine_played === NinePlayed.Back 
          ? ((holeNum - 9) as HoleNumber) // Map holes 10-18 to 1-9
          : (holeNum as HoleNumber);      // Keep holes 1-9 as is
        
        const playerScore = playerScores[scoreKey] || 0;
        const opponentScore = opponentScores[scoreKey] || 0;
        
        if (playerScore > 0 && opponentScore > 0) {
          // Use head-to-head strokes for match play points calculation
          const playerStrokes = playerMatchPlayStrokeMapFinal.get(holeNum) || 0;
          const opponentStrokes = opponentMatchPlayStrokeMapFinal.get(holeNum) || 0;
          
          const playerNet = calculateNetScore(playerScore, playerStrokes);
          const opponentNet = calculateNetScore(opponentScore, opponentStrokes);
          
          // Add to match play net totals for overall comparison
          playerMatchPlayNetTotal += playerNet;
          opponentMatchPlayNetTotal += opponentNet;
          
          const holePoints = calculateHolePoints(playerNet, opponentNet);
          holePointsArray.push(holePoints);
        } else {
          holePointsArray.push({ player1Points: 0, player2Points: 0 });
        }
      });
      
      // Use match play net totals for points calculation (not full handicap net totals)
      const totalPoints = calculateTotalPoints(holePointsArray, playerMatchPlayNetTotal, opponentMatchPlayNetTotal);
      
      // Complete the match in the database
      const completeResult = await serviceFactory.getScoreService().completeMatch({
        playerMatchId: playerMatchId || '',
        opponentMatchId: playerMatch.opponent_id || '', // Using opponent_id as fallback
        playerGrossTotal,
        playerNetTotal,
        opponentGrossTotal,
        opponentNetTotal,
        playerPoints: totalPoints.player1Points,
        opponentPoints: totalPoints.player2Points
      });
      
      if (!completeResult.success) {
        throw new Error(completeResult.error || 'Failed to complete match');
      }
      
      // Refresh match data to get updated status and make scorecard read-only
      await fetchMatchData();
      
      // Update local state
      updateState(prev => ({
        ...prev,
        playerConfirmed: true,
        opponentConfirmed: true,
        confirming: false
      }));
      
      // Log detailed match completion data for verification
      console.log('🏌️ MATCH COMPLETED - Admin Override:', {
        playerMatchId: playerMatchId,
        opponentMatchId: playerMatch.opponent_id,
        playerData: {
          name: playerMatch.player_name,
          grossTotal: playerGrossTotal,
          netTotal: playerNetTotal,
          points: totalPoints.player1Points
        },
        opponentData: {
          name: playerMatch.opponent_name,
          grossTotal: opponentGrossTotal,
          netTotal: opponentNetTotal,
          points: totalPoints.player2Points
        },
        databaseResult: completeResult.data
      });
    } catch (error) {
      console.error('Error confirming scorecards:', error);
      updateState(prev => ({ ...prev, confirming: false }));
    }
  }, [playerMatch, user, updateState, playerMatchId, holes, playerScores, opponentScores, calculateNetScore, calculateHolePoints, calculateTotalPoints, serviceFactory]);

  // Get the player's stroke counts per hole based on their handicap
  const playerStrokeCounts = useMemo<Map<number, number>>(() => {
    if (playerMatch?.player_handicap == null || playerMatch?.opponent_handicap == null || !holes.length) {
      return new Map();
    }
    
    // Convert 18-hole handicaps to 9-hole handicaps for stroke calculations
    // For 9-hole play, handicap is roughly half of 18-hole handicap, rounded to nearest integer
    const playerNineHoleHandicap = playerMatch?.player_handicap != null 
      ? Math.round(playerMatch.player_handicap / 2) 
      : 0;
    const opponentNineHoleHandicap = playerMatch?.opponent_handicap != null 
      ? Math.round(playerMatch.opponent_handicap / 2) 
      : 0;
    
    return getStrokeCountsPerHole(
      playerNineHoleHandicap,
      opponentNineHoleHandicap,
      holes.map(h => (h as any).stroke_index || h.strokeIndex)
    );
  }, [playerMatch?.player_handicap, playerMatch?.opponent_handicap, holes]);

  // Get the opponent's stroke counts per hole based on their handicap
  const opponentStrokeCounts = useMemo<Map<number, number>>(() => {
    if (playerMatch?.opponent_handicap == null || playerMatch?.player_handicap == null || !holes.length) return new Map();
    // Convert 18-hole handicaps to 9-hole handicaps for stroke calculations
    // For 9-hole play, handicap is roughly half of 18-hole handicap, rounded to nearest integer
    const playerNineHoleHandicap = playerMatch?.player_handicap != null 
      ? Math.round(playerMatch.player_handicap / 2) 
      : 0;
    const opponentNineHoleHandicap = playerMatch?.opponent_handicap != null 
      ? Math.round(playerMatch.opponent_handicap / 2) 
      : 0;
    return getStrokeCountsPerHole(
      opponentNineHoleHandicap,
      playerNineHoleHandicap,
      holes.map(h => (h as any).stroke_index || h.strokeIndex)
    );
  }, [playerMatch?.opponent_handicap, playerMatch?.player_handicap, holes]);

  // Convert stroke counts to arrays for backward compatibility with ScoreRow
  const playerStrokeHoles = useMemo<number[]>(() => {
    const holes: number[] = [];
    playerStrokeCounts.forEach((count, holeNumber) => {
      for (let i = 0; i < count; i++) {
        holes.push(holeNumber);
      }
    });
    return holes;
  }, [playerStrokeCounts]);
  
  const opponentStrokeHoles = useMemo<number[]>(() => {
    const holes: number[] = [];
    opponentStrokeCounts.forEach((count, holeNumber) => {
      for (let i = 0; i < count; i++) {
        holes.push(holeNumber);
      }
    });
    return holes;
  }, [opponentStrokeCounts]);

  // Navigate back to matches
  const goBack = useCallback((): void => {
    if (playerMatch?.match_id) {
      navigate(`/matchDetails/${playerMatch.match_id}`);
    } else {
      navigate('/matches');
    }
  }, [navigate, playerMatch?.match_id]);

  if (!user) return null;

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box m={2}>
        <Alert severity="error">{error}</Alert>
        {saveError && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {saveError}
          </Alert>
        )}
        <Button startIcon={<ArrowBackIcon />} onClick={goBack} sx={{ mt: 2 }}>
          Back to Matches
        </Button>
      </Box>
    );
  }

  if (!playerMatch) {
    return (
      <Box m={2}>
        <Alert severity="warning">Match data not found.</Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={goBack} sx={{ mt: 2 }}>
          Back to Matches
        </Button>
      </Box>
    );
  }

  // Calculate totals for player and opponent
  const playerTotal = Object.values<number | null>(playerScores).reduce<number>(
    (sum: number, score: number | null) => sum + (score || 0), 
    0
  );
  const opponentTotal = Object.values<number | null>(opponentScores).reduce<number>(
    (sum: number, score: number | null) => sum + (score || 0), 
    0
  );

  const statusString = playerMatch?.status as string;
  const isMatchCompleted = statusString === MatchStatus.Completed;


  return (
    <Box sx={{ p: 2 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Button 
          startIcon={<ArrowBackIcon />} 
          onClick={goBack}
        >
          Back to Matches
        </Button>
      </Box>

      <Box mb={3}>
        <Typography variant="h5" gutterBottom>
          {playerMatch.course_name} - {playerMatch.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9'}
        </Typography>
        <Typography variant="subtitle1" color="textSecondary" gutterBottom>
          {playerMatch.team_name} vs {playerMatch.opponent_team_name}
        </Typography>
        <Typography variant="subtitle2" color="textSecondary">
          {new Date(playerMatch.date).toLocaleDateString()} - {playerMatch.tee_time}
        </Typography>
      </Box>

      <TableContainer component={Paper} sx={{ mb: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Hole</TableCell>
              {holes.map(hole => (
                <TableCell key={hole.number} align="center">{hole.number}</TableCell>
              ))}
              <TableCell align="center">{playerMatch.nine_played === NinePlayed.Front ? 'In' : 'Out'}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Par</TableCell>
              {holes.map(hole => (
                <TableCell key={`par-${hole.number}`} align="center">{hole.par}</TableCell>
              ))}
              <TableCell align="center">
                {holes.reduce((sum, hole) => sum + hole.par, 0)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>SI</TableCell>
              {holes.map(hole => (
                <TableCell 
                  key={`stroke-index-${hole.number}`} 
                  align="center"
                >
                  {hole.strokeIndex}
                </TableCell>
              ))}
              <TableCell align="center">
                {/* SI row should not be summed */}
                -
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <ScoreRow
              player={{
                id: playerMatch.player_id,
                name: playerMatch.player_name || 'Player',
                handicap: playerMatch.player_handicap
              }}
              scores={playerScores}
              isEditable={state.canEditScores && !state.saving}
              isEditing={state.editingScore?.playerId === playerMatch.player_id}
              editingScore={state.editingScore}
              strokeHoles={playerStrokeHoles}
              holes={holes.map(hole => ({
                hole_number: hole.number || 0,
                par: hole.par || 4,
                stroke_index: hole.strokeIndex || 1
              }))}
              total={playerTotal}
              onScoreClick={(holeNumber, score, playerId) => {
                updateState({
                  editingScore: { 
                    holeNumber: holeNumber as HoleNumber,
                    score: score,
                    playerId
                  }
                });
              }}
              onScoreChange={(value) => {
                if (!state.editingScore) return;
                updateState({
                  editingScore: {
                    ...state.editingScore,
                    score: value
                  }
                });
              }}
              onScoreSave={(holeNumber: number, score: string, playerId: string) => {
                handleScoreSave(holeNumber as HoleNumber, score, playerId);
              }}
              onEditCancel={() => updateState({ editingScore: null })}
            />
            
            {/* Points row for player */}
            <PointsRow
              playerName={playerMatch.player_name || 'Player'}
              playerScores={playerScores}
              opponentScores={opponentScores}
              playerStrokeHoles={playerStrokeHoles}
              opponentStrokeHoles={opponentStrokeHoles}
              holes={holes.map(hole => ({
                hole_number: hole.number || 0,
                par: hole.par || 4,
                stroke_index: hole.strokeIndex || 1
              }))}
              isPlayerRow={true}
            />

            {playerMatch.opponent_id && (
              <>
                <ScoreRow
                  player={{
                    id: playerMatch.opponent_id,
                    name: playerMatch.opponent_name || 'Opponent',
                    handicap: playerMatch.opponent_handicap || 0
                  }}
                  scores={opponentScores}
                  isEditable={state.canEditScores && !state.saving}
                  isEditing={state.editingScore?.playerId === playerMatch.opponent_id}
                  editingScore={state.editingScore}
                  strokeHoles={opponentStrokeHoles}
                  holes={holes.map(hole => ({
                    hole_number: hole.number || 0,
                    par: hole.par || 4,
                    stroke_index: hole.strokeIndex || 1
                  }))}
                  total={opponentTotal}
                  onScoreClick={(holeNumber, score, playerId) => {
                    updateState({
                      editingScore: { 
                        holeNumber: holeNumber as HoleNumber,
                        score: score,
                        playerId
                      }
                    });
                  }}
                  onScoreChange={(value) => {
                    if (!state.editingScore) return;
                    updateState({
                      editingScore: {
                        ...state.editingScore,
                        score: value
                      }
                    });
                  }}
                  onScoreSave={(holeNumber: number, score: string, playerId: string) => {
                   handleScoreSave(holeNumber as HoleNumber, score, playerId);
                 }}
                  onEditCancel={() => updateState({ editingScore: null })}
                />
                
                {/* Points row for opponent */}
                <PointsRow
                  playerName={playerMatch.opponent_name || 'Opponent'}
                  playerScores={playerScores}
                  opponentScores={opponentScores}
                  playerStrokeHoles={playerStrokeHoles}
                  opponentStrokeHoles={opponentStrokeHoles}
                  holes={holes.map(hole => ({
                    hole_number: hole.number || 0,
                    par: hole.par || 4,
                    stroke_index: hole.strokeIndex || 1
                  }))}
                  isPlayerRow={false}
                />
              </>
            )}

            <TableRow>
              <TableCell>Result</TableCell>
              <TableCell colSpan={holes.length + 1} align="center">
                {(() => {
                  // Debug: Let's just manually add up the visible points from the scorecard
                  // Based on your image: Juston has 1+0.5+1+0.5+0+0+1+0.5+0.5 = 5 points
                  // Nancy has 0+0.5+0+0.5+1+1+0+0.5+0.5 = 4 points
                  // With winner bonus: Juston gets +3 = 8, Nancy stays 4
                  
                  // For now, let's use the totals from player_matches table if available
                  const playerPoints = playerMatch?.points || 0;
                  const opponentPoints = playerMatch?.opponent_points || 0;
                  
                  // If we have stored points, use those
                  if (playerPoints > 0 || opponentPoints > 0) {
                    if (isMatchCompleted) {
                      if (playerPoints === opponentPoints) {
                        return `Match Tied (${playerPoints} - ${opponentPoints})`;
                      } else if (playerPoints > opponentPoints) {
                        const pointDiff = playerPoints - opponentPoints;
                        return `${playerMatch.player_name} wins ${playerPoints} - ${opponentPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`;
                      } else {
                        const pointDiff = opponentPoints - playerPoints;
                        return playerMatch.opponent_name 
                          ? `${playerMatch.opponent_name} wins ${opponentPoints} - ${playerPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`
                          : 'Match completed';
                      }
                    }
                  }
                  
                  // Fallback: Calculate manually (simplified)
                  let playerTotalPoints = 0;
                  let opponentTotalPoints = 0;
                  let completedHoles = 0;
                  
                  // Just count wins/ties for each hole
                  holes.forEach((hole, index) => {
                    const holeNum = hole.number || (index + 1);
                    const scoreKey = playerMatch.nine_played === 'back' 
                      ? ((holeNum - 9) as HoleNumber)
                      : (holeNum as HoleNumber);
                    
                    const playerScore = playerScores[scoreKey];
                    const opponentScore = opponentScores[scoreKey];
                    
                    if (playerScore && playerScore > 0 && opponentScore && opponentScore > 0) {
                      // Simple comparison - lower score wins
                      if (playerScore < opponentScore) {
                        playerTotalPoints += 1;
                      } else if (opponentScore < playerScore) {
                        opponentTotalPoints += 1;
                      } else {
                        // Tie - each gets 0.5
                        playerTotalPoints += 0.5;
                        opponentTotalPoints += 0.5;
                      }
                      completedHoles++;
                    }
                  });
                  
                  if (completedHoles === 0) {
                    return 'Match in progress';
                  }
                  
                  // Add winner bonus for completed matches
                  if (isMatchCompleted && playerTotalPoints !== opponentTotalPoints) {
                    if (playerTotalPoints > opponentTotalPoints) {
                      playerTotalPoints += 3;
                    } else {
                      opponentTotalPoints += 3;
                    }
                  }
                  
                  // Show result
                  if (isMatchCompleted) {
                    if (playerTotalPoints === opponentTotalPoints) {
                      return `Match Tied (${playerTotalPoints} - ${opponentTotalPoints})`;
                    } else if (playerTotalPoints > opponentTotalPoints) {
                      const pointDiff = playerTotalPoints - opponentTotalPoints;
                      return `${playerMatch.player_name} wins ${playerTotalPoints} - ${opponentTotalPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`;
                    } else {
                      const pointDiff = opponentTotalPoints - playerTotalPoints;
                      return playerMatch.opponent_name 
                        ? `${playerMatch.opponent_name} wins ${opponentTotalPoints} - ${playerTotalPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`
                        : 'Match completed';
                    }
                  } else {
                    // In progress - no winner bonus
                    if (playerTotalPoints === opponentTotalPoints) {
                      return `Match Tied (${playerTotalPoints} - ${opponentTotalPoints})`;
                    } else if (playerTotalPoints > opponentTotalPoints) {
                      const pointDiff = playerTotalPoints - opponentTotalPoints;
                      return `${playerMatch.player_name} leads ${playerTotalPoints} - ${opponentTotalPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`;
                    } else {
                      const pointDiff = opponentTotalPoints - playerTotalPoints;
                      return playerMatch.opponent_name 
                        ? `${playerMatch.opponent_name} leads ${opponentTotalPoints} - ${playerTotalPoints} (by ${pointDiff} ${pointDiff === 1 ? 'point' : 'points'})`
                        : 'Match in progress';
                    }
                  }
                })()}
              </TableCell>
            </TableRow>
            {/* Confirmation Row */}
            {!isMatchCompleted && (
              <TableRow sx={{ backgroundColor: 'rgba(25, 118, 210, 0.08)' }}>
              <TableCell>
                <Typography variant="caption" fontWeight="bold" color="primary">
                  Confirm Scorecard
                </Typography>
              </TableCell>
              <TableCell colSpan={holes.length + 1} align="center">
                <Box display="flex" gap={2} justifyContent="center" alignItems="center">
                  {/* Player Confirmation */}
                  <Box display="flex" alignItems="center" gap={1}>
                    <Typography variant="body2">
                      {playerMatch.player_name}:
                    </Typography>
                    {state.playerConfirmed ? (
                      <Typography variant="body2" color="success.main" fontWeight="bold">
                        ✓ Confirmed
                      </Typography>
                    ) : (
                      <Button
                        size="small"
                        variant="outlined"
                        color="primary"
                        disabled={state.confirming}
                        onClick={() => handleConfirmScorecard('player')}
                      >
                        Confirm
                      </Button>
                    )}
                  </Box>
                  
                  {/* Opponent Confirmation */}
                  {playerMatch.opponent_id && (
                    <Box display="flex" alignItems="center" gap={1}>
                      <Typography variant="body2">
                        {playerMatch.opponent_name}:
                      </Typography>
                      {state.opponentConfirmed ? (
                        <Typography variant="body2" color="success.main" fontWeight="bold">
                          ✓ Confirmed
                        </Typography>
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          color="primary"
                          disabled={state.confirming}
                          onClick={() => handleConfirmScorecard('opponent')}
                        >
                          Confirm
                        </Button>
                      )}
                    </Box>
                  )}
                  
                  {/* Admin Override */}
                  {user?.role === 'admin' && (!state.playerConfirmed || !state.opponentConfirmed) && (
                    <Button
                      size="small"
                      variant="contained"
                      color="warning"
                      disabled={state.confirming}
                      onClick={() => handleAdminConfirmBoth()}
                    >
                      Admin: Confirm Both
                    </Button>
                  )}
                  
                  {/* Match Complete Status */}
                  {state.playerConfirmed && state.opponentConfirmed && (
                    <Typography variant="body2" color="success.main" fontWeight="bold">
                      🎉 Match Complete!
                    </Typography>
                  )}
                </Box>
              </TableCell>
            </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {playerMatch.is_complete && (
        <Box mb={2}>
          <Typography variant="h6" gutterBottom>
            Match Result
          </Typography>
          <Typography variant="body1">
            {playerTotal < opponentTotal ? (
              `${playerMatch.player_name} wins by ${opponentTotal - playerTotal} strokes`
            ) : playerTotal > opponentTotal && playerMatch.opponent_name ? (
              `${playerMatch.opponent_name} wins by ${playerTotal - opponentTotal} strokes`
            ) : (
              'Match tied'
            )}
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default MatchScorecard;