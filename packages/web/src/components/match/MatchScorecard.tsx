import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSupabase } from '../../contexts/SupabaseContext';
import { MatchesService, AdminService, ServiceFactory } from '@saps-golf/shared';
import { getDifferentialStrokeIndexesForNine } from '@saps-golf/shared';
import { 
  PlayerMatchExtended, 
  Score,
  CourseHole
} from '@saps-golf/shared';
import { 
  Button, 
  Typography, 
  Box, 
  Paper, 
  Table, 
  TableBody, 
  TableCell, 
  TableContainer, 
  TableHead, 
  TableRow, 
  Tooltip,
  CircularProgress, 
  Alert
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';

interface MatchScorecardState {
  loading: boolean;
  error: string | null;
  playerMatch: PlayerMatchExtended;
  playerScores: Score[];
  opponentScores: Score[];
  isAdmin: boolean;
  canEditScores: boolean;
  holes: CourseHole[];
  saving: boolean;
  saveError: string | null;
  editingScores: Record<string, number>;
}

const MatchScorecard = (): React.ReactElement | null => {
  const { id: playerMatchId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const supabase = useSupabase();
  
  // Initialize services
  const serviceFactory = useMemo(() => new ServiceFactory(supabase), [supabase]);
  const matchesService = useMemo(() => new MatchesService(supabase, serviceFactory), [supabase, serviceFactory]);
  const adminService = useMemo(() => new AdminService(supabase), [supabase]);

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  // Component state
  const [state, setState] = useState<MatchScorecardState>({
    loading: true,
    error: null,
    playerMatch: {} as PlayerMatchExtended,
    playerScores: [],
    opponentScores: [],
    isAdmin: false,
    canEditScores: false,
    holes: [],
    saving: false,
    saveError: null,
    editingScores: {}
  });
  
  const { 
    loading, 
    error, 
    playerMatch, 
    playerScores, 
    opponentScores, 
    isAdmin,
    canEditScores,
    holes,
    saving,
    saveError,
    editingScores
  } = state;

  const updateState = useCallback((updates: Partial<MatchScorecardState>) => {
    setState(prevState => ({ ...prevState, ...updates }));
  }, []);

  // Fetch all data needed for the scorecard
  const fetchData = useCallback(async () => {
    if (!playerMatchId || !user) return;
    
    try {
      updateState({ loading: true, error: null });
      
      // 1. Fetch the player match extended data using getPlayerInProgressMatch
      const playerMatchData = await matchesService.getPlayerInProgressMatch(user.id);
      if (!playerMatchData) {
        updateState({ loading: false, error: 'Player match not found' });
        return;
      }
      
      // Debug: Log the player handicap value to see what's being returned
      console.log('Player match data:', playerMatchData);
      console.log('Player handicap value:', playerMatchData.player_handicap);
      console.log('Player handicap type:', typeof playerMatchData.player_handicap);
      console.log('Opponent handicap value:', playerMatchData.opponent_handicap);
      

      // 2. Check if user is admin or the player in this match
      // const isUserAdmin = await adminService.isAdmin(user.id); // Removed - not currently used
      
      // 3. Fetch course holes for the match
      const courseHoles = await matchesService.getCourseHoles(
        playerMatchData.course_id,
        playerMatchData.tee_id, // Use the correct tee_id from the player match
        playerMatchData.nine_played
      );
      
      // Return if no holes found
      let holesList = courseHoles;
      if (!holesList || holesList.length === 0) {
       updateState({ loading: false, error: 'No holes found for this match' });
       return;
      }
      
      // 4. Fetch player scores
      let playerScores: Score[] = [];
      try {
        playerScores = await matchesService.getScoresByPlayerMatchId(playerMatchId);
      } catch (error) {
        console.error('Error fetching player scores:', error);
      }
      
      // 5. Fetch opponent scores
      // First get the opponent's player match ID
      let opponentScores: Score[] = [];
      if (playerMatchData.opponent_id) {
        try {
          // This is a simplified approach - in a real implementation, we would need to
          // fetch the opponent's player match ID first
          // For now, we'll just use empty opponent scores
          console.log('Would fetch opponent scores for opponent ID:', playerMatchData.opponent_id);
        } catch (error) {
          console.error('Error fetching opponent scores:', error);
        }
      }
      
      // Create default scores if none exist
      if (playerScores.length === 0) {
        const defaultScores = holesList.map(hole => ({
          id: `${playerMatchData.player_id}-${hole.hole_number}`,
          match_id: playerMatchData.match_id,
          player_id: playerMatchData.player_id,
          opponent_id: playerMatchData.opponent_id || '',
          hole_number: hole.hole_number,
          gross_score: 0,
          points: 0
        } as Score));
        
        playerScores = defaultScores;
      }
      
      // 7. Create default scores
      if (opponentScores.length === 0 && playerMatchData.opponent_id) {
        const defaultOpponentScores = holesList.map(hole => ({
          id: `${playerMatchData.opponent_id}-${hole.hole_number}`,
          match_id: playerMatchData.match_id,
          player_id: playerMatchData.opponent_id,
          opponent_id: playerMatchData.player_id,
          hole_number: hole.hole_number,
          gross_score: 0,
          points: 0
        } as Score));
        
        opponentScores = defaultOpponentScores;
      }
      
      const playerMatch = playerMatchData;
      // 8. Update state with all fetched data
      updateState({
        loading: false,
        playerMatch,
        playerScores,
        opponentScores,
        isAdmin,
        canEditScores: isAdmin || playerMatch.player_id === user.id,
        holes: holesList,
      });
      
    } catch (error) {
      console.error('Error fetching match data:', error);
      updateState({
        loading: false,
        error: 'Failed to load match data. Please try again.'
      });
    }
  }, [playerMatchId, user, matchesService, adminService, updateState]);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [fetchData, user]);

  // Save scores to the database
  const saveScores = useCallback(async (updates: { id: string, grossScore: number }[]) => {
    if (updates.length === 0 || !playerMatch) return;
    
    try {
      updateState({ saving: true, saveError: null });
      
      for (const { id: scoreId, grossScore } of updates) {
        const score = [...playerScores, ...opponentScores].find(s => s.id === scoreId);
        
        if (score) {
          if (score.id === playerMatch.player_id + '-' + score.hole_number) {
            // Create new score
            await matchesService.createScore(
              playerMatch.match_id,
              playerMatch.player_id,
              score.hole_number,
              grossScore
            );
          } else {
            // Update existing score
            await matchesService.updateScore(scoreId, grossScore);
          }
        }
      }
      
      // Refresh data after saving
      await fetchData();
      updateState({ saving: false });
      
    } catch (error) {
      console.error('Error saving scores:', error);
      updateState({ 
        saving: false, 
        saveError: 'Failed to save scores. Please try again.'
      });
    }
  }, [fetchData, playerMatch, playerScores, opponentScores]);

  // Score editing functions
  const startEditing = useCallback((scoreId: string, currentValue: number) => {
    // Create a prompt for the new score value
    const newValue = window.prompt('Enter new score:', currentValue.toString());
    if (newValue === null) return; // User cancelled
    
    const numValue = parseInt(newValue, 10);
    if (!isNaN(numValue) && numValue >= 0) {
      // Update the score immediately
      saveScores([{ id: scoreId, grossScore: numValue }]);
    }
  }, [saveScores]);

  const cancelEditing = useCallback(() => {
    updateState({ editingScores: {} });
  }, [updateState]);



  const saveEditingScores = useCallback(() => {
    saveScores(Object.entries(editingScores).map(([id, grossScore]) => ({ id, grossScore })));
  }, [editingScores, saveScores]);

  // Calculate stroke holes for player and opponent
  const playerStrokeHoles = useMemo(() => {
    if (!playerMatch || !holes.length) return [];
    const playerHandicap = playerMatch.player_handicap || 0;
    const opponentHandicap = playerMatch.opponent_handicap || 0;
    const strokeIndexes = holes.map(hole => hole.stroke_index);
    return getDifferentialStrokeIndexesForNine(playerHandicap, opponentHandicap, strokeIndexes);
  }, [playerMatch, holes]);

  const opponentStrokeHoles = useMemo(() => {
    if (!playerMatch || !holes.length) return [];
    const playerHandicap = playerMatch.player_handicap || 0;
    const opponentHandicap = playerMatch.opponent_handicap || 0;
    const strokeIndexes = holes.map(hole => hole.stroke_index);
    return getDifferentialStrokeIndexesForNine(opponentHandicap, playerHandicap, strokeIndexes);
  }, [playerMatch, holes]);

  // Calculate total scores
  const calculateTotal = useCallback((scores: Score[]) => {
    return scores.reduce((total, score) => total + (score.gross_score || 0), 0);
  }, []);

  // Navigate back to matches
  const goBack = useCallback(() => {
    navigate('/matches');
  }, [navigate]);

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
        <Button 
          startIcon={<ArrowBackIcon />} 
          onClick={goBack}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }

  if (!playerMatch) {
    return (
      <Box m={2}>
        <Alert severity="warning">Match data not found.</Alert>
        <Button 
          startIcon={<ArrowBackIcon />} 
          onClick={goBack}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }

  const playerTotal = calculateTotal(playerScores);
  const opponentTotal = calculateTotal(opponentScores);
  
  const isEditing = Object.keys(editingScores).length > 0;

  return (
    <Box sx={{ p: 2 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Button 
          startIcon={<ArrowBackIcon />} 
          onClick={goBack}
        >
          Back to Matches
        </Button>
        
        {canEditScores && (
          <Box>
            {!isEditing ? (
              <Button 
                startIcon={<EditIcon />} 
                variant="contained" 
                color="primary"
                onClick={() => {
                  // Start editing with current scores
                  const initialEditing: Record<string, number> = {};
                  playerScores.forEach(score => {
                    initialEditing[score.id || ''] = score.gross_score || 0;
                  });
                  updateState({ editingScores: initialEditing });
                }}
              >
                Edit Scores
              </Button>
            ) : (
              <Box>
                <Button 
                  startIcon={<SaveIcon />}
                  variant="contained"
                  color="primary"
                  onClick={saveEditingScores}
                  disabled={saving}
                  sx={{ ml: 2 }}
                >
                  {saving ? 'Saving...' : 'Save'}
                </Button>
                <Button 
                  startIcon={<CancelIcon />} 
                  variant="outlined" 
                  color="secondary"
                  onClick={cancelEditing}
                  disabled={saving}
                >
                  Cancel
                </Button>
              </Box>
            )}
          </Box>
        )}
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
                <TableCell key={`stroke-index-${hole.hole_number}`} align="center">{hole.stroke_index}</TableCell>
              ))}
              <TableCell align="center">-</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableCell>
                <Tooltip title={playerMatch.player_name}>
                  <Typography variant="body2" noWrap>
                    {playerMatch.player_name} (HCP: {playerMatch.player_handicap || 0})
                  </Typography>
                </Tooltip>
              </TableCell>
              {playerScores.map(score => {
                const holeIndex = holes.findIndex(h => h.hole_number === score.hole_number);
                const hole = holes[holeIndex];
                const getsStroke = hole && playerStrokeHoles.includes(hole.stroke_index);
                
                return (
                  <TableCell 
                    key={`player-${score.hole_number}`} 
                    align="center"
                    sx={getsStroke ? { backgroundColor: 'rgba(0, 255, 0, 0.1)' } : {}}
                  >
                    {canEditScores && !saving ? (
                      <Tooltip title="Click to edit">
                        <Box 
                          onClick={() => startEditing(score.id || '', score.gross_score || 0)}
                          sx={{ cursor: 'pointer', textDecoration: 'underline' }}
                        >
                          {score.gross_score || '-'}{getsStroke ? '*' : ''}
                        </Box>
                      </Tooltip>
                    ) : (
                      <>{score.gross_score || '-'}{getsStroke ? '*' : ''}</>
                    )}
                  </TableCell>
                );
              })}
              <TableCell align="center">
                <Typography variant="body2" fontWeight="bold">
                  {playerTotal} 
                </Typography>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>
                <Tooltip title={playerMatch.opponent_name}>
                  <Typography variant="body2" noWrap>
                    {playerMatch.opponent_name} (HCP: {playerMatch.opponent_handicap || 0})
                  </Typography>
                </Tooltip>
              </TableCell>
              {opponentScores.map(score => {
                const holeIndex = holes.findIndex(h => h.hole_number === score.hole_number);
                const hole = holes[holeIndex];
                const getsStroke = hole && opponentStrokeHoles.includes(hole.stroke_index);
                
                return (
                  <TableCell 
                    key={`opponent-${score.hole_number}`} 
                    align="center"
                    sx={getsStroke ? { backgroundColor: 'rgba(0, 255, 0, 0.1)' } : {}}
                  >
                    {score.gross_score || '-'}{getsStroke ? '*' : ''}
                  </TableCell>
                );
              })}
              <TableCell align="center">
                <Typography variant="body2" fontWeight="bold">
                  {opponentTotal} 
                </Typography>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Result</TableCell>
              <TableCell colSpan={holes.length + 1} align="center">
                {playerTotal === opponentTotal ? (
                  'Match Tied'
                ) : playerTotal < opponentTotal ? (
                  `${playerMatch.player_name} leads by ${opponentTotal - playerTotal}`
                ) : (
                  `${playerMatch.opponent_name} leads by ${playerTotal - opponentTotal}`
                )}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      <Box mb={2}>
        <Typography variant="h6" gutterBottom>
          Match Result
        </Typography>
        <Typography variant="body1">
          {playerTotal < opponentTotal ? (
            `${playerMatch.player_name} wins by ${opponentTotal - playerTotal} strokes`
          ) : playerTotal > opponentTotal ? (
            `${playerMatch.opponent_name} wins by ${playerTotal - opponentTotal} strokes`
          ) : (
            'Match tied'
          )}
        </Typography>
      </Box>
    </Box>
  );
};

export default MatchScorecard;