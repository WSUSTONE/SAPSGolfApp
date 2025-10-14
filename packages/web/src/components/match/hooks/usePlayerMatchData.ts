import { useState, useEffect, useCallback } from 'react';
import { useServiceFactory } from '../../../contexts/ServiceContext';
import { PlayerMatchExtended } from '@saps-golf/shared';
import { Hole, PlayerScores, createEmptyScores } from '@saps-golf/shared/types/scoreTypes';

interface PlayerMatchData {
  playerMatch: PlayerMatchExtended | null;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  holes: Hole[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export const usePlayerMatchData = (playerMatchId: string | undefined): PlayerMatchData => {
  const serviceFactory = useServiceFactory();
  const [data, setData] = useState<PlayerMatchData>({
    playerMatch: null,
    playerScores: createEmptyScores(),
    opponentScores: createEmptyScores(),
    holes: [],
    loading: true,
    error: null,
    refetch: async () => {},
  });

  const fetchData = useCallback(async () => {
    if (!playerMatchId) {
      setData(prev => ({ ...prev, loading: false, error: 'No player match ID provided' }));
      return;
    }

    setData(prev => ({ ...prev, loading: true, error: null }));

    try {
      console.log('usePlayerMatchData: Fetching data for player match ID:', playerMatchId);

      // 1. Fetch the player match data by ID
      const playerMatchData = await serviceFactory.getMatchesService().getPlayerMatchById(playerMatchId);
      
      console.log('usePlayerMatchData: Player match data fetched:', {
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
        setData(prev => ({ ...prev, loading: false, error: 'Player match not found' }));
        return;
      }
      console.log('About to call getCourseHoles with:', {
        courseId: playerMatchData.course_id,
        teeId: playerMatchData.tee_id,
        ninePlayed: playerMatchData.nine_played
      });
      // 2. Fetch course holes for the match
      const courseHoles = await serviceFactory.getMatchesService().getCourseHoles(
        playerMatchData.course_id,
        playerMatchData.tee_id,
        playerMatchData.nine_played
      );

      if (!courseHoles || courseHoles.length === 0) {
        setData(prev => ({ ...prev, loading: false, error: 'No holes found for this match' }));
        return;
      }

      // 3. Get all scores for this match using ScoreService
      console.log('usePlayerMatchData: Fetching scores for player match ID:', playerMatchId);
      const scoreService = serviceFactory.getScoreService();
      const matchScoresResponse = await scoreService.getMatchScores(playerMatchId);
      
      console.log('usePlayerMatchData: Score fetch response:', {
        success: matchScoresResponse.success,
        has_data: !!matchScoresResponse.data,
        error: matchScoresResponse.error,
        player_scores_count: matchScoresResponse.data?.player ? Object.keys(matchScoresResponse.data.player).length : 0,
        opponent_scores_count: matchScoresResponse.data?.opponent ? Object.keys(matchScoresResponse.data.opponent).length : 0
      });
      
      if (!matchScoresResponse.success || !matchScoresResponse.data) {
        console.warn('usePlayerMatchData: Score fetching failed:', matchScoresResponse.error);
        setData(prev => ({ ...prev, loading: false, error: matchScoresResponse.error || 'Failed to load scores' }));
        return;
      }

      // Use the match scores directly as they should already be in the correct format
      const matchScores = matchScoresResponse.data;
      const playerScores = matchScores.player || createEmptyScores();
      const opponentScores = matchScores.opponent || createEmptyScores();

      // Transform CourseHole[] to Hole[] format
      console.log('usePlayerMatchData: Course holes data:', courseHoles[0]);
      const transformedHoles: Hole[] = courseHoles.map(courseHole => ({
        number: courseHole.hole_number,
        par: courseHole.par,
        strokeIndex: (courseHole as any).handicap || courseHole.stroke_index, // Handle both field names
        yards: courseHole.yardage,
      }));
      console.log('usePlayerMatchData: Transformed holes:', transformedHoles.slice(0, 3));
      
      setData({
        playerMatch: playerMatchData,
        playerScores,
        opponentScores,
        holes: transformedHoles,
        loading: false,
        error: null,
        refetch: fetchData,
      });

    } catch (error) {
      console.error('usePlayerMatchData: Error fetching match data:', error);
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

  return data;
};
