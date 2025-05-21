import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  CircularProgress,
  TextField,
  Grid,
  Alert,
  Snackbar,
  InputAdornment,
  Tabs,
  Tab,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Calculate as CalculateIcon,
  Print as PrintIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';
import { 
  Tournament, 
  TournamentRound, 
  TournamentPlayer, 
  TournamentTeam,
  ScoringTypeRequiresTeams 
} from '../../types/tournament';

interface CourseHole {
  hole_number: number;
  par: number;
  index: number;
}

interface PlayerScore {
  id?: string;
  tournament_id: string;
  round_id: string;
  player_id: string;
  gross_score: number | null;
  net_score: number | null;
  hole_scores: { [key: number]: number | null };
  dnf: boolean;
}

const TournamentScores = () => {
  const { tournamentId, roundId } = useParams<{ tournamentId: string; roundId: string }>();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [round, setRound] = useState<TournamentRound | null>(null);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayer[]>([]);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [scores, setScores] = useState<PlayerScore[]>([]);
  const [tabValue, setTabValue] = useState(0);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<'success' | 'error'>('success');
  const [confirmCalculateOpen, setConfirmCalculateOpen] = useState(false);

  useEffect(() => {
    if (!tournamentId || !roundId) return;
    
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch tournament details
        const { data: tournamentData, error: tournamentError } = await supabase
          .from('tournaments')
          .select('*')
          .eq('id', tournamentId)
          .single();
        
        if (tournamentError) throw tournamentError;
        setTournament(tournamentData);
        
        // Fetch round details
        const { data: roundData, error: roundError } = await supabase
          .from('tournament_rounds')
          .select(`
            *,
            courses:course_id (id, name)
          `)
          .eq('id', roundId)
          .single();
        
        if (roundError) throw roundError;
        setRound(roundData);
        
        // Fetch tournament players
        const { data: playersData, error: playersError } = await supabase
          .from('tournament_players')
          .select(`
            *,
            player:player_id (id, name, index)
          `)
          .eq('tournament_id', tournamentId)
          .order('player(name)');
        
        if (playersError) throw playersError;
        setTournamentPlayers(playersData || []);
        
        // Fetch tournament teams if needed
        if (ScoringTypeRequiresTeams(tournamentData.scoring_type)) {
          const { data: teamsData, error: teamsError } = await supabase
            .from('tournament_teams')
            .select('*')
            .eq('tournament_id', tournamentId)
            .order('name');
          
          if (teamsError) throw teamsError;
          setTeams(teamsData || []);
        }
        
        // Fetch course holes
        if (roundData.course_id) {
          const { data: holesData, error: holesError } = await supabase
            .from('course_holes')
            .select('*')
            .eq('course_id', roundData.course_id)
            .order('hole_number');
          
          if (holesError) throw holesError;
          setCourseHoles(holesData || []);
        }
        
        // Fetch scores
        const { data: scoresData, error: scoresError } = await supabase
          .from('tournament_scores')
          .select('*')
          .eq('tournament_id', tournamentId)
          .eq('round_id', roundId);
        
        if (scoresError) throw scoresError;
        
        // Initialize scores array with existing scores or create new score objects
        const initialScores: PlayerScore[] = [];
        
        playersData?.forEach(player => {
          const existingScore = scoresData?.find(score => score.player_id === player.player_id);
          
          initialScores.push({
            id: existingScore?.id,
            tournament_id: tournamentId,
            round_id: roundId,
            player_id: player.player_id,
            gross_score: existingScore?.gross_score || null,
            net_score: existingScore?.net_score || null,
            hole_scores: existingScore?.hole_scores || {},
            dnf: existingScore?.dnf || false
          });
        });
        
        setScores(initialScores);
      } catch (error) {
        console.error('Error fetching data:', error);
        showSnackbar('Error loading data', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [tournamentId, roundId]);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const getPlayerScore = (playerId: string) => {
    return scores.find(score => score.player_id === playerId) || null;
  };

  const updateScoreField = (playerId: string, field: string, value: any) => {
    setScores(prevScores => 
      prevScores.map(score => 
        score.player_id === playerId 
          ? { ...score, [field]: value }
          : score
      )
    );
  };

  const updateHoleScore = (playerId: string, holeNumber: number, value: number | null) => {
    setScores(prevScores => 
      prevScores.map(score => {
        if (score.player_id === playerId) {
          const updatedHoleScores = { ...score.hole_scores, [holeNumber]: value };
          
          // Calculate gross score based on hole scores
          const grossScore = Object.values(updatedHoleScores).reduce(
            (sum, holeScore) => sum + (typeof holeScore === 'number' ? holeScore : 0), 
            0
          );
          
          return { 
            ...score, 
            hole_scores: updatedHoleScores,
            gross_score: grossScore > 0 ? grossScore : null 
          };
        }
        return score;
      })
    );
  };

  const calculateNetScores = () => {
    // For each player, calculate net score based on gross score and handicap
    setScores(prevScores => 
      prevScores.map(score => {
        const player = tournamentPlayers.find(p => p.player_id === score.player_id);
        if (!player || !score.gross_score) return score;
        
        const handicap = player.handicap || 0;
        let courseHandicap = Math.round(handicap * 0.9); // Example calculation, could be more complex
        
        // Limit course handicap based on tournament rules if needed
        
        // Calculate net score
        const netScore = score.gross_score - courseHandicap;
        
        return { ...score, net_score: netScore };
      })
    );
    
    showSnackbar('Net scores calculated successfully', 'success');
  };

  const handleSaveScores = async () => {
    if (!tournamentId || !roundId) return;
    
    setSaving(true);
    try {
      // Filter out scores with no data
      const scoresToSave = scores.filter(score => 
        score.gross_score || 
        score.net_score || 
        Object.keys(score.hole_scores).length > 0 ||
        score.dnf
      );
      
      // Process each score
      for (const score of scoresToSave) {
        if (score.id) {
          // Update existing score
          const { error } = await supabase
            .from('tournament_scores')
            .update({
              gross_score: score.gross_score,
              net_score: score.net_score,
              hole_scores: score.hole_scores,
              dnf: score.dnf
            })
            .eq('id', score.id);
          
          if (error) throw error;
        } else {
          // Insert new score
          const { data, error } = await supabase
            .from('tournament_scores')
            .insert([{
              tournament_id: score.tournament_id,
              round_id: score.round_id,
              player_id: score.player_id,
              gross_score: score.gross_score,
              net_score: score.net_score,
              hole_scores: score.hole_scores,
              dnf: score.dnf
            }])
            .select();
          
          if (error) throw error;
          
          // Update score ID in state
          if (data && data.length > 0) {
            setScores(prevScores => 
              prevScores.map(s => 
                s.player_id === score.player_id
                  ? { ...s, id: data[0].id }
                  : s
              )
            );
          }
        }
      }
      
      showSnackbar('Scores saved successfully', 'success');
    } catch (error) {
      console.error('Error saving scores:', error);
      showSnackbar('Error saving scores', 'error');
    } finally {
      setSaving(false);
    }
  };

  const printScorecard = () => {
    window.print();
  };

  const showSnackbar = (message: string, severity: 'success' | 'error') => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  const closeSnackbar = () => {
    setSnackbarOpen(false);
  };

  const getTeamName = (playerId: string) => {
    const player = tournamentPlayers.find(p => p.player_id === playerId);
    if (!player || !player.team_id) return 'No Team';
    
    const team = teams.find(t => t.id === player.team_id);
    return team ? team.name : 'Unknown Team';
  };

  const getCoursePar = () => {
    if (!courseHoles.length) return 0;
    return courseHoles.reduce((sum, hole) => sum + hole.par, 0);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament || !round) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Tournament or round not found
        </Typography>
        <Button 
          component={Link} 
          to={tournamentId ? `/admin/tournaments/${tournamentId}/rounds` : '/admin/tournaments'} 
          sx={{ mt: 2 }}
        >
          Back
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <Button
            startIcon={<ArrowBackIcon />}
            component={Link}
            to={`/admin/tournaments/${tournamentId}/rounds`}
            sx={{ mr: 2 }}
          >
            Back
          </Button>
          <Typography variant="h5" component="h1">
            Score Entry: {round.name} - {tournament.name}
          </Typography>
        </Box>
        <Box>
          <Button
            variant="outlined"
            startIcon={<PrintIcon />}
            onClick={printScorecard}
            sx={{ mr: 1 }}
          >
            Print
          </Button>
          <Button
            variant="outlined"
            startIcon={<CalculateIcon />}
            onClick={() => setConfirmCalculateOpen(true)}
            sx={{ mr: 1 }}
          >
            Calculate Net
          </Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={<SaveIcon />}
            onClick={handleSaveScores}
            disabled={saving}
          >
            Save Scores
          </Button>
        </Box>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Tournament:</strong> {tournament.name}
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Round:</strong> {round.name} ({new Date(round.date).toLocaleDateString()})
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Course:</strong> {round.courses?.name || 'N/A'} 
              {courseHoles.length > 0 && ` (Par ${getCoursePar()})`}
            </Typography>
          </Grid>
        </Grid>
      </Paper>

      <Box sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="score entry tabs">
          <Tab label="Hole-by-Hole Entry" />
          <Tab label="Summary Entry" />
        </Tabs>
      </Box>

      {tabValue === 0 && (
        <Paper elevation={2} sx={{ overflowX: 'auto' }}>
          <TableContainer>
            <Table stickyHeader size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ minWidth: 200 }}>Player</TableCell>
                  {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                    <TableCell sx={{ minWidth: 150 }}>Team</TableCell>
                  )}
                  <TableCell align="center">DNF</TableCell>
                  {courseHoles.map(hole => (
                    <TableCell 
                      key={hole.hole_number} 
                      align="center"
                      sx={{ 
                        minWidth: 60,
                        borderBottom: '1px solid rgba(224, 224, 224, 1)',
                        position: 'relative',
                      }}
                    >
                      <Box>
                        <Typography variant="body2">{hole.hole_number}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Par {hole.par}
                        </Typography>
                      </Box>
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ minWidth: 80 }}>Total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tournamentPlayers.map((tournamentPlayer) => {
                  const playerScore = getPlayerScore(tournamentPlayer.player_id);
                  if (!playerScore) return null;
                  
                  return (
                    <TableRow key={tournamentPlayer.player_id} hover>
                      <TableCell>
                        {tournamentPlayer.player?.name || 'Unknown Player'}
                        {tournamentPlayer.handicap !== null && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            (HCP: {tournamentPlayer.handicap})
                          </Typography>
                        )}
                      </TableCell>
                      
                      {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                        <TableCell>{getTeamName(tournamentPlayer.player_id)}</TableCell>
                      )}
                      
                      <TableCell align="center">
                        <input
                          type="checkbox"
                          checked={playerScore.dnf}
                          onChange={(e) => updateScoreField(
                            tournamentPlayer.player_id, 
                            'dnf', 
                            e.target.checked
                          )}
                        />
                      </TableCell>
                      
                      {courseHoles.map(hole => (
                        <TableCell key={hole.hole_number} align="center">
                          <TextField
                            variant="standard"
                            type="number"
                            value={playerScore.hole_scores[hole.hole_number] || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' 
                                ? null 
                                : parseInt(e.target.value);
                              updateHoleScore(
                                tournamentPlayer.player_id, 
                                hole.hole_number, 
                                value
                              );
                            }}
                            disabled={playerScore.dnf}
                            inputProps={{ 
                              min: 1, 
                              max: 20,
                              style: { textAlign: 'center', width: '30px' } 
                            }}
                            sx={{
                              '& .MuiInput-root': {
                                '&:before, &:after': {
                                  borderBottom: 'none'
                                },
                                '&:hover:not(.Mui-disabled):before': {
                                  borderBottom: '1px solid rgba(0, 0, 0, 0.42)'
                                },
                                '&.Mui-focused:after': {
                                  borderBottom: '2px solid #1976d2'
                                }
                              }
                            }}
                          />
                        </TableCell>
                      ))}
                      
                      <TableCell align="center">
                        <strong>{playerScore.gross_score || ''}</strong>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {tabValue === 1 && (
        <Paper elevation={2} sx={{ p: 3 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                    <TableCell>Team</TableCell>
                  )}
                  <TableCell align="center">DNF</TableCell>
                  <TableCell align="center">Gross Score</TableCell>
                  <TableCell align="center">Handicap</TableCell>
                  <TableCell align="center">Net Score</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tournamentPlayers.map((tournamentPlayer) => {
                  const playerScore = getPlayerScore(tournamentPlayer.player_id);
                  if (!playerScore) return null;
                  
                  return (
                    <TableRow key={tournamentPlayer.player_id} hover>
                      <TableCell>
                        {tournamentPlayer.player?.name || 'Unknown Player'}
                      </TableCell>
                      
                      {ScoringTypeRequiresTeams(tournament.scoring_type) && (
                        <TableCell>{getTeamName(tournamentPlayer.player_id)}</TableCell>
                      )}
                      
                      <TableCell align="center">
                        <input
                          type="checkbox"
                          checked={playerScore.dnf}
                          onChange={(e) => updateScoreField(
                            tournamentPlayer.player_id, 
                            'dnf', 
                            e.target.checked
                          )}
                        />
                      </TableCell>
                      
                      <TableCell align="center">
                        <TextField
                          variant="standard"
                          type="number"
                          value={playerScore.gross_score || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' 
                              ? null 
                              : parseInt(e.target.value);
                            updateScoreField(
                              tournamentPlayer.player_id, 
                              'gross_score', 
                              value
                            );
                          }}
                          disabled={playerScore.dnf}
                          InputProps={{
                            inputProps: { min: 1, style: { textAlign: 'center' } },
                            startAdornment: <InputAdornment position="start">Score:</InputAdornment>,
                          }}
                        />
                      </TableCell>
                      
                      <TableCell align="center">
                        {tournamentPlayer.handicap !== null ? tournamentPlayer.handicap : 'N/A'}
                      </TableCell>
                      
                      <TableCell align="center">
                        <TextField
                          variant="standard"
                          type="number"
                          value={playerScore.net_score || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' 
                              ? null 
                              : parseInt(e.target.value);
                            updateScoreField(
                              tournamentPlayer.player_id, 
                              'net_score', 
                              value
                            );
                          }}
                          disabled={playerScore.dnf}
                          InputProps={{
                            inputProps: { min: 1, style: { textAlign: 'center' } },
                            startAdornment: <InputAdornment position="start">Net:</InputAdornment>,
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          
          <Box sx={{ mt: 3, textAlign: 'center' }}>
            <Alert severity="info">
              You can enter gross scores manually and use the "Calculate Net" button to automatically calculate net scores based on player handicaps.
            </Alert>
          </Box>
        </Paper>
      )}

      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={closeSnackbar}
        message={snackbarMessage}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />

      {/* Calculate Net Scores Confirmation Dialog */}
      <Dialog open={confirmCalculateOpen} onClose={() => setConfirmCalculateOpen(false)}>
        <DialogTitle>Calculate Net Scores</DialogTitle>
        <DialogContent>
          <Typography>
            This will calculate net scores for all players based on their gross scores and handicaps.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Any manually entered net scores will be overwritten.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmCalculateOpen(false)}>Cancel</Button>
          <Button 
            onClick={() => {
              calculateNetScores();
              setConfirmCalculateOpen(false);
            }}
            color="primary"
          >
            Calculate
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TournamentScores;
