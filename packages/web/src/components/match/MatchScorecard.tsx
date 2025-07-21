import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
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
import { PlayerMatchExtended } from '@saps-golf/shared';
import { 
  Hole, 
  PlayerScores,
  HoleNumber,
  createEmptyScores
} from '@saps-golf/shared/types/scoreTypes';
import { getStrokeCountsPerHole } from '@saps-golf/shared/utils/scoreCalculations';
import { formatHandicapForDisplay } from '@saps-golf/shared/utils/handicapUtils';
import { ScoreRow } from './ScoreRow';
import debounce from 'lodash/debounce';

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
    score: number | null;
    playerId: string;
  } | null;
}

const MatchScorecard: React.FC = (): React.ReactElement | null => {
  const { id: playerMatchId } = useParams<{ id: string }>();
  const { user } = useAuth();
  const serviceFactory = useServiceFactory();
  const navigate = useNavigate();
  const theme = useTheme();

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
      const isAdmin = await serviceFactory.getAdminService().isAdmin(user.id);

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

      // Return if no holes found
      if (!courseHoles || courseHoles.length === 0) {
        updateState({ loading: false, error: 'No holes found for this match' });
        return;
      }

          // 3. Get all scores for this match using ScoreService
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
      const isPlayerInMatch = playerMatchData.player_id === user.id || 
                            (playerMatchData.opponent_id === user.id);
      
      updateState({
        loading: false,
        playerMatch: playerMatchData,
        playerScores,
        opponentScores,
        canEditScores: isAdmin || isPlayerInMatch,
        holes: courseHoles,
        pendingSaves: {},
        showSaveSuccess: false,
        showSaveError: false,
        editingScore: null,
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
        [holeNumber]: score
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
      await serviceFactory.getScoreService().setPlayerScore(
        playerMatch.match_id,
        playerId,
        holeNumber,
        score
      );
      
      // Update state to show success
      updateState(prev => ({
        ...prev,
        pendingSaves: {
          ...prev.pendingSaves,
          [saveKey]: false
        },
        showSaveSuccess: true
      }));
      
      // Hide success message after 3 seconds
      const timer = setTimeout(() => {
        updateState(prev => ({
          ...prev,
          showSaveSuccess: false
        }));
      }, 3000);
      
      return () => clearTimeout(timer);
      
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

  // Get the player's stroke counts per hole based on their handicap
  const playerStrokeCounts = useMemo<Map<number, number>>(() => {
    console.log('Player stroke calculation - playerMatch:', {
      player_handicap: playerMatch?.player_handicap,
      opponent_handicap: playerMatch?.opponent_handicap,
      player_name: playerMatch?.player_name,
      opponent_name: playerMatch?.opponent_name,
      holes_length: holes.length
    });
    
    if (playerMatch?.player_handicap == null || playerMatch?.opponent_handicap == null || !holes.length) {
      console.log('Skipping stroke calculation - missing data:', {
        player_hcp: playerMatch?.player_handicap,
        opponent_hcp: playerMatch?.opponent_handicap,
        missing_player_hcp: playerMatch?.player_handicap == null,
        missing_opponent_hcp: playerMatch?.opponent_handicap == null,
        missing_holes: !holes.length
      });
      return new Map();
    }
    
    return getStrokeCountsPerHole(
      playerMatch.player_handicap,
      playerMatch.opponent_handicap,
      holes.map(h => (h as any).stroke_index || h.strokeIndex)
    );
  }, [playerMatch?.player_handicap, playerMatch?.opponent_handicap, holes]);
  
  // Get the opponent's stroke counts per hole based on their handicap
  const opponentStrokeCounts = useMemo<Map<number, number>>(() => {
    if (playerMatch?.opponent_handicap == null || playerMatch?.player_handicap == null || !holes.length) return new Map();
    return getStrokeCountsPerHole(
      playerMatch.opponent_handicap,
      playerMatch.player_handicap,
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

  // Helper function to check if a hole is a stroke hole
  const isStrokeHole = useCallback((holeNumber: number, strokeHoles?: Set<number> | number[] | undefined): boolean => {
    if (!strokeHoles) return false;
    if (strokeHoles instanceof Set) {
      return strokeHoles.has(holeNumber);
    }
    return strokeHoles.includes(holeNumber);
  }, []);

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
          {playerMatch.course_name} - {playerMatch.nine_played === 'front' ? 'Front 9' : 'Back 9'}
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
                <TableCell key={hole.hole_number} align="center">{hole.hole_number}</TableCell>
              ))}
              <TableCell align="center">{playerTotal}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Par</TableCell>
              {holes.map(hole => (
                <TableCell key={`par-${hole.hole_number}`} align="center">{hole.par}</TableCell>
              ))}
              <TableCell align="center">
                {holes.reduce((sum, hole) => sum + hole.par, 0)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>SI</TableCell>
              {holes.map(hole => (
                <TableCell 
                  key={`stroke-index-${hole.hole_number}`} 
                  align="center"
                >
                  {hole.stroke_index}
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
              total={playerTotal}
              onScoreClick={(holeNumber, score, playerId) => {
                updateState({
                  editingScore: { 
                    holeNumber,
                    score: scoreValue,
                    playerId
                  }
                });
              }}
              onScoreChange={(value) => {
                if (!state.editingScore) return;
                updateState({
                  editingScore: {
                    ...state.editingScore,
                    score: typeof value === 'number' ? value : parseInt(value, 10)
                  }
                });
              }}
              onScoreSave={handleScoreSave}
              onEditCancel={() => updateState({ editingScore: null })}
            />

            {playerMatch.opponent_id && (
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
                total={opponentTotal}
                onScoreClick={(holeNumber, score, playerId) => {
                  updateState({
                    editingScore: { 
                      holeNumber,
                      score: scoreValue,
                      playerId
                    }
                  });
                }}
                onScoreChange={(value) => {
                  if (!state.editingScore) return;
                  updateState({
                    editingScore: {
                      ...state.editingScore,
                      score: typeof value === 'number' ? value : parseInt(value, 10)
                    }
                  });
                }}
                onScoreSave={handleScoreSave}
                onEditCancel={() => updateState({ editingScore: null })}
              />
            )}

            <TableRow>
              <TableCell>Result</TableCell>
              <TableCell colSpan={holes.length + 1} align="center">
                {playerTotal === opponentTotal ? (
                  'Match Tied'
                ) : playerTotal < opponentTotal ? (
                  `${playerMatch.player_name} leads by ${opponentTotal - playerTotal}`
                ) : (
                  playerMatch.opponent_name 
                    ? `${playerMatch.opponent_name} leads by ${playerTotal - opponentTotal}`
                    : 'Match in progress'
                )}
              </TableCell>
            </TableRow>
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