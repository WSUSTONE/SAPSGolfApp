import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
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
  Print as PrintIcon,
  Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { IconButton, Tooltip } from '@mui/material';
  import { useSupabase } from '../../contexts/SupabaseContext';
import { 
  Tournament, 
  TournamentRound, 
  TournamentPlayer, 
  TournamentTeam,
  TEAM_SCORING_TYPES,
  ScoringTypeRequiresTeams,
  PlayerScore,
} from '@saps-golf/core/types';

import {
  calculateGrossScore,
  calculateTournamentNetScore,
  calculateSessionHandicaps,
  getScramblePercentages,
  PlayerIndexInput,
  CourseHole,
  TournamentRepository,
  parseDateLocal,
} from '@saps-golf/core';

const TournamentScores = () => {
  const { tournamentId, roundId } = useParams<{ tournamentId: string; roundId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [maxHandicapCap, setMaxHandicapCap] = useState<number | null>(null);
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

  const isScramble6 = tournament?.scoring_type === 'scramble_6';
  const isTeamBased = tournament ? ScoringTypeRequiresTeams(tournament.scoring_type) : false;
  const displayedHoles = useMemo(() => {
    const totalHoles = round?.num_holes ?? 18;
    if (totalHoles === 9) {
      const roundName = (round?.name || '').toLowerCase();
      const isBackNine = roundName.includes('back');
      return isBackNine ? courseHoles.slice(9, 18) : courseHoles.slice(0, 9);
    }
    return courseHoles.slice(0, totalHoles);
  }, [courseHoles, round?.num_holes, round?.name]);

  // Group players by team for scramble scoring
  const teamGroups = useMemo(() => {
    if (!isScramble6 || !teams.length || !tournamentPlayers.length) return [];
    return teams.map(team => {
      const members = tournamentPlayers.filter(p => p.team_id === team.id);
      // Sort by handicap index (low to high) for USGA scramble formula
      const sorted = [...members].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
      const representative = sorted[0]; // lowest handicap = "A" player
      // SAPS indexes are 9-hole; double to 18-hole for scramble calculation.
      const playerInputs: PlayerIndexInput[] = sorted.map(p => ({
        playerId: p.player_id,
        name: p.player?.name ?? 'Unknown',
        index: (p.index_override ?? 0) * 2,
      }));
      const handicapResult = calculateSessionHandicaps(playerInputs, {
        format: 'scramble',
        scramblePercentages: getScramblePercentages(sorted.length),
      });
      return {
        team,
        members: sorted,
        representative,
        teamHandicap: handicapResult.teamHandicap ?? 0,
        playerHandicaps: handicapResult.players,
      };
    });
  }, [isScramble6, teams, tournamentPlayers]);
  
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

        // Fetch individual config to get max handicap cap
        const { data: indCfgData } = await supabase
          .from('tournament_individual_configs' as any)
          .select('max_handicap')
          .eq('tournament_id', tournamentId)
          .maybeSingle();
        setMaxHandicapCap((indCfgData as any)?.max_handicap ?? null);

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
        let teamsData: TournamentTeam[] = [];
        if (tournamentData.scoring_type && TEAM_SCORING_TYPES.includes(tournamentData.scoring_type)) {
          teamsData = await tournamentRepo.getTournamentTeams(tournamentId);

          // Fetch which teams are assigned to this specific round
          const { data: roundTeamRows } = await supabase
            .from('tournament_round_teams' as any)
            .select('team_id')
            .eq('round_id', roundId);
          const assignedIds = (roundTeamRows ?? []).map((r: any) => r.team_id as string);
          // null = no assignment rows exist → show all teams; array = filter to assigned
          // Filter teams to only those playing this round
          const activeTeams = assignedIds.length > 0
            ? teamsData.filter((t) => assignedIds.includes(t.id))
            : teamsData;
          setTeams(activeTeams);
          teamsData = activeTeams;
        }
        
        // Fetch course holes if course_id exists
        if (roundData.course_id) {
          const holesData = await tournamentRepo.getCourseHoles(roundData.course_id);
          setCourseHoles(holesData);
        }
        
        // Fetch existing scores
        const existingScores = await tournamentRepo.getTournamentRoundScores(roundId);

        if (tournamentData.scoring_type === 'scramble_6' && teamsData.length > 0) {
          // For scramble_6: one score slot per team — merge existing scores with placeholders
          // so all teams always appear even if some haven't been scored yet
          const allTeamScores: PlayerScore[] = teamsData.map((team: TournamentTeam) => {
            const teamMembers = playersData.filter(p => p.team_id === team.id);
            const sorted = [...teamMembers].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
            const rep = sorted[0];
            if (!rep) return null;
            return (
              existingScores.find(s => s.player_id === rep.player_id) ?? {
                tournament_id: tournamentId,
                round_id: roundId,
                player_id: rep.player_id,
                team_id: team.id,
                gross_score: null,
                net_score: null,
                hole_scores: {},
                dnf: false,
              }
            );
          }).filter(Boolean) as PlayerScore[];
          setScores(allTeamScores);
        } else if (existingScores.length > 0) {
          setScores(existingScores);
        } else {
          // Create a score entry for each player
          const newScores: PlayerScore[] = playersData
            .filter(player => player.player_id)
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
    if (isScramble6) {
      // For scramble_6: team net = gross - team handicap
      setScores(prevScores =>
        prevScores.map(score => {
          if (!score.gross_score) return score;
          const group = teamGroups.find(g => g.representative?.player_id === score.player_id);
          if (!group) return score;
          const netScore = score.gross_score - group.teamHandicap;
          return { ...score, net_score: netScore };
        })
      );
    } else {
      // For each player, calculate net score based on gross score and handicap
      setScores(prevScores => 
        prevScores.map(score => {
          const player = tournamentPlayers.find(p => p.player_id === score.player_id);
          if (!player || !score.gross_score) return score;
          
          // Use shared function to calculate net score, applying tournament max handicap cap if set
          const netScore = calculateTournamentNetScore(score.gross_score, player.index_override ?? 0, 0.9, maxHandicapCap);
          
          return { ...score, net_score: netScore };
        })
      );
    }
    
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

  const getCoursePar = (): number => {
    if (!displayedHoles.length) return 0;
    return displayedHoles.reduce((sum, hole) => sum + hole.par, 0);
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
              <strong>Round:</strong> {round.name} ({parseDateLocal(round.date)?.toLocaleDateString() || 'No date'})
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="subtitle1" component="div">
              <strong>Course:</strong> {round.course?.name || 'N/A'} 
              {displayedHoles.length > 0 && ` (Par ${getCoursePar()})`}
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
                  <TableCell sx={{ minWidth: 200 }}>{isScramble6 ? 'Team' : 'Player'}</TableCell>
                  <TableCell align="center">DNF</TableCell>
                  {displayedHoles.map(hole => (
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
                {isScramble6 ? (
                  /* ── Scramble 6: one row per team ── */
                  teamGroups.map((group) => {
                    const teamScore = scores.find(s => s.player_id === group.representative?.player_id);
                    if (!teamScore) return null;
                    return (
                      <TableRow key={group.team.id} hover>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                            <Box>
                              <strong>{group.team.name}</strong>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {group.members.map(m => m.player?.name ?? '?').join(', ')}
                              </Typography>
                            </Box>
                            <Tooltip title="Open team scorecard">
                              <IconButton
                                size="small"
                                onClick={() => navigate(`/tournaments/${tournamentId}/rounds/${roundId}/team/${group.team.id}/enter`)}
                              >
                                <VisibilityIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>

                        <TableCell align="center">
                          <input
                            type="checkbox"
                            checked={teamScore.dnf}
                            onChange={(e) => updateScoreField(
                              group.representative.player_id,
                              'dnf',
                              e.target.checked
                            )}
                          />
                        </TableCell>

                        {displayedHoles.map(hole => (
                          <TableCell key={hole.hole_number} align="center">
                            <TextField
                              variant="standard"
                              type="number"
                              value={teamScore.hole_scores[hole.hole_number] || ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? null : e.target.value;
                                updateHoleScore(group.representative.player_id, hole.hole_number, value);
                              }}
                              disabled={teamScore.dnf}
                              inputProps={{
                                min: 1,
                                max: 20,
                                style: { textAlign: 'center', width: '30px' }
                              }}
                              sx={{
                                '& .MuiInput-root': {
                                  '&:before, &:after': { borderBottom: 'none' },
                                  '&:hover:not(.Mui-disabled):before': { borderBottom: '1px solid rgba(0, 0, 0, 0.42)' },
                                  '&.Mui-focused:after': { borderBottom: '2px solid #1976d2' }
                                },
                                '& input[type=number]': { MozAppearance: 'textfield' },
                                '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                  WebkitAppearance: 'none', margin: 0,
                                },
                              }}
                            />
                          </TableCell>
                        ))}

                        <TableCell align="center">
                          <strong>{teamScore.gross_score || ''}</strong>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : isTeamBased ? (
                  /* ── Team-based: group players by team ── */
                  teams.map((team) => {
                    const teamPlayers = tournamentPlayers.filter(p => p.team_id === team.id);
                    if (teamPlayers.length === 0) return null;
                    return (
                      <React.Fragment key={team.id}>
                        <TableRow sx={{ backgroundColor: 'rgba(0,0,0,0.04)' }}>
                          <TableCell colSpan={displayedHoles.length + 3} sx={{ fontWeight: 700, py: 0.75, pl: 2 }}>
                            {team.name}
                          </TableCell>
                        </TableRow>
                        {teamPlayers.map((tournamentPlayer) => {
                          const playerScore = getPlayerScore(tournamentPlayer.player_id);
                          if (!playerScore) return null;
                          return (
                            <TableRow key={tournamentPlayer.player_id} hover>
                              <TableCell sx={{ pl: 3 }}>
                                {tournamentPlayer.player?.name || 'Unknown Player'}
                                {tournamentPlayer.index_override !== null && tournamentPlayer.index_override !== undefined && (
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    (HCP: {tournamentPlayer.index_override})
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell align="center">
                                <input
                                  type="checkbox"
                                  checked={playerScore.dnf}
                                  onChange={(e) => updateScoreField(tournamentPlayer.player_id, 'dnf', e.target.checked)}
                                />
                              </TableCell>
                              {displayedHoles.map(hole => (
                                <TableCell key={hole.hole_number} align="center">
                                  <TextField
                                    variant="standard"
                                    type="number"
                                    value={playerScore.hole_scores[hole.hole_number] || ''}
                                    onChange={(e) => {
                                      const value = e.target.value === '' ? null : e.target.value;
                                      updateHoleScore(tournamentPlayer.player_id, hole.hole_number, value);
                                    }}
                                    disabled={playerScore.dnf}
                                    inputProps={{ min: 1, max: 20, style: { textAlign: 'center', width: '30px' } }}
                                    sx={{
                                      '& .MuiInput-root': {
                                        '&:before, &:after': { borderBottom: 'none' },
                                        '&:hover:not(.Mui-disabled):before': { borderBottom: '1px solid rgba(0, 0, 0, 0.42)' },
                                        '&.Mui-focused:after': { borderBottom: '2px solid #1976d2' }
                                      },
                                      '& input[type=number]': { MozAppearance: 'textfield' },
                                      '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                        WebkitAppearance: 'none', margin: 0,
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
                      </React.Fragment>
                    );
                  })
                ) : (
                  /* ── Standard: one row per player ── */
                  tournamentPlayers.map((tournamentPlayer) => {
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
                        <TableCell align="center">
                          <input
                            type="checkbox"
                            checked={playerScore.dnf}
                            onChange={(e) => updateScoreField(tournamentPlayer.player_id, 'dnf', e.target.checked)}
                          />
                        </TableCell>
                        {displayedHoles.map(hole => (
                          <TableCell key={hole.hole_number} align="center">
                            <TextField
                              variant="standard"
                              type="number"
                              value={playerScore.hole_scores[hole.hole_number] || ''}
                              onChange={(e) => {
                                const value = e.target.value === '' ? null : e.target.value;
                                updateHoleScore(tournamentPlayer.player_id, hole.hole_number, value);
                              }}
                              disabled={playerScore.dnf}
                              inputProps={{ min: 1, max: 20, style: { textAlign: 'center', width: '30px' } }}
                              sx={{
                                '& .MuiInput-root': {
                                  '&:before, &:after': { borderBottom: 'none' },
                                  '&:hover:not(.Mui-disabled):before': { borderBottom: '1px solid rgba(0, 0, 0, 0.42)' },
                                  '&.Mui-focused:after': { borderBottom: '2px solid #1976d2' }
                                },
                                '& input[type=number]': { MozAppearance: 'textfield' },
                                '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                  WebkitAppearance: 'none', margin: 0,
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
                  })
                )}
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
                  <TableCell>{isScramble6 ? 'Team' : 'Player'}</TableCell>
                  <TableCell align="center">DNF</TableCell>
                  <TableCell align="center">Gross Score</TableCell>
                  {!isScramble6 && (
                    <>
                      <TableCell align="center">Handicap</TableCell>
                      <TableCell align="center">Net Score</TableCell>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {isScramble6 ? (
                  /* ── Scramble 6 summary: one row per team ── */
                  teamGroups.map((group) => {
                    const teamScore = scores.find(s => s.player_id === group.representative?.player_id);
                    if (!teamScore) return null;
                    return (
                      <TableRow key={group.team.id} hover>
                        <TableCell>
                          <strong>{group.team.name}</strong>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {group.members.map(m => m.player?.name ?? '?').join(', ')}
                          </Typography>
                        </TableCell>

                        <TableCell align="center">
                          <input
                            type="checkbox"
                            checked={teamScore.dnf}
                            onChange={(e) => updateScoreField(group.representative.player_id, 'dnf', e.target.checked)}
                          />
                        </TableCell>

                        <TableCell align="center">
                          <TextField
                            variant="standard"
                            type="number"
                            value={teamScore.gross_score || ''}
                            onChange={(e) => {
                              const value = e.target.value === '' ? null : parseInt(e.target.value);
                              updateScoreField(group.representative.player_id, 'gross_score', value);
                            }}
                            disabled={teamScore.dnf}
                            InputProps={{
                              inputProps: { min: 1, style: { textAlign: 'center' } },
                              startAdornment: <InputAdornment position="start">Score:</InputAdornment>,
                            }}
                            sx={{
                              '& input[type=number]': { MozAppearance: 'textfield' },
                              '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                WebkitAppearance: 'none', margin: 0,
                              },
                            }}
                          />
                        </TableCell>

                        {!isScramble6 && (
                          <>
                            <TableCell align="center">{group.teamHandicap}</TableCell>

                            <TableCell align="center">
                              <TextField
                                variant="standard"
                                type="number"
                                value={teamScore.net_score || ''}
                                onChange={(e) => {
                                  const value = e.target.value === '' ? null : parseInt(e.target.value);
                                  updateScoreField(group.representative.player_id, 'net_score', value);
                                }}
                                disabled={teamScore.dnf}
                                InputProps={{
                                  inputProps: { min: 1, style: { textAlign: 'center' } },
                                  startAdornment: <InputAdornment position="start">Net:</InputAdornment>,
                                }}
                                sx={{
                                  '& input[type=number]': { MozAppearance: 'textfield' },
                                  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none', margin: 0,
                                  },
                                }}
                              />
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })
                ) : isTeamBased ? (
                  /* ── Team-based summary: group players by team ── */
                  teams.map((team) => {
                    const teamPlayers = tournamentPlayers.filter(p => p.team_id === team.id);
                    if (teamPlayers.length === 0) return null;
                    return (
                      <React.Fragment key={team.id}>
                        <TableRow sx={{ backgroundColor: 'rgba(0,0,0,0.04)' }}>
                          <TableCell colSpan={5} sx={{ fontWeight: 700, py: 0.75, pl: 2 }}>
                            {team.name}
                          </TableCell>
                        </TableRow>
                        {teamPlayers.map((tournamentPlayer) => {
                          const playerScore = getPlayerScore(tournamentPlayer.player_id);
                          if (!playerScore) return null;
                          return (
                            <TableRow key={tournamentPlayer.player_id} hover>
                              <TableCell sx={{ pl: 3 }}>
                                {tournamentPlayer.player?.name || 'Unknown Player'}
                              </TableCell>
                              <TableCell align="center">
                                <input
                                  type="checkbox"
                                  checked={playerScore.dnf}
                                  onChange={(e) => updateScoreField(tournamentPlayer.player_id, 'dnf', e.target.checked)}
                                />
                              </TableCell>
                              <TableCell align="center">
                                <TextField
                                  variant="standard"
                                  type="number"
                                  value={playerScore.gross_score || ''}
                                  onChange={(e) => {
                                    const value = e.target.value === '' ? null : parseInt(e.target.value);
                                    updateScoreField(tournamentPlayer.player_id, 'gross_score', value);
                                  }}
                                  disabled={playerScore.dnf}
                                  InputProps={{ inputProps: { min: 1, style: { textAlign: 'center' } }, startAdornment: <InputAdornment position="start">Score:</InputAdornment> }}
                                  sx={{ '& input[type=number]': { MozAppearance: 'textfield' }, '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 } }}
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
                                    const value = e.target.value === '' ? null : parseInt(e.target.value);
                                    updateScoreField(tournamentPlayer.player_id, 'net_score', value);
                                  }}
                                  disabled={playerScore.dnf}
                                  InputProps={{ inputProps: { min: 1, style: { textAlign: 'center' } }, startAdornment: <InputAdornment position="start">Net:</InputAdornment> }}
                                  sx={{ '& input[type=number]': { MozAppearance: 'textfield' }, '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 } }}
                                />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                ) : (
                  /* ── Standard summary: one row per player ── */
                  tournamentPlayers.map((tournamentPlayer) => {
                    const playerScore = getPlayerScore(tournamentPlayer.player_id);
                    if (!playerScore) return null;

                    return (
                      <TableRow key={tournamentPlayer.player_id} hover>
                        <TableCell>
                          {tournamentPlayer.player?.name || 'Unknown Player'}
                        </TableCell>
                        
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
                  })
                )}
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
