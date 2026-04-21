import { useState, useCallback, useMemo } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { useServiceFactory } from '../../../contexts/ServiceContext';
import { PlayerMatchExtended, NinePlayed, MatchStatus } from '@saps-golf/core';
import { Hole, PlayerScores, HoleNumber } from '@saps-golf/core/types/scoreTypes';
import { useDebugLogger } from '../../../contexts/DebugLoggingContext';
import { 
  getStrokeCountsPerHole, 
  calculateHolePoints, 
  calculateNetScore, 
  calculateTotalPoints 
} from '@saps-golf/core/utils/scoreCalculations';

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
  handleMarkSelfAbsent: () => Promise<void>;
  handleMarkBothAbsent: () => Promise<void>;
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
  onPatchPlayerMatch?: (patch: Partial<PlayerMatchExtended>) => void;
}

// Helper: compute gross/net totals and points from current scores (avoids duplication)
function computeMatchTotals(
  playerMatch: PlayerMatchExtended,
  holes: Hole[],
  playerScores: PlayerScores,
  opponentScores: PlayerScores,
  playerStrokeCounts: Map<number, number>,
  opponentStrokeCounts: Map<number, number>,
) {
  let playerGrossTotal = 0;
  let opponentGrossTotal = 0;
  let playerMatchNetTotal = 0;
  let opponentMatchNetTotal = 0;
  const holePointsArray: Array<{ player1Points: number; player2Points: number }> = [];

  holes.forEach((hole, index) => {
    const holeNum = hole.number || (index + 1);
    // scoreKey maps actual hole number → the 1-9 key used in playerScores/opponentScores
    const scoreKey = playerMatch.nine_played === NinePlayed.Back
      ? ((holeNum - 9) as HoleNumber)
      : (holeNum as HoleNumber);
    // strokeKey is always positional 1-9 (same keys getStrokeCountsPerHole returns)
    const strokeKey = index + 1;

    const pScore = playerScores[scoreKey] || 0;
    const oScore = opponentScores[scoreKey] || 0;

    if (pScore > 0) playerGrossTotal += pScore;
    if (oScore > 0) opponentGrossTotal += oScore;

    if (pScore > 0 && oScore > 0) {
      const pStrokes = playerStrokeCounts.get(strokeKey) || 0;
      const oStrokes = opponentStrokeCounts.get(strokeKey) || 0;
      const pNet = calculateNetScore(pScore, pStrokes);
      const oNet = calculateNetScore(oScore, oStrokes);
      playerMatchNetTotal += pNet;
      opponentMatchNetTotal += oNet;
      holePointsArray.push(calculateHolePoints(pNet, oNet));
    } else {
      holePointsArray.push({ player1Points: 0, player2Points: 0 });
    }
  });

  const playerNetTotal = playerGrossTotal - (playerMatch.player_handicap ?? 0);
  const opponentNetTotal = opponentGrossTotal - (playerMatch.opponent_handicap ?? 0);
  const totalPoints = calculateTotalPoints(holePointsArray, playerMatchNetTotal, opponentMatchNetTotal);

  return { playerGrossTotal, opponentGrossTotal, playerNetTotal, opponentNetTotal, totalPoints };
}

