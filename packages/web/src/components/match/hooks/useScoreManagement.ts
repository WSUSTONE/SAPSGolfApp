import { useState, useCallback, useMemo } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { useServiceFactory } from '../../../contexts/ServiceContext';
import { PlayerMatchExtended, NinePlayed } from '@saps-golf/shared';
import { Hole, PlayerScores, HoleNumber } from '@saps-golf/shared/types/scoreTypes';
import { useDebugLogger } from '../../../contexts/DebugLoggingContext';
import { 
  getStrokeCountsPerHole, 
  calculateHolePoints, 
  calculateNetScore, 
  calculateTotalPoints 
} from '@saps-golf/shared/utils/scoreCalculations';

interface ScoreManagementState {
  saving: boolean;
  confirming: boolean;
  pendingSaves: Record<string, boolean>;
  showSaveSuccess: boolean;
  showSaveError: boolean;
  saveError: string | null;
  editingScore: {
    holeNumber: HoleNumber;
    score: string;
    playerId?: string;
  } | null;
  playerConfirmed: boolean;
  opponentConfirmed: boolean;
}

interface ScoreManagementActions {
  canEditScores: boolean;
  handleScoreSave: (holeNumber: HoleNumber, score: number | string | null, playerId: string) => Promise<void>;
  handleConfirmScorecard: (playerType: 'player' | 'opponent') => Promise<void>;
  handleAdminConfirmBoth: () => Promise<void>;
  handleReopenMatch: () => Promise<void>;
  setEditingScore: (editingScore: ScoreManagementState['editingScore']) => void;
  clearSaveError: () => void;
}

interface UseScoreManagementProps {
  playerMatchId: string | undefined;
  playerMatch: PlayerMatchExtended | null;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  holes: Hole[];
  onDataRefresh?: () => Promise<void>;
}

