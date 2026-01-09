import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Grid,
  Button,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Snackbar,
  Alert,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  CircularProgress,
  InputAdornment
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Calculate as CalculateIcon,
  Print as PrintIcon
  } from '@mui/icons-material';
  import { useSupabase } from '../../contexts/SupabaseContext';
import { 
  Tournament, 
  TournamentRound, 
  TournamentPlayer, 
  TournamentTeam,
  TEAM_SCORING_TYPES,
  ScoringTypeRequiresTeams,
  PlayerScore,
} from '@saps-golf/shared/types';

import {
  calculateGrossScore,
  calculateTournamentNetScore,
  CourseHole,
  TournamentRepository
} from '@saps-golf/shared';

const TournamentScores = () => {
  const { tournamentId, roundId } = useParams<{ tournamentId: string; roundId: string }>();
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
  const [confirmCalculateOpen, setConfirmCalculateOpen] = useState(false);

  const supabase = useSupabase();

  // Initialize the tournament repository
  const tournamentRepo = useMemo(() => {
    return new TournamentRepository(supabase);
  }, [supabase]);
  
  useEffect(() => {
    const fetchTournamentData = async () => {
      if (!tournamentId || !roundId) return;
      
      setLoading(true);
      try {
        // Use the repository to fetch tournament data
        const tournamentData = await tournamentRepo.getTournamentById(tournamentId);
        if (!tournamentData) {
          throw new Error('Tournament not found');
        }
        setTournament(tournamentData);
        
        // Fetch round with course
        const roundData = await tournamentRepo.getTournamentRoundById(roundId);
        if (!roundData) {
          throw new Error('Tournament round not found');
        }
        setRound(roundData);
        
        // Fetch tournament players
        const playersData = await tournamentRepo.getTournamentPlayers(tournamentId);
        setTournamentPlayers(playersData);
        
        // Fetch teams if needed for team-based scoring types
        if (tournamentData.scoring_type && TEAM_SCORING_TYPES.includes(tournamentData.scoring_type)) {
          const teamsData = await tournamentRepo.getTournamentTeams(tournamentId);
          setTeams(teamsData);
        }
        
        // Fetch course holes if course_id exists
        if (roundData.course_id) {
          const holesData = await tournamentRepo.getCourseHoles(roundData.course_id);
          setCourseHoles(holesData);
        }
        
        // Fetch existing scores
        const existingScores = await tournamentRepo.getTournamentRoundScores(roundId);
        
        if (existingScores.length > 0) {
          setScores(existingScores);
        } else {
          // Create a score entry for each player
          const newScores: PlayerScore[] = playersData
            .filter(player => player.player_id) // Ensure player_id exists
            .map(player => ({
              tournament_id: tournamentId,
              round_id: roundId,
              player_id: player.player_id,
              gross_score: null,
              net_score: null,
              hole_scores: {},
              dnf: false
            }));
          
          setScores(newScores);
        }
        
      } catch (error) {
        console.error('Error fetching tournament data:', error);
        showSnackbar('Error loading tournament data', 'error');
      } finally {
        setLoading(false);
      }
    };
    
    fetchTournamentData();
  }, [tournamentId, roundId, tournamentRepo]);

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handlePrintScorecard = () => {
    window.print();
  };

  const getPlayerScore = (playerId: string) => {
    return scores.find(score => score.player_id === playerId) || null;
  };

  const updateScoreField = (playerId: string, field: keyof PlayerScore, value: string | number | boolean | null) => {
    setScores(prevScores => 
      prevScores.map(score => 
        score.player_id === playerId 
          ? { ...score, [field]: value }
          : score
      )
    );
  };

  const updateHoleScore = (playerId: string, holeNumber: number, value: string | null) => {
    setScores(prevScores => 
      prevScores.map(score => {
        if (score.player_id === playerId) {
          // Convert empty string to null, otherwise parse as integer
          const scoreValue = value === null || value === '' ? null : parseInt(value, 10);
          const updatedHoleScores = { 
            ...score.hole_scores, 
            [holeNumber]: isNaN(scoreValue as number) ? null : scoreValue 
          };
          
          // Calculate gross score based on hole scores using shared function
          const grossScore = calculateGrossScore(updatedHoleScores);
          
          return { 
            ...score, 
            hole_scores: updatedHoleScores,
            gross_score: grossScore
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
        
        // Use shared function to calculate net score
        const netScore = calculateTournamentNetScore(score.gross_score, player.index_override ?? 0);
        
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
      
      // Use repository to save all scores at once
      const result = await tournamentRepo.savePlayerScores(scoresToSave);
      
      if (result.success) {
        showSnackbar('Scores saved successfully', 'success');
      } else {
        throw result.error;
      }
    } catch (error) {
      console.error('Error saving scores:', error);
      showSnackbar('Error saving scores', 'error');
    } finally {
      setSaving(false);
    }
  };

  const showSnackbar = (message: string, _severity: 'success' | 'error') => {
    setSnackbarMessage(message);
    setSnackbarOpen(true);
  };

  const closeSnackbar = () => {
    setSnackbarOpen(false);
  };

  const getTeamName = (playerId: string) => {
    const player = tournamentPlayers.find(p => p.player_id === playerId);
    if (!player || !('team_id' in player) || !player.team_id) return 'No Team';
    
    const team = teams.find(t => t.id === player.team_id);
    return team ? team.name : 'Unknown Team';
  };

  const getCoursePar = (): number => {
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
        </Box>
        <Box>
          {tabValue === 0 && (
            <>
              <Button
                variant="contained"
                color="primary"
                startIcon={<CalculateIcon />}
                onClick={calculateNetScores}
                sx={{ mr: 1 }}
                disabled={saving}
              >
                Calculate Net Scores
              </Button>
              <Button 
                variant="contained" 
                color="primary" 
                startIcon={<PrintIcon />}
                onClick={handlePrintScorecard}
                sx={{ ml: 1 }}
              >
                Print Scores
              </Button>
            </>
          )}
          <Button
            variant="contained"
            color="primary"
            startIcon={<SaveIcon />}
            onClick={handleSaveScores}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Scores'}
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
              <strong>Round:</strong> {round.name} ({round.date ? new Date(round.date).toLocaleDateString() : 'No date'})
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Course:</strong> {round.course?.name || 'N/A'} 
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
                        {tournamentPlayer.index_override !== null && tournamentPlayer.index_override !== undefined && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            (HCP: {tournamentPlayer.index_override})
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
                                : e.target.value; // Keep as string to match expected type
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
                              },
                              '& input[type=number]': {
                                MozAppearance: 'textfield',
                              },
                              '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                WebkitAppearance: 'none',
                                margin: 0,
                              },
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
                          sx={{
                            '& input[type=number]': { MozAppearance: 'textfield' },
                            '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                              WebkitAppearance: 'none',
                              margin: 0,
                            },
                          }}
                        />
                      </TableCell>
                      
                      <TableCell align="center">
                        {tournamentPlayer.index_override !== null && tournamentPlayer.index_override !== undefined
                          ? tournamentPlayer.index_override
                          : 'N/A'}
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
                          sx={{
                            '& input[type=number]': { MozAppearance: 'textfield' },
                            '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                              WebkitAppearance: 'none',
                              margin: 0,
                            },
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
