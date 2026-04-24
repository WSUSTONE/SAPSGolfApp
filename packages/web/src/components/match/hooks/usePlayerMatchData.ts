import { useState, useEffect, useCallback } from 'react';
import { useServiceFactory } from '../../../contexts/ServiceContext';
import { useDebugLogger } from '../../../contexts/DebugLoggingContext';
import { PlayerMatchExtended } from '@saps-golf/core';
import { Hole, PlayerScores, createEmptyScores } from '@saps-golf/core/types/scoreTypes';

interface PlayerMatchData {
  playerMatch: PlayerMatchExtended | null;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  holes: Hole[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  patchPlayerMatch: (patch: Partial<PlayerMatchExtended>) => void;
}

export const usePlayerMatchData = (playerMatchId: string | undefined): PlayerMatchData => {
  const serviceFactory = useServiceFactory();
  const logMatch = useDebugLogger('matches', 'usePlayerMatchData');
  const patchPlayerMatch = useCallback((patch: Partial<PlayerMatchExtended>) => {
    setData(prev => ({
      ...prev,
      playerMatch: prev.playerMatch ? { ...prev.playerMatch, ...patch } : null,
    }));
  }, []);

  const [data, setData] = useState<PlayerMatchData>({
    playerMatch: null,
    playerScores: createEmptyScores(),
    opponentScores: createEmptyScores(),
    holes: [],
    loading: true,
    error: null,
    refetch: async () => {},
    patchPlayerMatch,
  });

  const fetchData = useCallback(async () => {
    if (!playerMatchId) {
      setData(prev => ({ ...prev, loading: false, error: 'No player match ID provided' }));
      return;
    }

    setData(prev => ({ ...prev, loading: true, error: null }));

    try {
      logMatch('Fetching data for player match ID:', playerMatchId);

      // 1. Fetch the player match data by ID
      const playerMatchData = await serviceFactory.getMatchesService().getPlayerMatchById(playerMatchId);
      
      if (!playerMatchData) {
        setData(prev => ({ ...prev, loading: false, error: 'Player match not found' }));
        return;
      }
      // 2. Fetch course holes for the match
      const courseHoles = await serviceFactory.getMatchesService().getCourseHoles(
        playerMatchData.course_id,
        playerMatchData.tee_id!,
        playerMatchData.nine_played
      );

      if (!courseHoles || courseHoles.length === 0) {
        setData(prev => ({ ...prev, loading: false, error: 'No holes found for this match' }));
        return;
      }

      // 3. Get all scores for this match using ScoreService
      const scoreService = serviceFactory.getScoreService();
      const matchScoresResponse = await scoreService.getMatchScores(playerMatchId);
      
      if (!matchScoresResponse.success || !matchScoresResponse.data) {
        setData(prev => ({ ...prev, loading: false, error: matchScoresResponse.error || 'Failed to load scores' }));
        return;
      }

      // Use the match scores directly as they should already be in the correct format
      const matchScores = matchScoresResponse.data;
      const playerScores = matchScores.player || createEmptyScores();
      const opponentScores = matchScores.opponent || createEmptyScores();

      // Transform CourseHole[] to Hole[] format
      const transformedHoles: Hole[] = courseHoles.map(courseHole => ({
        number: courseHole.hole_number,
        par: courseHole.par,
        strokeIndex: (courseHole as any).handicap || courseHole.stroke_index, // Handle both field names
        yards: courseHole.yardage,
      }));
      
      setData({
        playerMatch: playerMatchData,
        playerScores,
        opponentScores,
        holes: transformedHoles,
        loading: false,
        error: null,
        refetch: fetchData,
        patchPlayerMatch,
      });

    } catch (error) {
      logMatch('Error fetching match data:', error);
      setData(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to load match data. Please try again.',
      }));
    }
  }, [playerMatchId, serviceFactory]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Return patchPlayerMatch directly (not from data state) so it's always the
  // stable useCallback reference, unaffected by setData calls.
  return { ...data, patchPlayerMatch };
};