export const useScoreManagement = ({
  playerMatchId,
  playerMatch,
  playerScores,
  opponentScores,
  holes,
  onDataRefresh
}: UseScoreManagementProps): ScoreManagementState & ScoreManagementActions => {
  const { user, player, isLinked, isAdmin: userIsAdmin, adminModeEnabled } = useAuth();
  const serviceFactory = useServiceFactory();
  const logScores = useDebugLogger('matches', 'useScoreManagement');

  const [state, setState] = useState<ScoreManagementState>({
    saving: false,
    confirming: false,
    pendingSaves: {},
    showSaveSuccess: false,
    showSaveError: false,
    saveError: null,
    editingScore: null,
    playerConfirmed: false,
    opponentConfirmed: false,
  });

  const updateState = useCallback((newState: Partial<ScoreManagementState>) => {
    setState(prev => ({ ...prev, ...newState }));
  }, []);

  // Calculate stroke counts for both players
  const { playerStrokeCounts, opponentStrokeCounts } = useMemo(() => {
    if (!playerMatch || !holes.length) {
      return { playerStrokeCounts: new Map(), opponentStrokeCounts: new Map() };
    }

    // player_handicap and opponent_handicap should contain the 9-hole course handicaps calculated for this match
    // The issue is that the database is storing handicap indexes instead of course handicaps
    const playerNineHoleHandicap = playerMatch.player_handicap ?? 0;
    const opponentNineHoleHandicap = playerMatch.opponent_handicap ?? 0;
    
    const strokeIndexes = holes.map(h => h.strokeIndex);

    const playerStrokeCounts = playerNineHoleHandicap > 0 && opponentNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(playerNineHoleHandicap, opponentNineHoleHandicap, strokeIndexes)
      : new Map<number, number>();

    const opponentStrokeCounts = opponentNineHoleHandicap > 0 && playerNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(opponentNineHoleHandicap, playerNineHoleHandicap, strokeIndexes)
      : new Map<number, number>();

    return { playerStrokeCounts, opponentStrokeCounts };
  }, [playerMatch?.player_handicap, playerMatch?.opponent_handicap, holes]);

  // Determine edit permissions
  const canEditScores = useMemo(() => {
    if (!playerMatch || !user) return false;
    
    // Use admin mode toggle instead of just admin role
    const isAdmin = userIsAdmin && adminModeEnabled;
    const isPlayerInMatch = isLinked && player?.id && 
      (playerMatch.player_id === player.id || playerMatch.opponent_id === player.id);
    
    const statusString = playerMatch.status?.toLowerCase();
    const isMatchCompleted = statusString === 'completed';
    const bothConfirmed = state.playerConfirmed && state.opponentConfirmed;
    
    // Admins can always edit (even completed matches)
    // Players can only edit if match is not completed and not confirmed
    if (isAdmin) return true;
    
    return !!(isPlayerInMatch) && !isMatchCompleted && !bothConfirmed;
  }, [playerMatch, user, userIsAdmin, adminModeEnabled, isLinked, player?.id, state.playerConfirmed, state.opponentConfirmed]);

  // Save scores using ScoreService
  const handleScoreSave = useCallback(async (
    holeNumber: HoleNumber, 
    score: number | string | null, 
    playerId: string
  ): Promise<void> => {
    const scoreValue = typeof score === 'string' ? parseInt(score, 10) : score;
    logScores('Saving score', { holeNumber, score, scoreValue, playerId });
    
    if (!playerMatch || !playerMatchId) return;
    
    const saveKey = `hole-${holeNumber}-${playerId}`;
    
    updateState({
      pendingSaves: { ...state.pendingSaves, [saveKey]: true },
      saveError: null,
      showSaveError: false
    });
    
    try {
      logScores('Calling updateScore', {
        matchId: playerMatchId,
        holeNumber,
        score: scoreValue,
        isPlayer: playerId === playerMatch.player_id,
        userId: user?.id
      });
      
      const updateResult = await serviceFactory.getScoreService().updateScore({
        matchId: playerMatchId,
        holeNumber,
        score: scoreValue,
        isPlayer: playerId === playerMatch.player_id,
        userId: user?.id
      });
      
      logScores('updateScore result', updateResult);
      
      if (!updateResult.success) {
        throw new Error(updateResult.error || 'Failed to save score');
      }
      
      // Calculate and update match points
      await calculateAndUpdateMatchPoints();
      
      // Refresh data to show updated scores
      if (onDataRefresh) {
        logScores('Refreshing data after score save');
        await onDataRefresh();
      }
      
      updateState({
        pendingSaves: { ...state.pendingSaves, [saveKey]: false },
        showSaveSuccess: true,
        editingScore: null
      });
      
      // Hide success message after 3 seconds
      setTimeout(() => updateState({ showSaveSuccess: false }), 3000);
      
    } catch (error) {
      logScores('Error saving score', error);
      updateState({
        pendingSaves: { ...state.pendingSaves, [saveKey]: false },
        saveError: error instanceof Error ? error.message : 'Failed to save score',
        showSaveError: true
      });
    }
  }, [playerMatch, playerMatchId, serviceFactory, user?.id, state.pendingSaves, logScores, updateState]);

  // Calculate and update match points (extracted to avoid duplication)
  const calculateAndUpdateMatchPoints = useCallback(async () => {
    if (!playerMatch || !playerMatchId) return;

    try {
      // Calculate gross totals
      let playerGrossTotal = 0;
      let opponentGrossTotal = 0;
      
      const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
      
      // For points calculation, we need net scores using match differential strokes
      let playerMatchNetTotal = 0;
      let opponentMatchNetTotal = 0;
      
      holes.forEach((hole, index) => {
        const holeNum = hole.number || (index + 1);
        const scoreKey = playerMatch.nine_played === NinePlayed.Back 
          ? ((holeNum - 9) as HoleNumber)
          : (holeNum as HoleNumber);
        
        const playerScore = playerScores[scoreKey] || 0;
        const opponentScore = opponentScores[scoreKey] || 0;
        
        if (playerScore > 0) {
          playerGrossTotal += playerScore;
        }
        
        if (opponentScore > 0) {
          opponentGrossTotal += opponentScore;
        }
        
        if (playerScore > 0 && opponentScore > 0) {
          const playerStrokes = playerStrokeCounts.get(holeNum) || 0;
          const opponentStrokes = opponentStrokeCounts.get(holeNum) || 0;
          
          const playerNet = calculateNetScore(playerScore, playerStrokes);
          const opponentNet = calculateNetScore(opponentScore, opponentStrokes);
          
          playerMatchNetTotal += playerNet;
          opponentMatchNetTotal += opponentNet;
          
          const holePoints = calculateHolePoints(playerNet, opponentNet);
          holePointsArray.push(holePoints);
        } else {
          holePointsArray.push({ player1Points: 0, player2Points: 0 });
        }
      });
      
      // Calculate net scores using FULL 9-hole handicap (not match differential)
      const playerNetTotal = playerGrossTotal - (playerMatch.player_handicap ?? 0);
      const opponentNetTotal = opponentGrossTotal - (playerMatch.opponent_handicap ?? 0);
      
      const totalPoints = calculateTotalPoints(holePointsArray, playerMatchNetTotal, opponentMatchNetTotal);
      
      // Check if match is completed - if so, update all totals
      const statusString = playerMatch.status?.toLowerCase();
      const isMatchCompleted = statusString === 'completed';
      
      if (isMatchCompleted) {
        // For completed matches, recalculate everything including gross/net scores
        const completeResult = await serviceFactory.getScoreService().completeMatch({
          playerMatchId,
          opponentMatchId: playerMatch.opponent_id || '',
          playerGrossTotal,
          playerNetTotal,
          opponentGrossTotal,
          opponentNetTotal,
          playerPoints: totalPoints.player1Points,
          opponentPoints: totalPoints.player2Points
        });
        
        if (!completeResult.success) {
          console.warn('Failed to update match totals:', completeResult.error);
        }
      } else {
        // For in-progress matches, just update points
        const pointsUpdateResult = await serviceFactory.getScoreService().updateMatchPoints(
          playerMatchId,
          totalPoints.player1Points,
          totalPoints.player2Points
        );
        
        if (!pointsUpdateResult.success) {
          logScores('Failed to update match points', pointsUpdateResult.error);
        }
      }
    } catch (error) {
      logScores('Error calculating/updating match points', error);
    }
  }, [playerMatch, playerMatchId, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts, serviceFactory, logScores]);

  // Handle scorecard confirmation (unified logic)
  const handleConfirmScorecard = useCallback(async (playerType: 'player' | 'opponent'): Promise<void> => {
    if (!playerMatch || !user || !playerMatchId) return;
    
    updateState({ confirming: true });
    
    try {
      const newPlayerConfirmed = playerType === 'player' ? true : state.playerConfirmed;
      const newOpponentConfirmed = playerType === 'opponent' ? true : state.opponentConfirmed;
      
      updateState({
        [playerType === 'player' ? 'playerConfirmed' : 'opponentConfirmed']: true
      });
      
      // If both players have confirmed, complete the match
      if (newPlayerConfirmed && newOpponentConfirmed) {
        await completeMatch();
      }
      
      updateState({ confirming: false });
    } catch (error) {
      logScores('Error confirming scorecard', error);
      updateState({ confirming: false });
    }
  }, [playerMatch, user, playerMatchId, state.playerConfirmed, state.opponentConfirmed, logScores, updateState]);

  // Handle admin confirmation of both scorecards
  const handleAdminConfirmBoth = useCallback(async (): Promise<void> => {
    if (!playerMatch || !user || user.role !== 'admin') return;
    
    updateState({ confirming: true });
    
    try {
      updateState({ playerConfirmed: true, opponentConfirmed: true });
      await completeMatch();
      updateState({ confirming: false });
    } catch (error) {
      logScores('Error with admin confirmation', error);
      updateState({ confirming: false });
    }
  }, [playerMatch, user, logScores, updateState]);

  // Complete match (unified logic for all confirmation scenarios)
  const completeMatch = useCallback(async () => {
    if (!playerMatch || !playerMatchId) return;

    // Calculate final totals and points
    let playerGrossTotal = 0;
    let opponentGrossTotal = 0;

    const holePointsArray: Array<{ player1Points: number, player2Points: number }> = [];
    
    // For points calculation, we need net scores using match differential strokes
    let playerMatchNetTotal = 0;
    let opponentMatchNetTotal = 0;
    
    holes.forEach((hole, index) => {
      const holeNum = hole.number || (index + 1);
      const scoreKey = playerMatch.nine_played === NinePlayed.Back 
        ? ((holeNum - 9) as HoleNumber)
        : (holeNum as HoleNumber);
      
      const playerScore = playerScores[scoreKey] || 0;
      const opponentScore = opponentScores[scoreKey] || 0;
      
      if (playerScore > 0) {
        playerGrossTotal += playerScore;
      }
      
      if (opponentScore > 0) {
        opponentGrossTotal += opponentScore;
      }
      
      if (playerScore > 0 && opponentScore > 0) {
        const playerStrokes = playerStrokeCounts.get(holeNum) || 0;
        const opponentStrokes = opponentStrokeCounts.get(holeNum) || 0;
        
        const playerNet = calculateNetScore(playerScore, playerStrokes);
        const opponentNet = calculateNetScore(opponentScore, opponentStrokes);
        
        playerMatchNetTotal += playerNet;
        opponentMatchNetTotal += opponentNet;
        
        const holePoints = calculateHolePoints(playerNet, opponentNet);
        holePointsArray.push(holePoints);
      } else {
        holePointsArray.push({ player1Points: 0, player2Points: 0 });
      }
    });
    
    // Calculate net scores using FULL 9-hole handicap (not match differential)
    // This is what gets stored in the database for statistics
    const playerNetTotal = playerGrossTotal - (playerMatch.player_handicap ?? 0);
    const opponentNetTotal = opponentGrossTotal - (playerMatch.opponent_handicap ?? 0);
    
    const totalPoints = calculateTotalPoints(holePointsArray, playerMatchNetTotal, opponentMatchNetTotal);
    
    // Complete the match in the database
    const completeResult = await serviceFactory.getScoreService().completeMatch({
      playerMatchId,
      opponentMatchId: playerMatch.opponent_id || '',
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
    
    logScores('Match completed', {
      playerMatchId,
      playerData: { name: playerMatch.player_name, points: totalPoints.player1Points },
      opponentData: { name: playerMatch.opponent_name, points: totalPoints.player2Points }
    });

    // Notify Discord about scores finalized (non-blocking)
    try {
      const discord = serviceFactory.getDiscordService();
      await discord.notifyScoresFinalized({
        homeTeam: playerMatch.team_name || 'Team A',
        awayTeam: playerMatch.opponent_team_name || 'Team B',
        homeScore: totalPoints.player1Points,
        awayScore: totalPoints.player2Points,
        week: playerMatch.week_number || 0,
      });
    } catch (discordErr) {
      console.warn('[ScoreManagement] Discord notification failed (non-blocking):', discordErr);
    }
    
    // Refresh data to get updated status
    if (onDataRefresh) {
      await onDataRefresh();
    }
  }, [playerMatch, playerMatchId, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts, serviceFactory, onDataRefresh]);

  // Handle admin reopening a completed match
  const handleReopenMatch = useCallback(async (): Promise<void> => {
    if (!playerMatch || !playerMatchId || !userIsAdmin || !adminModeEnabled) return;
    
    updateState({ confirming: true });
    
    try {
      const reopenResult = await serviceFactory.getScoreService().reopenMatch(playerMatchId);
      
      if (!reopenResult.success) {
        throw new Error(reopenResult.error || 'Failed to reopen match');
      }
      
      console.log('Match reopened successfully');
      
      // Refresh data to get updated status
      if (onDataRefresh) {
        await onDataRefresh();
      }
      
      updateState({ confirming: false });
    } catch (error) {
      console.error('Error reopening match:', error);
      updateState({ 
        confirming: false,
        saveError: error instanceof Error ? error.message : 'Failed to reopen match',
        showSaveError: true
      });
    }
  }, [playerMatch, playerMatchId, userIsAdmin, adminModeEnabled, serviceFactory, onDataRefresh]);

  return {
    ...state,
    canEditScores,
    handleScoreSave,
    handleConfirmScorecard,
    handleAdminConfirmBoth,
    handleReopenMatch,
    setEditingScore: (editingScore) => updateState({ editingScore }),
    clearSaveError: () => updateState({ saveError: null, showSaveError: false }),
  };
};