export const useScoreManagement = ({
  playerMatchId,
  playerMatch,
  playerScores,
  opponentScores,
  holes,
  onDataRefresh,
  onPatchPlayerMatch,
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
    const ninePlayed = playerMatch.nine_played ?? undefined;

    const playerStrokeCounts = playerNineHoleHandicap > 0 && opponentNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(playerNineHoleHandicap, opponentNineHoleHandicap, strokeIndexes, ninePlayed)
      : new Map<number, number>();

    const opponentStrokeCounts = opponentNineHoleHandicap > 0 && playerNineHoleHandicap >= 0
      ? getStrokeCountsPerHole(opponentNineHoleHandicap, playerNineHoleHandicap, strokeIndexes, ninePlayed)
      : new Map<number, number>();

    return { playerStrokeCounts, opponentStrokeCounts };
  }, [playerMatch?.player_handicap, playerMatch?.opponent_handicap, playerMatch?.nine_played, holes]);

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

  // Calculate and update match points using shared helper
  const calculateAndUpdateMatchPoints = useCallback(async () => {
    if (!playerMatch || !playerMatchId) return;

    try {
      const { playerGrossTotal, opponentGrossTotal, playerNetTotal, opponentNetTotal, totalPoints } =
        computeMatchTotals(playerMatch, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts);

      const statusString = playerMatch.status?.toLowerCase();
      const isMatchCompleted = statusString === 'completed';

      if (isMatchCompleted) {
        const completeResult = await serviceFactory.getScoreService().completeMatch({
          playerMatchId,
          playerGrossTotal, playerNetTotal, opponentGrossTotal, opponentNetTotal,
          playerPoints: totalPoints.player1Points,
          opponentPoints: totalPoints.player2Points
        });
        if (!completeResult.success) {
          logScores('Failed to update match totals', completeResult.error);
        }
      } else {
        const pointsResult = await serviceFactory.getScoreService().updateMatchPoints(
          playerMatchId, totalPoints.player1Points, totalPoints.player2Points
        );
        if (!pointsResult.success) {
          logScores('Failed to update match points', pointsResult.error);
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
    if (!playerMatch || !user || !userIsAdmin || !adminModeEnabled) return;
    
    updateState({ confirming: true });
    
    try {
      updateState({ playerConfirmed: true, opponentConfirmed: true });
      await completeMatch();
      updateState({ confirming: false });
    } catch (error) {
      logScores('Error with admin confirmation', error);
      const msg = error instanceof Error ? error.message : String(error);
      updateState({ confirming: false, showSaveError: true, saveError: `Failed to complete match: ${msg}` });
    }
  }, [playerMatch, user, userIsAdmin, adminModeEnabled, logScores, updateState]);

  // Complete match (unified logic for all confirmation scenarios)
  const completeMatch = useCallback(async () => {
    if (!playerMatch || !playerMatchId) return;

    const { playerGrossTotal, opponentGrossTotal, playerNetTotal, opponentNetTotal, totalPoints } =
      computeMatchTotals(playerMatch, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts);

    console.log('[completeMatch] Computed totals:', {
      playerGrossTotal, playerNetTotal, opponentGrossTotal, opponentNetTotal,
      playerPoints: totalPoints.player1Points, opponentPoints: totalPoints.player2Points,
      nine_played: playerMatch.nine_played,
      playerHcp: playerMatch.player_handicap, opponentHcp: playerMatch.opponent_handicap,
      strokeMapSize: playerStrokeCounts.size,
    });

    const completeResult = await serviceFactory.getScoreService().completeMatch({
      playerMatchId,
      playerGrossTotal, playerNetTotal, opponentGrossTotal, opponentNetTotal,
      playerPoints: totalPoints.player1Points,
      opponentPoints: totalPoints.player2Points
    });

    console.log('[completeMatch] RPC result:', completeResult);

    if (!completeResult.success) {
      throw new Error(completeResult.error || 'Failed to complete match');
    }

    logScores('Match completed', {
      playerMatchId,
      playerData: { name: playerMatch.player_name, points: totalPoints.player1Points },
      opponentData: { name: playerMatch.opponent_name, points: totalPoints.player2Points }
    });

    // Discord notifications disabled - too noisy
    // Notify Discord about scores finalized (non-blocking)
    // try {
    //   const discord = serviceFactory.getDiscordService();
    //   // Fetch match details for accurate team names and week number
    //   const matchDetails = await serviceFactory.getMatchesService().getMatchDetails(playerMatch.match_id);
    //   await discord.notifyScoresFinalized({
    //     homeTeam: matchDetails?.home_team_name || playerMatch.team_name || 'Home Team',
    //     awayTeam: matchDetails?.away_team_name || playerMatch.opponent_team_name || 'Away Team',
    //     homeScore: totalPoints.player1Points,
    //     awayScore: totalPoints.player2Points,
    //     week: playerMatch.week_number || matchDetails?.week_number || 0,
    //     playerName: playerMatch.player_name,
    //     opponentName: playerMatch.opponent_name,
    //   });
    // } catch (discordErr) {
    //   console.warn('[ScoreManagement] Discord notification failed (non-blocking):', discordErr);
    // }
    
    // Refresh data to get updated status
    if (onDataRefresh) {
      await onDataRefresh();
    }
  }, [playerMatch, playerMatchId, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts, serviceFactory, onDataRefresh]);

  // Allow the player to self-report as absent for their match.
  // Backend enforces that only the player or an admin may call the RPC.
  const handleMarkSelfAbsent = useCallback(async (): Promise<void> => {
    if (!playerMatch || !playerMatchId) return;

    updateState({ confirming: true });

    try {
      const result = await serviceFactory.getMatchesService().markPlayerAbsent(playerMatchId);
      if (!result.success) {
        throw new Error(result.error || 'Failed to mark as absent');
      }

      logScores('Player marked as absent', { playerMatchId });

      if (onDataRefresh) {
        await onDataRefresh();
      }

      updateState({ confirming: false });
    } catch (error) {
      logScores('Error marking player as absent', error);
      updateState({
        confirming: false,
        saveError: error instanceof Error ? error.message : 'Failed to mark as absent',
        showSaveError: true,
      });
    }
  }, [playerMatch, playerMatchId, serviceFactory, onDataRefresh, logScores, updateState]);

  // Allow an admin to mark both players as absent (0 points each)
  const handleMarkBothAbsent = useCallback(async (): Promise<void> => {
    if (!playerMatch || !playerMatchId || !userIsAdmin || !adminModeEnabled) {
      console.warn('[MarkBothAbsent] guard blocked — returning early');
      return;
    }

    updateState({ confirming: true });

    try {
      const result = await serviceFactory.getMatchesService().markBothAbsent(playerMatchId);
      if (!result.success) {
        throw new Error(result.error || 'Failed to mark both as absent');
      }

      logScores('Both players marked as absent', { playerMatchId });

      if (onDataRefresh) {
        await onDataRefresh();
      }

      updateState({ confirming: false });
    } catch (error) {
      logScores('Error marking both as absent', error);
      updateState({
        confirming: false,
        saveError: error instanceof Error ? error.message : 'Failed to mark both as absent',
        showSaveError: true,
      });
    }
  }, [playerMatch, playerMatchId, userIsAdmin, adminModeEnabled, serviceFactory, onDataRefresh, logScores, updateState]);

  // Handle admin reopening a completed match
  const handleReopenMatch = useCallback(async (): Promise<void> => {
    if (!playerMatch || !playerMatchId || !userIsAdmin || !adminModeEnabled) return;

    updateState({ confirming: true });

    try {
      const reopenResult = await serviceFactory.getScoreService().reopenMatch(playerMatchId);

      if (!reopenResult.success) {
        throw new Error(reopenResult.error || 'Failed to reopen match');
      }

      logScores('Match reopened successfully');
      // Patch local state immediately — do NOT call onDataRefresh here because
      // the DB may lag returning the new status and would overwrite the patch.
      // Scores haven't changed so a re-fetch is unnecessary.
      if (onPatchPlayerMatch) {
        onPatchPlayerMatch({ status: MatchStatus.InProgress });
      }
      updateState({ playerConfirmed: false, opponentConfirmed: false, confirming: false });
    } catch (error) {
      logScores('Error reopening match', error);
      updateState({
        confirming: false,
        saveError: error instanceof Error ? error.message : 'Failed to reopen match',
        showSaveError: true
      });
    }
  }, [playerMatch, playerMatchId, userIsAdmin, adminModeEnabled, serviceFactory, onPatchPlayerMatch]);

  return {
    ...state,
    canEditScores,
    handleScoreSave,
    handleConfirmScorecard,
    handleAdminConfirmBoth,
    handleReopenMatch,
    handleMarkSelfAbsent,
    handleMarkBothAbsent,
    setEditingScore: (editingScore) => updateState({ editingScore }),
    clearSaveError: () => updateState({ saveError: null, showSaveError: false }),
  };
};
