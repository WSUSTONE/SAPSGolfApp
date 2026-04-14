import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  Alert,
  CircularProgress,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Switch,
  FormControlLabel,
  Tooltip,
} from '@mui/material';
import { Theme } from '@mui/material/styles';
import {
  Save as SaveIcon,
  Cancel as CancelIcon,
  Edit as EditIcon,
  ScoreboardOutlined as ScoreIcon,
  PersonOff as PersonOffIcon,
} from '@mui/icons-material';
import {
  adminPageShellSx,
  adminPanelPaperSx,
  adminTableSurfaceSx,
  adminLoadingPaperSx,
  adminSelectSx,
  adminScorecardSurfaceSx,
  adminInnerTableSx,
  adminInnerTableHeadSx,
} from '../../common/adminModernStyles';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';

interface HoleData {
  hole_number: number;
  par: number;
  yardage: number;
  stroke_index: number;
  player_gets_stroke: boolean;
  opponent_gets_stroke: boolean;
}

interface ScorecardData {
  player_match_id: string;
  match_id: string;
  player_id: string;
  player_name: string;
  player_handicap: number;
  opponent_id: string;
  opponent_name: string;
  opponent_handicap: number;
  nine_played: string;
  course_name: string;
  match_date: string;
  week_number: number;
  status: string;
  holes: HoleData[];
  existing_scores: Record<string, { player_gross: number; opponent_gross: number }>;
}

interface PlayerMatch {
  id: string;
  player_name: string;
  opponent_name: string;
  status: string;
  match_date: string;
  course_name: string;
  week_number: number;
  nine_played: string;
}

