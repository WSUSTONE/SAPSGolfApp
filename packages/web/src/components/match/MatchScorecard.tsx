import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSupabase } from '../../contexts/SupabaseContext';
import { MatchesService, AdminService, ServiceFactory } from '@saps-golf/shared';
import { InProgressMatch, PlayerMatchView, Score, CourseHole } from '@saps-golf/shared';
import { 
  Box, 
  Button, 
  CircularProgress, 
  Typography, 
  Table, 
  TableBody, 
  TableCell, 
  TableContainer, 
  TableHead, 
  TableRow, 
  Paper,
  Alert,
  TableFooter,
  IconButton,
  Tooltip
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';

interface MatchScorecardProps {}

interface MatchScorecardState {
  loading: boolean;
  error: string | null;
  match: InProgressMatch | null;
  players: PlayerMatchView[];
  scores: Score[];
  isAdmin: boolean;
  canEditScores: boolean;
  holes: CourseHole[];
  homePlayers: PlayerMatchView[];
  awayPlayers: PlayerMatchView[];
  homeTeamName: string;
  awayTeamName: string;
  homeTeamScore: number;
  awayTeamScore: number;
}

type ScoreUpdate = {
  scoreId: string;
  strokes: number;
};

const MatchScorecard: React.FC<MatchScorecardProps> = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const supabase = useSupabase();
  const [searchParams] = useSearchParams();
  
  // Initialize services
  const serviceFactory = useMemo(() => new ServiceFactory(supabase), [supabase]);
  const matchesService = useMemo(() => new MatchesService(supabase, serviceFactory), [supabase, serviceFactory]);
  const adminService = useMemo(() => new AdminService(supabase), [supabase]);

  if (!user) {
    navigate('/login');
    return null;
  }

  const [state, setState] = useState<MatchScorecardState>({
    loading: true,
    error: null,
    match: null,
    players: [],
    scores: [],
    isAdmin: false,
    canEditScores: false,
    holes: [],
    homePlayers: [],
    awayPlayers: [],
    homeTeamName: 'Home',
    awayTeamName: 'Away',
    homeTeamScore: 0,
    awayTeamScore: 0,
  });
  
  const [editingScores, setEditingScores] = useState<Record<string, number>>({});
  const [pendingUpdates, setPendingUpdates] = useState<ScoreUpdate[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  
  const {
    loading,
    error,
    match,
    players,
    scores,
    isAdmin,
    canEditScores,
    holes,
    homePlayers,
    awayPlayers,
    homeTeamName,
    awayTeamName,
    homeTeamScore,
    awayTeamScore,
  } = state;

  const updateState = useCallback((updates: Partial<MatchScorecardState>) => {
    setState((prev: MatchScorecardState) => ({
      ...prev,
      ...updates
    }));
  }, []);
  
  const startEditing = useCallback((scoreId: string, currentStrokes: number) => {
    setEditingScores((prev: Record<string, number>) => ({
      ...prev,
      [scoreId]: currentStrokes
    }));
  }, []);
  
  const cancelEditing = useCallback((scoreId: string) => {
    setEditingScores((prev: Record<string, number>) => {
      const newState = { ...prev };
      delete newState[scoreId];
      return newState;
    });
  }, []);
  
  const updateEditingScore = useCallback((scoreId: string, strokes: number) => {
    setEditingScores((prev: Record<string, number>) => ({
      ...prev,
      [scoreId]: strokes
    }));
  }, []);
  
  const addPendingUpdate = useCallback((scoreId: string, strokes: number) => {
    setPendingUpdates(prev => [...prev, { scoreId, strokes }]);
  }, []);
  
  const clearPendingUpdates = useCallback(() => {
    setPendingUpdates([]);
  }, []);

  const fetchData = useCallback(async () => {
    if (!matchId || !user?.id) return;
    
    try {
      updateState({ loading: true, error: null });
      const currentUserId = user.id;
      
      // Get the target player ID from URL params (defaults to current user)
      const targetPlayerId = searchParams.get('player') || currentUserId;
      
      console.log('MatchScorecard: Loading scorecard for match:', matchId, 'player:', targetPlayerId);
      
      // Check admin status
      const isAdmin = await adminService.isAdmin(currentUserId);
      
      // Fetch match details using the match ID
      const matchDetails = await matchesService.getMatchDetails(matchId);
      if (!matchDetails) {
        throw new Error('Match not found');
      }
      
      console.log('MatchScorecard: Match details loaded:', matchDetails);
      
      // Get all player matches for this match
      const playerMatches = await matchesService.getPlayerMatches(matchId);
      console.log('MatchScorecard: Player matches loaded:', playerMatches);
      
      // Find the specific player match for the target player
      const targetPlayerMatch = playerMatches.find(pm => pm.player_id === targetPlayerId);
      if (!targetPlayerMatch) {
        throw new Error('Player match not found for this player in this match');
      }
      
      console.log('MatchScorecard: Target player match found:', targetPlayerMatch);
      
      // Determine if the current user can edit this scorecard
      const canEdit = isAdmin || (currentUserId === targetPlayerId);
      
      let holes: CourseHole[] = [];
      if (targetPlayerMatch.course_id) {
        // Cast to any to handle potential type mismatch with tee_id
        const playerMatchAny = targetPlayerMatch as any;
        const courseData = await matchesService.getCourseHoles(
          targetPlayerMatch.course_id, 
          playerMatchAny.tee_id, 
          targetPlayerMatch.nine_played
        );
        holes = courseData || [];
      }
      
      // Get scores for this specific player match
      const scores = await matchesService.getScoresByMatchId(matchId, targetPlayerId);
      
      // Create a match object that matches the expected InProgressMatch type
      const matchForState = {
        ...targetPlayerMatch,
        home_team_id: matchDetails.home_team_id,
        away_team_id: matchDetails.away_team_id,
        home_team_name: matchDetails.home_team_name,
        away_team_name: matchDetails.away_team_name,
      };
      
      updateState({
        match: matchForState as any, // Cast to handle type differences
        players: {homePlayers: targetPlayerMatch.player_name, awayPlayers: targetPlayerMatch.opponent_name},
        scores,
        isAdmin,
        canEditScores: canEdit,
        holes,
        homePlayers: [],
        awayPlayers: [],
        homeTeamName: matchDetails.home_team_name || 'Home Team',
        awayTeamName: matchDetails.away_team_name || 'Away Team',
        homeTeamScore: matchData.home_team_score || 0,
        awayTeamScore: matchData.away_team_score || 0,
        loading: false,
        error: null
      });
      
    } catch (err) {
      console.error('Error fetching match data:', err);
      updateState({
        error: err instanceof Error ? err.message : 'An unknown error occurred',
        loading: false
      });
    }
  }, [matchId, user?.id, matchesService, adminService, updateState]);
  
  const saveAllScores = useCallback(async () => {
    if (pendingUpdates.length === 0) return;
    
    setIsSaving(true);
    try {
      await Promise.all(
        pendingUpdates.map(update => 
          matchesService.updateScore(update.scoreId, update.strokes)
        )
      );
      
      // Refresh scores after successful update
      if (matchId) {
        const updatedScores = await matchesService.getScoresByMatchId(matchId, user?.id || '');
        updateState({ scores: updatedScores });
      }
      
      clearPendingUpdates();
    } catch (err) {
      console.error('Error saving scores:', err);
      updateState({
        error: err instanceof Error ? err.message : 'Failed to save scores'
      });
    } finally {
      setIsSaving(false);
    }
  }, [pendingUpdates, matchId, matchesService, updateState, clearPendingUpdates]);

  // Initialize data when component mounts
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  // Auto-save pending updates when they change
  useEffect(() => {
    if (pendingUpdates.length > 0) {
      const timer = setTimeout(() => {
        saveAllScores();
      }, 2000); // 2 second debounce
      
      return () => clearTimeout(timer);
    }
  }, [pendingUpdates, saveAllScores]);
  
  const handleBack = useCallback(() => {
    if (pendingUpdates.length > 0 && 
        !window.confirm('You have unsaved changes. Are you sure you want to leave?')) {
      return;
    }
    navigate(-1);
  }, [navigate, pendingUpdates.length]);
  
  const handleScoreUpdate = useCallback((scoreId: string, strokes: number) => {
    addPendingUpdate(scoreId, strokes);
    cancelEditing(scoreId);
  }, [addPendingUpdate, cancelEditing]);
  
  const handleSaveAll = useCallback(async () => {
    await saveAllScores();
  }, [saveAllScores]);
  
  const getPlayerScore = useCallback((playerId: string, holeNumber: number): Score | null => {
    return scores.find(s => s.player_id === playerId && s.hole_number === holeNumber) || null;
  }, [scores]);
  
  const renderScoreCell = useCallback((playerId: string, holeNumber: number) => {
    const score = getPlayerScore(playerId, holeNumber);
    const scoreId = score?.id || `${playerId}-${holeNumber}`;
    const isEditing = scoreId in editingScores;
    
    if (isEditing) {
      return (
        <Box display="flex" alignItems="center">
          <input
            type="number"
            min="1"
            max="20"
            value={editingScores[scoreId] ?? ''}
            onChange={(e) => updateEditingScore(scoreId, parseInt(e.target.value) || 0)}
            style={{ width: '50px', marginRight: '4px' }}
          />
          <IconButton 
            size="small" 
            onClick={() => handleScoreUpdate(scoreId, editingScores[scoreId] || 0)}
            disabled={isSaving}
          >
            <SaveIcon fontSize="small" />
          </IconButton>
          <IconButton 
            size="small" 
            onClick={() => cancelEditing(scoreId)}
            disabled={isSaving}
          >
            <CancelIcon fontSize="small" />
          </IconButton>
        </Box>
      );
    }
    
    const pendingUpdate = pendingUpdates.find(u => u.scoreId === scoreId);
    const displayScore = pendingUpdate ? pendingUpdate.strokes : score?.strokes;
    
    return (
      <Box display="flex" alignItems="center">
        <span style={{ minWidth: '24px', display: 'inline-block' }}>
          {displayScore || '-'}
        </span>
        {canEditScores && !isSaving && (
          <Tooltip title="Edit score">
            <IconButton 
              size="small" 
              onClick={() => startEditing(scoreId, score?.strokes || 0)}
              disabled={isSaving}
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
    );
  }, [getPlayerScore, editingScores, pendingUpdates, canEditScores, isSaving, 
      handleScoreUpdate, startEditing, cancelEditing, updateEditingScore]);
  
  const calculateTotalScore = useCallback((playerId: string): number => {
    return scores
      .filter(s => s.player_id === playerId)
      .reduce((sum, score) => sum + (score.strokes || 0), 0);
  }, [scores]);
  
  const renderLoadingState = () => (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
      <CircularProgress />
    </Box>
  );
  
  const renderErrorState = (errorMessage: string) => (
    <Alert severity="error" sx={{ my: 2 }}>
      Error: {errorMessage}
    </Alert>
  );
  
  const renderNotFoundState = () => (
    <Box textAlign="center" p={4}>
      <Typography variant="h6" gutterBottom>
        Match not found
      </Typography>
      <Button
        variant="contained"
        color="primary"
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate(-1)}
        sx={{ mt: 2 }}
      >
        Go Back
      </Button>
    </Box>
  );
  
  if (loading) {
    return renderLoadingState();
  }
  
  if (error) {
    return renderErrorState(error);
  }
  
  if (!match) {
    return renderNotFoundState();
  }
  
  const renderScorecard = () => {
    const homeTeamName = homePlayers[0]?.team_name || 'Home Team';
    const awayTeamName = awayPlayers[0]?.team_name || 'Away Team';

    return (
      <Box mt={4}>
        <Typography variant="h5" gutterBottom>
          {match.course_name || 'Match Scorecard'}
        </Typography>

        <Box display="flex" justifyContent="space-between" mb={4}>
          <Paper elevation={3} sx={{ p: 2, width: '48%' }}>
            <Typography variant="h6">{homeTeamName}</Typography>
            {homePlayers.map(player => (
              <Box key={player.id} mt={1}>
                <Typography>{player.name} (HCP: {player.handicap})</Typography>

                <TableContainer component={Paper}>
                  <Table sx={{ minWidth: 650 }} aria-label="simple table">
                    <TableHead>
                      <TableRow>
                        <TableCell>Hole</TableCell>
                        {holes.map(hole => (
                          <TableCell key={hole.hole_number} align="right">{hole.hole_number}</TableCell>
                        ))}
                        <TableCell align="right">Total</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      <TableRow>
                        <TableCell>Par</TableCell>
                        {holes.map(hole => (
                          <TableCell key={hole.hole_number} align="right">{hole.par}</TableCell>
                        ))}
                        <TableCell align="right">{holes.reduce((sum, hole) => sum + hole.par, 0)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Gross</TableCell>
                        {holes.map(hole => (
                          <TableCell key={hole.hole_number} align="right">
                            {renderScoreCell(player.player_id, hole.hole_number)}
                          </TableCell>
                        ))}
                        <TableCell align="right">{calculateTotalScore(player.player_id)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ))}
          </Paper>
          <Paper elevation={3} sx={{ p: 2, width: '48%' }}>
            <Typography variant="h6">{awayTeamName}</Typography>
            {awayPlayers.map(player => (
              <Box key={player.player_id} mt={1}>
                <Typography>{player.player_name} (HCP: {player.player_index})</Typography>

                <TableContainer component={Paper}>
                  <Table sx={{ minWidth: 650 }} aria-label="simple table">
                    <TableHead>
                      <TableRow>
                        <TableCell>Hole</TableCell>
                        {holes.map(hole => (
                          <TableCell key={hole.hole_number} align="right">{hole.hole_number}</TableCell>
                        ))}
                        <TableCell align="right">Total</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      <TableRow>
                        <TableCell>Par</TableCell>
                        {holes.map(hole => (
                          <TableCell key={hole.hole_number} align="right">{hole.par}</TableCell>
                        ))}
                        <TableCell align="right">{holes.reduce((sum, hole) => sum + hole.par, 0)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Gross</TableCell>
                        {holes.map(hole => (
                          <TableCell key={hole.hole_number} align="right">
                            {renderScoreCell(player.player_id, hole.hole_number)}
                          </TableCell>
                        ))}
                        <TableCell align="right">{calculateTotalScore(player.player_id)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ))}
          </Paper>
        </Box>
      </Box>
    );
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={handleBack}
          disabled={isSaving}
        >
          Back to Matches
        </Button>
        
        {pendingUpdates.length > 0 && (
          <Button
            variant="contained"
            color="primary"
            startIcon={<SaveIcon />}
            onClick={handleSaveAll}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : `Save ${pendingUpdates.length} Changes`}
          </Button>
        )}
      </Box>
      
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">
          {homeTeamName} vs {awayTeamName}
        </Typography>
        
        <Box>
          <Typography variant="h6">
            {homeTeamName}: {homeTeamScore} - {awayTeamName}: {awayTeamScore}
          </Typography>
          <Typography variant="body2" color="text.secondary" textAlign="right">
            Status: {match.status.replace('_', ' ')}
            {match.course_name && ` • ${match.course_name}`}
            {match.match_date && ` • ${new Date(match.match_date).toLocaleDateString()}`}
          </Typography>
        </Box>
      </Box>
      
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      
      {renderScorecard()}
    </Box>
  );
};

export default MatchScorecard;

