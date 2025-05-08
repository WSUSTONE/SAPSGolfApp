import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Divider,
  Button,
  CircularProgress,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert
} from '@mui/material';
import {
  Edit as EditIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
  SportsTennis as SportsIcon,
  EmojiEvents as TrophyIcon
} from '@mui/icons-material';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { Match, HoleScore } from '../types/match';

const MatchDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [match, setMatch] = useState<any>(null);
  const [holeScores, setHoleScores] = useState<any[]>([]);
  const [playerData, setPlayerData] = useState<any>(null);
  const [editMode, setEditMode] = useState(false);
  const [scoreDialog, setScoreDialog] = useState(false);
  const [currentHole, setCurrentHole] = useState<any>(null);
  const [scoreInputs, setScoreInputs] = useState({
    player1Score: 0,
    player2Score: 0
  });
  const [notification, setNotification] = useState({
    show: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning'
  });

  useEffect(() => {
    const fetchMatchData = async () => {
      setLoading(true);
      try {
        if (!id) return;

        // Fetch match data
        const { data: matchData, error: matchError } = await supabase
          .from('matches')
          .select(`
            *,
            courses(*),
            player1:players!player1_id(*),
            player2:players!player2_id(*),
            team_match:team_matches(*)
          `)
          .eq('id', id)
          .single();

        if (matchError) throw matchError;
        setMatch(matchData);

        // Fetch hole scores
        const { data: scoreData, error: scoreError } = await supabase
          .from('hole_scores')
          .select('*')
          .eq('match_id', id)
          .order('hole_number');

        if (scoreError) throw scoreError;
        setHoleScores(scoreData || []);

        // Fetch current user's player data
        if (user) {
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email)
            .single();

          if (playerError && playerError.code !== 'PGRST116') throw playerError;
          setPlayerData(playerData);
        }

        // If no hole scores exist yet, initialize them
        if ((!scoreData || scoreData.length === 0) && matchData) {
          await initializeHoleScores(matchData);
        }
      } catch (error) {
        console.error('Error fetching match data:', error);
        setNotification({
          show: true,
          message: 'Failed to load match data',
          severity: 'error'
        });
      } finally {
        setLoading(false);
      }
    };

    fetchMatchData();
  }, [id, user]);

  const initializeHoleScores = async (matchData: any) => {
    try {
      // Get course holes
      const { data: holeData, error: holeError } = await supabase
        .from('holes')
        .select('*')
        .eq('course_id', matchData.course_id)
        .order('hole_number');

      if (holeError) throw holeError;

      if (holeData && holeData.length > 0) {
        // Create initial hole scores
        const initialScores = holeData.map(hole => ({
          match_id: matchData.id,
          hole_number: hole.hole_number,
          player1_score: 0,
          player2_score: 0,
          player1_net_score: 0,
          player2_net_score: 0,
          player1_points: 0,
          player2_points: 0,
          player1_gets_stroke: isStrokeHole(hole.stroke_index, matchData.player1_handicap),
          player2_gets_stroke: isStrokeHole(hole.stroke_index, matchData.player2_handicap)
        }));

        const { error: insertError } = await supabase
          .from('hole_scores')
          .insert(initialScores);

        if (insertError) throw insertError;

        // Fetch the newly created hole scores
        const { data: newScoreData, error: newScoreError } = await supabase
          .from('hole_scores')
          .select('*')
          .eq('match_id', matchData.id)
          .order('hole_number');

        if (newScoreError) throw newScoreError;
        setHoleScores(newScoreData || []);
      }
    } catch (error) {
      console.error('Error initializing hole scores:', error);
    }
  };

  const isStrokeHole = (strokeIndex: number, handicap: number) => {
    // For 9 holes, players get strokes on holes based on stroke index and their handicap
    return handicap >= strokeIndex;
  };

  const calculateNetScore = (grossScore: number, getsStroke: boolean) => {
    if (grossScore === 0) return 0; // No score entered yet
    return getsStroke ? grossScore - 1 : grossScore;
  };

  const calculatePoints = () => {
    // Calculate points for each hole
    const updatedScores = holeScores.map(hole => {
      if (hole.player1_score === 0 || hole.player2_score === 0) {
        // No scores entered yet
        return {
          ...hole,
          player1_net_score: 0,
          player2_net_score: 0,
          player1_points: 0,
          player2_points: 0
        };
      }

      const player1NetScore = calculateNetScore(hole.player1_score, hole.player1_gets_stroke);
      const player2NetScore = calculateNetScore(hole.player2_score, hole.player2_gets_stroke);

      let player1Points = 0;
      let player2Points = 0;

      if (player1NetScore < player2NetScore) {
        player1Points = 1;
      } else if (player2NetScore < player1NetScore) {
        player2Points = 1;
      } else {
        // Tie
        player1Points = 0.5;
        player2Points = 0.5;
      }

      return {
        ...hole,
        player1_net_score: player1NetScore,
        player2_net_score: player2NetScore,
        player1_points: player1Points,
        player2_points: player2Points
      };
    });

    return updatedScores;
  };

  const calculateTotalPoints = (scores: any[]) => {
    const validScores = scores.filter(score => score.player1_score > 0 && score.player2_score > 0);
    
    const player1HolePoints = validScores.reduce((sum, hole) => sum + hole.player1_points, 0);
    const player2HolePoints = validScores.reduce((sum, hole) => sum + hole.player2_points, 0);
    
    // Calculate total gross scores
    const player1GrossTotal = validScores.reduce((sum, hole) => sum + hole.player1_score, 0);
    const player2GrossTotal = validScores.reduce((sum, hole) => sum + hole.player2_score, 0);
    
    // Calculate total net scores
    const player1NetTotal = validScores.reduce((sum, hole) => sum + hole.player1_net_score, 0);
    const player2NetTotal = validScores.reduce((sum, hole) => sum + hole.player2_net_score, 0);
    
    // Award 3 points for overall low net score
    let player1MatchPoints = 0;
    let player2MatchPoints = 0;
    
    if (validScores.length === 9) { // Only award match points if all 9 holes are scored
      if (player1NetTotal < player2NetTotal) {
        player1MatchPoints = 3;
      } else if (player2NetTotal < player1NetTotal) {
        player2MatchPoints = 3;
      } else {
        // Tie for overall
        player1MatchPoints = 1.5;
        player2MatchPoints = 1.5;
      }
    }
    
    return {
      player1: {
        holePoints: player1HolePoints,
        matchPoints: player1MatchPoints,
        totalPoints: player1HolePoints + player1MatchPoints,
        grossTotal: player1GrossTotal,
        netTotal: player1NetTotal
      },
      player2: {
        holePoints: player2HolePoints,
        matchPoints: player2MatchPoints,
        totalPoints: player2HolePoints + player2MatchPoints,
        grossTotal: player2GrossTotal,
        netTotal: player2NetTotal
      }
    };
  };

  const handleOpenScoreDialog = (hole: any) => {
    setCurrentHole(hole);
    setScoreInputs({
      player1Score: hole.player1_score,
      player2Score: hole.player2_score
    });
    setScoreDialog(true);
  };

  const handleSaveScore = async () => {
    if (!currentHole) return;
    
    setSaving(true);
    try {
      // Update the hole score in state
      const updatedScores = holeScores.map(hole => 
        hole.id === currentHole.id 
          ? { 
              ...hole, 
              player1_score: scoreInputs.player1Score, 
              player2_score: scoreInputs.player2Score 
            } 
          : hole
      );
      
      // Update the database
      const { error } = await supabase
        .from('hole_scores')
        .update({
          player1_score: scoreInputs.player1Score,
          player2_score: scoreInputs.player2Score
        })
        .eq('id', currentHole.id);
        
      if (error) throw error;
      
      // Update state with new scores
      setHoleScores(updatedScores);
      
      // Recalculate points
      const scoresWithPoints = calculatePoints();
      setHoleScores(scoresWithPoints);
      
      // Calculate total points
      const totals = calculateTotalPoints(scoresWithPoints);
      
      // Update match with new point totals
      const { error: matchError } = await supabase
        .from('matches')
        .update({
          player1_points: totals.player1.totalPoints,
          player2_points: totals.player2.totalPoints,
          is_completed: scoresWithPoints.every(score => score.player1_score > 0 && score.player2_score > 0)
        })
        .eq('id', id);
        
      if (matchError) throw matchError;
      
      // Refresh match data
      const { data: matchData, error: fetchError } = await supabase
        .from('matches')
        .select(`
          *,
          courses(*),
          player1:players!player1_id(*),
          player2:players!player2_id(*),
          team_match:team_matches(*)
        `)
        .eq('id', id)
        .single();
        
      if (fetchError) throw fetchError;
      setMatch(matchData);
      
      setScoreDialog(false);
      setNotification({
        show: true,
        message: 'Score updated successfully',
        severity: 'success'
      });
    } catch (error: any) {
      console.error('Error saving score:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to save score',
        severity: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const isUserInMatch = () => {
    if (!match || !playerData) return false;
    return match.player1_id === playerData.id || match.player2_id === playerData.id;
  };

  const getMaxScore = (par: number, handicap: number, getsStroke: boolean) => {
    // Net double bogey is the max score
    const maxGrossScore = par + 2;
    return getsStroke ? maxGrossScore + 1 : maxGrossScore;
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  if (!match) {
    return (
      <Box textAlign="center" p={3}>
        <Typography variant="h5" gutterBottom>
          Match Not Found
        </Typography>
        <Button 
          variant="contained" 
          onClick={() => navigate('/matches')}
          sx={{ mt: 2 }}
        >
          Return to Matches
        </Button>
      </Box>
    );
  }

  const totals = calculateTotalPoints(holeScores);

  return (
    <Box>
      {notification.show && (
        <Alert 
          severity={notification.severity}
          sx={{ mb: 2 }}
          onClose={() => setNotification({ ...notification, show: false })}
        >
          {notification.message}
        </Alert>
      )}
      
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Match Details</Typography>
        {isUserInMatch() && (
          <Button
            variant="contained"
            startIcon={<EditIcon />}
            onClick={() => setEditMode(!editMode)}
          >
            {editMode ? 'View Mode' : 'Edit Scores'}
          </Button>
        )}
      </Box>
      
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Typography variant="h5" gutterBottom>
              {match.player1.name} vs {match.player2.name}
            </Typography>
            <Typography variant="body1">
              {match.courses.name} - {new Date(match.date).toLocaleDateString()}
            </Typography>
            <Box display="flex" mt={1}>
              <Chip 
                icon={<SportsIcon />}
                label={match.is_completed ? 'Completed' : 'In Progress'} 
                color={match.is_completed ? 'success' : 'primary'} 
                sx={{ mr: 1 }} 
              />
              {match.team_match && match.team_match.length > 0 && (
                <Chip 
                  icon={<TrophyIcon />}
                  label="Team Match" 
                  color="secondary" 
                />
              )}
            </Box>
          </Grid>
          
          <Grid item xs={12} md={6}>
            <Box display="flex" justifyContent="space-between">
              <Box>
                <Typography variant="subtitle1">
                  {match.player1.name}
                </Typography>
                <Typography variant="body2">
                  Handicap: {match.player1_handicap}
                </Typography>
              </Box>
              <Box textAlign="right">
                <Typography variant="subtitle1">
                  {match.player2.name}
                </Typography>
                <Typography variant="body2">
                  Handicap: {match.player2_handicap}
                </Typography>
              </Box>
            </Box>
          </Grid>
        </Grid>
      </Paper>
      
      <Grid container spacing={3}>
        <Grid item xs={12}>
          <Card>
            <CardHeader 
              title="Scorecard" 
              subheader="* indicates player gets a stroke on this hole"
            />
            <Divider />
            <CardContent>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Hole</TableCell>
                      <TableCell align="center">Par</TableCell>
                      <TableCell align="center">Index</TableCell>
                      <TableCell align="center">{match.player1.name}</TableCell>
                      <TableCell align="center">Net</TableCell>
                      <TableCell align="center">Points</TableCell>
                      <TableCell align="center">{match.player2.name}</TableCell>
                      <TableCell align="center">Net</TableCell>
                      <TableCell align="center">Points</TableCell>
                      {editMode && <TableCell align="center">Edit</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {holeScores.map((hole) => {
                      // Find the hole data to get par
                      const holeData = match.courses.holes?.find((h: any) => h.hole_number === hole.hole_number);
                      const par = holeData?.par || 4;
                      
                      return (
                        <TableRow key={hole.id}>
                          <TableCell>{hole.hole_number}</TableCell>
                          <TableCell align="center">{par}</TableCell>
                          <TableCell align="center">{holeData?.stroke_index || '-'}</TableCell>
                          <TableCell align="center">
                            {hole.player1_score || '-'}
                            {hole.player1_gets_stroke && '*'}
                          </TableCell>
                          <TableCell align="center">
                            {hole.player1_net_score > 0 ? hole.player1_net_score : '-'}
                          </TableCell>
                          <TableCell align="center">
                            {hole.player1_points > 0 ? hole.player1_points : '-'}
                          </TableCell>
                          <TableCell align="center">
                            {hole.player2_score || '-'}
                            {hole.player2_gets_stroke && '*'}
                          </TableCell>
                          <TableCell align="center">
                            {hole.player2_net_score > 0 ? hole.player2_net_score : '-'}
                          </TableCell>
                          <TableCell align="center">
                            {hole.player2_points > 0 ? hole.player2_points : '-'}
                          </TableCell>
                          {editMode && (
                            <TableCell align="center">
                              <IconButton 
                                size="small" 
                                onClick={() => handleOpenScoreDialog(hole)}
                                disabled={!isUserInMatch()}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                    <TableRow sx={{ '& td': { fontWeight: 'bold' } }}>
                      <TableCell>Total</TableCell>
                      <TableCell align="center">-</TableCell>
                      <TableCell align="center">-</TableCell>
                      <TableCell align="center">{totals.player1.grossTotal || '-'}</TableCell>
                      <TableCell align="center">{totals.player1.netTotal || '-'}</TableCell>
                      <TableCell align="center">{totals.player1.holePoints}</TableCell>
                      <TableCell align="center">{totals.player2.grossTotal || '-'}</TableCell>
                      <TableCell align="center">{totals.player2.netTotal || '-'}</TableCell>
                      <TableCell align="center">{totals.player2.holePoints}</TableCell>
                      {editMode && <TableCell align="center">-</TableCell>}
                    </TableRow>
                    <TableRow sx={{ '& td': { fontWeight: 'bold' } }}>
                      <TableCell colSpan={4}>Match Points (Low Net Total)</TableCell>
                      <TableCell align="center" colSpan={2}>{totals.player1.matchPoints}</TableCell>
                      <TableCell align="center" colSpan={2}>{totals.player2.matchPoints}</TableCell>
                      <TableCell align="center">-</TableCell>
                      {editMode && <TableCell align="center">-</TableCell>}
                    </TableRow>
                    <TableRow sx={{ '& td': { fontWeight: 'bold', fontSize: '1.1em' } }}>
                      <TableCell colSpan={4}>Total Points</TableCell>
                      <TableCell 
                        align="center" 
                        colSpan={2}
                        sx={{ 
                          color: totals.player1.totalPoints > totals.player2.totalPoints ? 'success.main' : 
                                 totals.player1.totalPoints < totals.player2.totalPoints ? 'error.main' : 'inherit'
                        }}
                      >
                        {totals.player1.totalPoints}
                      </TableCell>
                      <TableCell 
                        align="center" 
                        colSpan={2}
                        sx={{ 
                          color: totals.player2.totalPoints > totals.player1.totalPoints ? 'success.main' : 
                                 totals.player2.totalPoints < totals.player1.totalPoints ? 'error.main' : 'inherit'
                        }}
                      >
                        {totals.player2.totalPoints}
                      </TableCell>
                      <TableCell align="center">-</TableCell>
                      {editMode && <TableCell align="center">-</TableCell>}
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      
      {/* Score Entry Dialog */}
      <Dialog open={scoreDialog} onClose={() => setScoreDialog(false)}>
        <DialogTitle>Enter Scores for Hole {currentHole?.hole_number}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1, minWidth: '300px' }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label={`${match.player1.name}${currentHole?.player1_gets_stroke ? ' (gets stroke)' : ''}`}
                type="number"
                value={scoreInputs.player1Score}
                onChange={(e) => setScoreInputs({ ...scoreInputs, player1Score: parseInt(e.target.value) || 0 })}
                InputProps={{ inputProps: { min: 0 } }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label={`${match.player2.name}${currentHole?.player2_gets_stroke ? ' (gets stroke)' : ''}`}
                type="number"
                value={scoreInputs.player2Score}
                onChange={(e) => setScoreInputs({ ...scoreInputs, player2Score: parseInt(e.target.value) || 0 })}
                InputProps={{ inputProps: { min: 0 } }}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setScoreDialog(false)} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button 
            onClick={handleSaveScore} 
            color="primary" 
            startIcon={<SaveIcon />}
            disabled={saving}
          >
            {saving ? <CircularProgress size={24} /> : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MatchDetail;