const AdminScoreEntry: React.FC = () => {
  const { seasons, showNotification } = useAdmin();
  const serviceFactory = useServiceFactory();
  
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [playerMatches, setPlayerMatches] = useState<PlayerMatch[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [scores, setScores] = useState<Record<number, { player: string; opponent: string }>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(false);
  const [playerAbsent, setPlayerAbsent] = useState(false);
  const [opponentAbsent, setOpponentAbsent] = useState(false);

  const ABSENT_WINNER_POINTS = 8;

  useEffect(() => {
    if (seasons.length > 0 && !selectedSeason) {
      const activeSeason = seasons.find(s => s.is_active) || seasons[0];
      setSelectedSeason(activeSeason.id);
    }
  }, [seasons, selectedSeason]);

  useEffect(() => {
    if (selectedSeason) {
      loadPlayerMatches();
    }
  }, [selectedSeason, selectedWeek]);

  const loadPlayerMatches = async () => {
    if (!selectedSeason) return;
    
    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchesByWeek(selectedSeason, selectedWeek);
      
      if (result.success && result.data) {
        setPlayerMatches(result.data);
      } else {
        showNotification(result.error || 'Failed to load player matches', 'error');
      }
    } catch (error) {
      console.error('Error loading player matches:', error);
      showNotification('Error loading player matches', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadScorecard = async (playerMatchId: string) => {
    setLoading(true);
    setPlayerAbsent(false);
    setOpponentAbsent(false);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchScorecard(playerMatchId);
      
      if (result.success && result.data) {
        const holes: HoleData[] = result.data.holes ?? [];
        if (holes.length === 0) {
          showNotification('No hole data found for this match. The tee configuration may need updating via Admin → Handicaps → Repopulate Tees.', 'error');
          setLoading(false);
          return;
        }
        setScorecard({ ...result.data, holes });
        setSelectedMatch(playerMatchId);

        // Initialize scores from existing data
        const initialScores: Record<number, { player: string; opponent: string }> = {};
        holes.forEach((hole: HoleData) => {
          const existing = result.data.existing_scores?.[hole.hole_number.toString()];
          initialScores[hole.hole_number] = {
            player: existing?.player_gross?.toString() || '',
            opponent: existing?.opponent_gross?.toString() || '',
          };
        });
        setScores(initialScores);
      } else {
        showNotification(result.error || 'Failed to load scorecard', 'error');
      }
    } catch (error) {
      console.error('Error loading scorecard:', error);
      showNotification('Error loading scorecard', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleScoreChange = (holeNumber: number, player: 'player' | 'opponent', value: string) => {
    setScores(prev => ({
      ...prev,
      [holeNumber]: {
        ...prev[holeNumber],
        [player]: value,
      },
    }));
  };

  const getScoreColor = (score: number, par: number, maxScore: number): string => {
    if (score === 0) return 'inherit';
    if (score > maxScore) return 'orange'; // Will be adjusted
    if (score < par) return 'red'; // Under par
    if (score === par) return 'blue'; // Par
    return 'black'; // Over par
  };

  const calculateTotals = () => {
    const empty = { playerGross: 0, opponentGross: 0, playerNet: 0, opponentNet: 0, playerAdjGross: 0, opponentAdjGross: 0, playerPoints: 0, opponentPoints: 0 };
    if (!scorecard) return empty;
    const holes: HoleData[] = scorecard.holes ?? [];
    if (holes.length === 0) return empty;

    // Absent override: present player wins 8 pts, absent player gets 0
    if (opponentAbsent) {
      let playerGross = 0, playerNet = 0, playerAdjGross = 0;
      holes.forEach(hole => {
        const s = parseInt(scores[hole.hole_number]?.player || '0');
        if (s > 0) {
          playerGross += s;
          playerAdjGross += Math.min(s, hole.par + 2 + (hole.player_gets_stroke ? 1 : 0));
          playerNet += s - (hole.player_gets_stroke ? 1 : 0);
        }
      });
      return { playerGross, opponentGross: 0, playerNet, opponentNet: 0, playerAdjGross, opponentAdjGross: 0, playerPoints: ABSENT_WINNER_POINTS, opponentPoints: 0 };
    }
    if (playerAbsent) {
      let opponentGross = 0, opponentNet = 0, opponentAdjGross = 0;
      holes.forEach(hole => {
        const s = parseInt(scores[hole.hole_number]?.opponent || '0');
        if (s > 0) {
          opponentGross += s;
          opponentAdjGross += Math.min(s, hole.par + 2 + (hole.opponent_gets_stroke ? 1 : 0));
          opponentNet += s - (hole.opponent_gets_stroke ? 1 : 0);
        }
      });
      return { playerGross: 0, opponentGross, playerNet: 0, opponentNet, playerAdjGross: 0, opponentAdjGross, playerPoints: 0, opponentPoints: ABSENT_WINNER_POINTS };
    }
    
    let playerGross = 0;
    let opponentGross = 0;
    let playerNet = 0;
    let opponentNet = 0;
    let playerAdjGross = 0;
    let opponentAdjGross = 0;
    let playerPoints = 0;
    let opponentPoints = 0;
    
    holes.forEach(hole => {
      const playerScore = parseInt(scores[hole.hole_number]?.player || '0');
      const opponentScore = parseInt(scores[hole.hole_number]?.opponent || '0');
      
      if (playerScore > 0 && opponentScore > 0) {
        playerGross += playerScore;
        opponentGross += opponentScore;
        
        // Calculate max score (net double bogey = par + 2 + handicap strokes)
        const playerMaxScore = hole.par + 2 + (hole.player_gets_stroke ? 1 : 0);
        const opponentMaxScore = hole.par + 2 + (hole.opponent_gets_stroke ? 1 : 0);
        
        // Apply max score cap for adjusted gross
        playerAdjGross += Math.min(playerScore, playerMaxScore);
        opponentAdjGross += Math.min(opponentScore, opponentMaxScore);
        
        const playerNetScore = playerScore - (hole.player_gets_stroke ? 1 : 0);
        const opponentNetScore = opponentScore - (hole.opponent_gets_stroke ? 1 : 0);
        
        playerNet += playerNetScore;
        opponentNet += opponentNetScore;
        
        if (playerNetScore < opponentNetScore) {
          playerPoints += 1;
        } else if (playerNetScore === opponentNetScore) {
          playerPoints += 0.5;
          opponentPoints += 0.5;
        } else {
          opponentPoints += 1;
        }
      }
    });
    
    // Add 3 bonus points for lowest net total
    if (playerNet < opponentNet) {
      playerPoints += 3;
    } else if (opponentNet < playerNet) {
      opponentPoints += 3;
    } else if (playerNet > 0 && opponentNet > 0) {
      playerPoints += 1.5;
      opponentPoints += 1.5;
    }
    
    return { playerGross, opponentGross, playerNet, opponentNet, playerAdjGross, opponentAdjGross, playerPoints, opponentPoints };
  };

  const handleSave = async () => {
    if (!scorecard || !selectedMatch) return;
    
    // Validate: only the present player needs scores when someone is absent
    const missingScores = (scorecard.holes ?? []).some(hole => {
      const playerScore = parseInt(scores[hole.hole_number]?.player || '0');
      const opponentScore = parseInt(scores[hole.hole_number]?.opponent || '0');
      if (opponentAbsent) return playerScore === 0;   // only need player scores
      if (playerAbsent) return opponentScore === 0;   // only need opponent scores
      return playerScore === 0 || opponentScore === 0;
    });
    
    if (missingScores) {
      showNotification('Please enter scores for the present player', 'warning');
      return;
    }
    
    setConfirmDialog(true);
  };

  const confirmSave = async () => {
    if (!scorecard || !selectedMatch) return;
    
    setSaving(true);
    setConfirmDialog(false);
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      
      // Format scores for RPC.
      // When a player is absent their scores are zeroed out so they don't
      // get written to the `scores` table for handicap purposes.
      const formattedScores = (scorecard.holes ?? []).map(hole => ({
        hole_number: hole.hole_number,
        player_gross: playerAbsent ? 0 : parseInt(scores[hole.hole_number]?.player || '0'),
        opponent_gross: opponentAbsent ? 0 : parseInt(scores[hole.hole_number]?.opponent || '0'),
      }));
      
      const result = await matchesService.savePlayerMatchScores(selectedMatch, formattedScores);
      
      if (result.success) {
        const totals = calculateTotals();

        // Update the single player_matches row with all totals, points, and absent flags.
        // Net = gross - full 9-hole match handicap (same formula shown in the scorecard).
        const playerNet = totals.playerGross > 0 ? totals.playerGross - Number(scorecard!.player_handicap ?? 0) : 0;
        const opponentNet = totals.opponentGross > 0 ? totals.opponentGross - Number(scorecard!.opponent_handicap ?? 0) : 0;
        const updateResult = await matchesService.updatePlayerMatchTotals(selectedMatch, {
          playerGross: totals.playerGross,
          playerNet,
          opponentGross: totals.opponentGross,
          opponentNet,
          playerPoints: totals.playerPoints,
          opponentPoints: totals.opponentPoints,
          playerAbsent,
          opponentAbsent,
        });
        if (!updateResult.success) {
          showNotification(`Warning: scores saved but totals update failed: ${updateResult.error}`, 'warning');
        }

        showNotification(
          `Scores saved! ${scorecard.player_name}: ${totals.playerPoints} pts, ${scorecard.opponent_name}: ${totals.opponentPoints} pts`,
          'success'
        );
        setSelectedMatch(null);
        setScorecard(null);
        setScores({});
        setPlayerAbsent(false);
        setOpponentAbsent(false);
        await loadPlayerMatches();
      } else {
        showNotification(result.error || 'Failed to save scores', 'error');
      }
    } catch (error) {
      console.error('Error saving scores:', error);
      showNotification('Error saving scores', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setSelectedMatch(null);
    setScorecard(null);
    setScores({});
    setPlayerAbsent(false);
    setOpponentAbsent(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'info';
      case 'upcoming': return 'warning';
      case 'scheduled': return 'default';
      default: return 'default';
    }
  };

  const totals = calculateTotals();

  return (
    <Box sx={(theme) => adminPageShellSx(theme)}>
      <AdminHero
        title="Score Entry"
        subtitle="Enter and review head-to-head scores with net, adjusted gross, and points totals"
        theme="green"
      />

      {!selectedMatch ? (
        <>
          <Paper
            elevation={0}
            sx={(theme) => adminPanelPaperSx(theme)}
          >
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Season</InputLabel>
                  <Select
                    value={selectedSeason}
                    onChange={(e) => setSelectedSeason(e.target.value)}
                    label="Season"
                    sx={(theme) => adminSelectSx(theme)}
                  >
                    {seasons.map((season) => (
                      <MenuItem key={season.id} value={season.id}>
                        {season.name} {season.is_active && '(Active)'}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Week</InputLabel>
                  <Select
                    value={selectedWeek}
                    onChange={(e) => setSelectedWeek(Number(e.target.value))}
                    label="Week"
                    sx={(theme) => adminSelectSx(theme)}
                  >
                    {Array.from({ length: 18 }, (_, i) => i + 1).map((week) => (
                      <MenuItem key={week} value={week}>
                        Week {week}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </Paper>

          {loading ? (
            <Paper elevation={0} sx={(theme) => adminLoadingPaperSx(theme)}>
              <CircularProgress />
            </Paper>
          ) : playerMatches.length === 0 ? (
            <Alert severity="info" sx={{ borderRadius: 2 }}>
              No player matches found for this week.
            </Alert>
          ) : (
            <SearchableTable
              data={playerMatches}
              keyField="id"
              searchFields={['player_name', 'opponent_name', 'course_name']}
              searchPlaceholder="Search by player, opponent, or course..."
              columns={[
                {
                  id: 'player_name',
                  label: 'Player',
                  minWidth: 150,
                },
                {
                  id: 'opponent_name',
                  label: 'Opponent',
                  minWidth: 150,
                  format: (value: any) => value || 'TBD',
                },
                {
                  id: 'course_name',
                  label: 'Course',
                  minWidth: 120,
                },
                {
                  id: 'nine_played',
                  label: 'Nine',
                  minWidth: 80,
                  format: (value: any) => (
                    <Chip
                      label={value === 'front' ? 'Front 9' : 'Back 9'}
                      size="small"
                      color={value === 'front' ? 'primary' : 'secondary'}
                    />
                  ),
                },
                {
                  id: 'status',
                  label: 'Status',
                  minWidth: 100,
                  format: (value: any) => (
                    <Chip
                      label={value}
                      size="small"
                      color={getStatusColor(value)}
                    />
                  ),
                },
                {
                  id: 'actions',
                  label: 'Actions',
                  minWidth: 120,
                  align: 'right',
                  format: (_value: any, row: any) => (
                    <Button
                      size="small"
                      variant={row.status === 'completed' ? 'outlined' : 'contained'}
                      startIcon={row.status === 'completed' ? <EditIcon /> : <ScoreIcon />}
                      onClick={() => loadScorecard(row.id)}
                    >
                      {row.status === 'completed' ? 'Edit Scores' : 'Enter Scores'}
                    </Button>
                  ),
                },
              ]}
              maxHeight={560}
              sx={(theme: Theme) => adminTableSurfaceSx(theme)}
            />
          )}
        </>
      ) : (
        <>
          {loading ? (
            <Paper elevation={0} sx={(theme) => adminLoadingPaperSx(theme)}>
              <CircularProgress />
            </Paper>
          ) : scorecard && (
            <Paper
              elevation={0}
              sx={(theme) => adminScorecardSurfaceSx(theme)}
            >
              <Box mb={2} display="flex" justifyContent="space-between" alignItems={{ xs: 'flex-start', md: 'center' }} gap={1.5} flexWrap="wrap">
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {scorecard.player_name} vs {scorecard.opponent_name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Week {scorecard.week_number} • {scorecard.course_name} • {scorecard.nine_played === 'front' ? 'Front 9' : 'Back 9'}
                  </Typography>
                </Box>
              </Box>

              {/* Absent toggles */}
              <Box display="flex" gap={3} mb={2} flexWrap="wrap">
                <Tooltip title="Mark as absent – opponent is awarded 8 points and this player's scores won't count toward handicap">
                  <FormControlLabel
                    control={
                      <Switch
                        checked={playerAbsent}
                        onChange={e => { setPlayerAbsent(e.target.checked); if (e.target.checked) setOpponentAbsent(false); }}
                        color="warning"
                      />
                    }
                    label={
                      <Box display="flex" alignItems="center" gap={0.5}>
                        <PersonOffIcon fontSize="small" color={playerAbsent ? 'warning' : 'disabled'} />
                        <Typography variant="body2">{scorecard.player_name} absent</Typography>
                      </Box>
                    }
                  />
                </Tooltip>
                <Tooltip title="Mark as absent – player is awarded 8 points and opponent's scores won't count toward handicap">
                  <FormControlLabel
                    control={
                      <Switch
                        checked={opponentAbsent}
                        onChange={e => { setOpponentAbsent(e.target.checked); if (e.target.checked) setPlayerAbsent(false); }}
                        color="warning"
                      />
                    }
                    label={
                      <Box display="flex" alignItems="center" gap={0.5}>
                        <PersonOffIcon fontSize="small" color={opponentAbsent ? 'warning' : 'disabled'} />
                        <Typography variant="body2">{scorecard.opponent_name} absent</Typography>
                      </Box>
                    }
                  />
                </Tooltip>
              </Box>
              {(playerAbsent || opponentAbsent) && (
                <Alert severity="warning" icon={<PersonOffIcon />} sx={{ mb: 2 }}>
                  <strong>{playerAbsent ? scorecard.player_name : scorecard.opponent_name}</strong> is marked absent.
                  {' '}<strong>{playerAbsent ? scorecard.opponent_name : scorecard.player_name}</strong> is awarded <strong>8 points</strong>.
                  Only the present player's scores count toward handicap.
                </Alert>
              )}

              <TableContainer sx={(theme) => adminInnerTableSx(theme)}>
                <Table size="small" sx={{ '& .MuiTableCell-root': { py: 0.5, px: 1 } }}>
                  <TableHead sx={(theme) => adminInnerTableHeadSx(theme)}>
                    <TableRow>
                      <TableCell>Hole</TableCell>
                      {scorecard.holes.map((hole) => (
                        <TableCell key={hole.hole_number} align="center">
                          {hole.hole_number}
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        <strong>Total</strong>
                        <Typography variant="caption" display="block" color="text.secondary">
                          Gross / Net
                        </Typography>
                        <Typography variant="caption" display="block" color="text.secondary">
                          Adj
                        </Typography>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Par</TableCell>
                      {scorecard.holes.map((hole) => (
                        <TableCell key={hole.hole_number} align="center">
                          {hole.par}
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        {scorecard.holes.reduce((sum, hole) => sum + hole.par, 0)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Yds</TableCell>
                      {scorecard.holes.map((hole) => (
                        <TableCell key={hole.hole_number} align="center">
                          {hole.yardage}
                        </TableCell>
                      ))}
                      <TableCell align="center">-</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>SI</TableCell>
                      {scorecard.holes.map((hole) => (
                        <TableCell key={hole.hole_number} align="center">
                          {hole.stroke_index}
                        </TableCell>
                      ))}
                      <TableCell align="center">-</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    <TableRow sx={{ opacity: playerAbsent ? 0.45 : 1 }}>
                      <TableCell sx={{ minWidth: 110 }}>
                        <Box display="flex" alignItems="center" gap={0.5}>
                          {playerAbsent && <PersonOffIcon fontSize="small" color="warning" />}
                          <Box>
                            <Typography variant="body2" fontWeight="bold">{scorecard.player_name}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              HCP {scorecard.player_handicap}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      {scorecard.holes.map((hole) => {
                        const playerScore = parseInt(scores[hole.hole_number]?.player || '0');
                        const playerMaxScore = hole.par + 2 + (hole.player_gets_stroke ? 1 : 0);
                        const playerColor = getScoreColor(playerScore, hole.par, playerMaxScore);

                        return (
                          <TableCell key={hole.hole_number} align="center">
                            <Box display="flex" flexDirection="column" alignItems="center">
                              <Typography variant="caption" color="primary" sx={{ height: '14px', mb: 0.25, fontSize: '0.7rem' }}>
                                {hole.player_gets_stroke ? '*' : '\u00A0'}
                              </Typography>
                              <TextField
                                type="number"
                                disabled={playerAbsent}
                                value={scores[hole.hole_number]?.player || ''}
                                onChange={(e) => handleScoreChange(hole.hole_number, 'player', e.target.value)}
                                inputProps={{ min: 1, max: 15, style: { textAlign: 'center', width: '100%' } }}
                                size="small"
                                sx={{
                                  width: 60,
                                  '& input[type=number]': {
                                    MozAppearance: 'textfield',
                                    color: playerColor,
                                    fontWeight: playerScore > 0 ? 'bold' : 'normal',
                                  },
                                  '& input[type=number]::-webkit-outer-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                  '& input[type=number]::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                }}
                              />
                            </Box>
                          </TableCell>
                        );
                      })}
                      <TableCell align="center">
                        <Typography variant="body2">
                          <strong>{totals.playerGross > 0 ? totals.playerGross : '-'}</strong>
                          {' / '}
                          <strong>{totals.playerGross > 0 ? totals.playerGross - Number(scorecard.player_handicap ?? 0) : '-'}</strong>
                        </Typography>
                        <Typography
                          variant="caption"
                          display="block"
                          sx={{
                            color: totals.playerAdjGross !== totals.playerGross && totals.playerAdjGross > 0 ? 'orange' : 'text.secondary',
                            fontWeight: totals.playerAdjGross !== totals.playerGross && totals.playerAdjGross > 0 ? 'bold' : 'normal',
                          }}
                        >
                          {totals.playerAdjGross > 0 ? totals.playerAdjGross : '-'}
                        </Typography>
                      </TableCell>
                    </TableRow>

                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      <TableCell><strong>Points</strong></TableCell>
                      {scorecard.holes.map((hole) => {
                        const playerScore = parseInt(scores[hole.hole_number]?.player || '0');
                        const opponentScore = parseInt(scores[hole.hole_number]?.opponent || '0');
                        const playerNet = playerScore > 0 ? playerScore - (hole.player_gets_stroke ? 1 : 0) : 0;
                        const opponentNet = opponentScore > 0 ? opponentScore - (hole.opponent_gets_stroke ? 1 : 0) : 0;

                        let points = '';
                        if (playerNet > 0 && opponentNet > 0) {
                          if (playerNet < opponentNet) points = '1-0';
                          else if (playerNet === opponentNet) points = '½-½';
                          else points = '0-1';
                        }

                        return (
                          <TableCell key={hole.hole_number} align="center">
                            <Typography variant="body2" fontWeight="bold" color="primary">
                              {points}
                            </Typography>
                          </TableCell>
                        );
                      })}
                      <TableCell align="center">
                        <Typography variant="h6" color="primary">
                          {totals.playerPoints}-{totals.opponentPoints}
                        </Typography>
                      </TableCell>
                    </TableRow>

                    <TableRow sx={{ opacity: opponentAbsent ? 0.45 : 1 }}>
                      <TableCell sx={{ minWidth: 110 }}>
                        <Box display="flex" alignItems="center" gap={0.5}>
                          {opponentAbsent && <PersonOffIcon fontSize="small" color="warning" />}
                          <Box>
                            <Typography variant="body2" fontWeight="bold">{scorecard.opponent_name}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              HCP {scorecard.opponent_handicap}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      {scorecard.holes.map((hole) => {
                        const opponentScore = parseInt(scores[hole.hole_number]?.opponent || '0');
                        const opponentMaxScore = hole.par + 2 + (hole.opponent_gets_stroke ? 1 : 0);
                        const opponentColor = getScoreColor(opponentScore, hole.par, opponentMaxScore);

                        return (
                          <TableCell key={hole.hole_number} align="center">
                            <Box display="flex" flexDirection="column" alignItems="center">
                              <Typography variant="caption" color="primary" sx={{ height: '14px', mb: 0.25, fontSize: '0.7rem' }}>
                                {hole.opponent_gets_stroke ? '*' : '\u00A0'}
                              </Typography>
                              <TextField
                                type="number"
                                disabled={opponentAbsent}
                                value={scores[hole.hole_number]?.opponent || ''}
                                onChange={(e) => handleScoreChange(hole.hole_number, 'opponent', e.target.value)}
                                inputProps={{ min: 1, max: 15, style: { textAlign: 'center', width: '100%' } }}
                                size="small"
                                sx={{
                                  width: 60,
                                  '& input[type=number]': {
                                    MozAppearance: 'textfield',
                                    color: opponentColor,
                                    fontWeight: opponentScore > 0 ? 'bold' : 'normal',
                                  },
                                  '& input[type=number]::-webkit-outer-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                  '& input[type=number]::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                }}
                              />
                            </Box>
                          </TableCell>
                        );
                      })}
                      <TableCell align="center">
                        <Typography variant="body2">
                          <strong>{totals.opponentGross > 0 ? totals.opponentGross : '-'}</strong>
                          {' / '}
                          <strong>{totals.opponentGross > 0 ? totals.opponentGross - Number(scorecard.opponent_handicap ?? 0) : '-'}</strong>
                        </Typography>
                        <Typography
                          variant="caption"
                          display="block"
                          sx={{
                            color: totals.opponentAdjGross !== totals.opponentGross && totals.opponentAdjGross > 0 ? 'orange' : 'text.secondary',
                            fontWeight: totals.opponentAdjGross !== totals.opponentGross && totals.opponentAdjGross > 0 ? 'bold' : 'normal',
                          }}
                        >
                          {totals.opponentAdjGross > 0 ? totals.opponentAdjGross : '-'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>

              <Box display="flex" gap={2} mt={3} justifyContent="flex-end" flexWrap="wrap">
                <Button
                  variant="outlined"
                  startIcon={<CancelIcon />}
                  onClick={handleCancel}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  variant="contained"
                  startIcon={saving ? <CircularProgress size={20} /> : <SaveIcon />}
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Scores'}
                </Button>
              </Box>
            </Paper>
          )}
        </>
      )}

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialog} onClose={() => setConfirmDialog(false)}>
        <DialogTitle>Confirm Save Scores</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to save these scores? This will mark the match as completed.
          </Typography>
          {scorecard && (
            <Box mt={2}>
              {(playerAbsent || opponentAbsent) && (
                <Alert severity="warning" icon={<PersonOffIcon />} sx={{ mb: 2 }}>
                  <strong>{playerAbsent ? scorecard.player_name : scorecard.opponent_name}</strong> is absent.
                  {' '}<strong>{playerAbsent ? scorecard.opponent_name : scorecard.player_name}</strong> receives <strong>8 points</strong>.
                </Alert>
              )}
              <Typography variant="body2">
                <strong>{scorecard.player_name}:</strong> {totals.playerPoints} points
                {playerAbsent && <Chip label="Absent" size="small" color="warning" sx={{ ml: 1 }} />}
              </Typography>
              <Typography variant="caption" display="block" color="text.secondary" sx={{ ml: 2 }}>
                {totals.playerGross > 0
                  ? `Gross: ${totals.playerGross}  |  Net: ${totals.playerGross - (scorecard.player_handicap ?? 0)}  |  Adj: ${totals.playerAdjGross}`
                  : 'No round data recorded'}
              </Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>
                <strong>{scorecard.opponent_name}:</strong> {totals.opponentPoints} points
                {opponentAbsent && <Chip label="Absent" size="small" color="warning" sx={{ ml: 1 }} />}
              </Typography>
              <Typography variant="caption" display="block" color="text.secondary" sx={{ ml: 2 }}>
                {totals.opponentGross > 0
                  ? `Gross: ${totals.opponentGross}  |  Net: ${totals.opponentGross - (scorecard.opponent_handicap ?? 0)}  |  Adj: ${totals.opponentAdjGross}`
                  : 'No round data recorded'}
              </Typography>
              {!playerAbsent && !opponentAbsent && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  Max score per hole = Net Double Bogey (Par + 2 + handicap strokes)
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog(false)}>Cancel</Button>
          <Button onClick={confirmSave} variant="contained" color="primary">
            Confirm & Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminScoreEntry;
