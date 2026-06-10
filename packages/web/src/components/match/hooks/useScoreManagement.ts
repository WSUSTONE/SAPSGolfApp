import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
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
  handleScoreSave: (holeNumber: HoleNumber, score: number | string | null, playerId: string) => void;
  handleConfirmScorecard: (playerType: 'player' | 'opponent') => Promise<void>;
  handleAdminConfirmBoth: () => Promise<void>;
  handleReopenMatch: () => Promise<void>;
  handleForceComplete: () => Promise<void>;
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

  // Seed confirmed state from DB whenever playerMatch loads/changes
  const seededMatchId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (playerMatch && playerMatch.id !== seededMatchId.current) {
      seededMatchId.current = playerMatch.id;
      setState(prev => ({
        ...prev,
        playerConfirmed: playerMatch.player_confirmed ?? false,
        opponentConfirmed: playerMatch.opponent_confirmed ?? false,
      }));
    }
  }, [playerMatch?.id, playerMatch?.player_confirmed, playerMatch?.opponent_confirmed]);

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

  // Pending score queue: keyed by "holeNumber-playerId" so rapid edits to the same
  // hole overwrite rather than duplicate. Flushed after SAVE_DEBOUNCE_MS of inactivity.
  const pendingScoresRef = useRef<Map<string, { holeNumber: HoleNumber; score: number | null; isPlayer: boolean }>>(new Map());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const SAVE_DEBOUNCE_MS = 2500;

  const flushPendingScores = useCallback(async (
    matchId: string,
    match: typeof playerMatch,
    userId: string | undefined,
  ): Promise<void> => {
    const toSave = Array.from(pendingScoresRef.current.values());
    pendingScoresRef.current.clear();
    if (!toSave.length || !match) return;

    updateState({ saving: true, saveError: null, showSaveError: false });
    try {
      for (const entry of toSave) {
        const result = await serviceFactory.getScoreService().updateScore({
          matchId,
          holeNumber: entry.holeNumber,
          score: entry.score,
          isPlayer: entry.isPlayer,
          userId,
        });
        if (!result.success) throw new Error(result.error || 'Failed to save score');
      }

      // Refresh once after all saves so totals and confirm logic use fresh data
      if (onDataRefresh) await onDataRefresh();

      updateState({ saving: false, showSaveSuccess: true, editingScore: null });
      setTimeout(() => updateState({ showSaveSuccess: false }), 3000);
    } catch (error) {
      logScores('Error saving scores (batch)', error);
      updateState({
        saving: false,
        saveError: error instanceof Error ? error.message : 'Failed to save score',
        showSaveError: true,
      });
    }
  }, [serviceFactory, onDataRefresh, logScores, updateState]);

  // Save scores using ScoreService — debounced so rapid Tab-through batches into one flush
  const handleScoreSave = useCallback((
    holeNumber: HoleNumber,
    score: number | string | null,
    playerId: string,
  ): void => {
    if (!playerMatch || !playerMatchId) return;
    const scoreValue = typeof score === 'string' ? parseInt(score, 10) : score;
    if (scoreValue != null && isNaN(scoreValue)) return; // ignore non-numeric

    const key = `${holeNumber}-${playerId}`;
    pendingScoresRef.current.set(key, {
      holeNumber,
      score: scoreValue ?? null,
      isPlayer: playerId === playerMatch.player_id,
    });

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      flushPendingScores(playerMatchId, playerMatch, user?.id);
    }, SAVE_DEBOUNCE_MS);
  }, [playerMatch, playerMatchId, user?.id, flushPendingScores]);

  // Handle scorecard confirmation — persists to DB via confirm_scorecard RPC
  const handleConfirmScorecard = useCallback(async (playerType: 'player' | 'opponent'): Promise<void> => {
    if (!playerMatch || !user || !playerMatchId) return;

    updateState({ confirming: true });

    try {
      const { playerGrossTotal, opponentGrossTotal, playerNetTotal, opponentNetTotal, totalPoints } =
        computeMatchTotals(playerMatch, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts);

      const result = await serviceFactory.getScoreService().confirmScorecard({
        playerMatchId,
        side: playerType,
        grossScore: playerGrossTotal,
        netScore: playerNetTotal,
        opponentGrossScore: opponentGrossTotal,
        opponentNetScore: opponentNetTotal,
        points: totalPoints.player1Points,
        opponentPoints: totalPoints.player2Points,
        playerAbsent: playerMatch.player_absent ?? false,
        opponentAbsent: playerMatch.opponent_absent ?? false,
      });

      if (!result.success) throw new Error(result.error || 'Failed to confirm scorecard');

      updateState({
        [playerType === 'player' ? 'playerConfirmed' : 'opponentConfirmed']: true,
        confirming: false,
      });

      if (result.match_completed && onDataRefresh) {
        await onDataRefresh();
      }
    } catch (error) {
      logScores('Error confirming scorecard', error);
      const msg = error instanceof Error ? error.message : String(error);
      updateState({ confirming: false, showSaveError: true, saveError: msg });
    }
  }, [playerMatch, user, playerMatchId, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts, serviceFactory, onDataRefresh, logScores, updateState]);

  // Handle admin confirmation of both scorecards
  const handleAdminConfirmBoth = useCallback(async (): Promise<void> => {
    if (!playerMatch || !user || !userIsAdmin || !adminModeEnabled || !playerMatchId) return;

    updateState({ confirming: true });

    try {
      const { playerGrossTotal, opponentGrossTotal, playerNetTotal, opponentNetTotal, totalPoints } =
        computeMatchTotals(playerMatch, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts);

      // Confirm player side first, then opponent side (which triggers completion)
      const r1 = await serviceFactory.getScoreService().confirmScorecard({
        playerMatchId,
        side: 'player',
        grossScore: playerGrossTotal,
        netScore: playerNetTotal,
        opponentGrossScore: opponentGrossTotal,
        opponentNetScore: opponentNetTotal,
        points: totalPoints.player1Points,
        opponentPoints: totalPoints.player2Points,
        playerAbsent: playerMatch.player_absent ?? false,
        opponentAbsent: playerMatch.opponent_absent ?? false,
      });
      if (!r1.success) throw new Error(r1.error || 'Failed to confirm player side');

      const r2 = await serviceFactory.getScoreService().confirmScorecard({
        playerMatchId,
        side: 'opponent',
        grossScore: playerGrossTotal,
        netScore: playerNetTotal,
        opponentGrossScore: opponentGrossTotal,
        opponentNetScore: opponentNetTotal,
        points: totalPoints.player1Points,
        opponentPoints: totalPoints.player2Points,
        playerAbsent: playerMatch.player_absent ?? false,
        opponentAbsent: playerMatch.opponent_absent ?? false,
      });
      if (!r2.success) throw new Error(r2.error || 'Failed to confirm opponent side');

      updateState({ playerConfirmed: true, opponentConfirmed: true, confirming: false });

      if (onDataRefresh) await onDataRefresh();
    } catch (error) {
      logScores('Error with admin confirmation', error);
      const msg = error instanceof Error ? error.message : String(error);
      updateState({ confirming: false, showSaveError: true, saveError: `Failed to complete match: ${msg}` });
    }
  }, [playerMatch, user, userIsAdmin, adminModeEnabled, playerMatchId, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts, serviceFactory, onDataRefresh, logScores, updateState]);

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

  // Force-complete a match stuck in_progress despite both sides confirmed
  const handleForceComplete = useCallback(async (): Promise<void> => {
    if (!playerMatch || !playerMatchId || !userIsAdmin || !adminModeEnabled) return;

    updateState({ confirming: true });

    try {
      const { playerGrossTotal, opponentGrossTotal, playerNetTotal, opponentNetTotal, totalPoints } =
        computeMatchTotals(playerMatch, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts);

      const supabase = (serviceFactory.getScoreService() as any).supabase;
      const { data, error } = await supabase.rpc('admin_force_complete_player_match', {
        p_player_match_id:      playerMatchId,
        p_gross_score:          playerGrossTotal,
        p_net_score:            playerNetTotal,
        p_opponent_gross_score: opponentGrossTotal,
        p_opponent_net_score:   opponentNetTotal,
        p_points:               totalPoints.player1Points,
        p_opponent_points:      totalPoints.player2Points,
        p_player_absent:        playerMatch.player_absent ?? false,
        p_opponent_absent:      playerMatch.opponent_absent ?? false,
      });

      if (error) throw new Error(error.message);
      if (data && !data.success) throw new Error(data.error || 'Force complete failed');

      updateState({ playerConfirmed: true, opponentConfirmed: true, confirming: false });
      if (onDataRefresh) await onDataRefresh();
    } catch (error) {
      logScores('Error force-completing match', error);
      const msg = error instanceof Error ? error.message : String(error);
      updateState({ confirming: false, showSaveError: true, saveError: `Force complete failed: ${msg}` });
    }
  }, [playerMatch, playerMatchId, userIsAdmin, adminModeEnabled, holes, playerScores, opponentScores, playerStrokeCounts, opponentStrokeCounts, serviceFactory, onDataRefresh, logScores, updateState]);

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
    handleForceComplete,
    handleMarkSelfAbsent,
    handleMarkBothAbsent,
    setEditingScore: (editingScore) => updateState({ editingScore }),
    clearSaveError: () => updateState({ saveError: null, showSaveError: false }),
  };
};
