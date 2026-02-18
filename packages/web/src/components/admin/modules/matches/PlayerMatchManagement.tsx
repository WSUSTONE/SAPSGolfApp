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
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
  Grid,
  Card,
  CardContent,
  TextField,
} from '@mui/material';
import {
  Edit as EditIcon,
  People as PeopleIcon,
  Schedule as ScheduleIcon,
  Refresh as RefreshIcon,
  AccessTime as TimeIcon,
  PlayArrow as StartIcon,
  Calculate as CalculateIcon,
} from '@mui/icons-material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { formatDateLocal } from '@saps-golf/shared';
import PlayerMatchEditor from './PlayerMatchEditor';

interface PlayerMatch {
  id: string;
  match_id: string;
  player_id: string;
  player_name: string;
  opponent_id: string | null;
  opponent_name: string | null;
  tee_time: string | null;
  status: string;
  match_date: string;
  course_name: string;
  home_team_name: string;
  away_team_name: string;
  week_number: number;
  nine_played?: string;
}

const PlayerMatchManagement: React.FC = () => {
  const { seasons, showNotification } = useAdmin();
  const serviceFactory = useServiceFactory();
  
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [playerMatches, setPlayerMatches] = useState<PlayerMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [starting, setStarting] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [editDialog, setEditDialog] = useState(false);
  const [generateDialog, setGenerateDialog] = useState(false);
  const [startWeekDialog, setStartWeekDialog] = useState(false);
  const [editorDialog, setEditorDialog] = useState(false);
  const [currentMatch, setCurrentMatch] = useState<PlayerMatch | null>(null);
  const [currentMatchId, setCurrentMatchId] = useState<string>('');
  const [currentPlayerMatchId, setCurrentPlayerMatchId] = useState<string | null>(null);
  const [teeTime, setTeeTime] = useState<Date | null>(null);
  const [nineToPlay, setNineToPlay] = useState<'front' | 'back'>('front');
  const [ninePositions1to3, setNinePositions1to3] = useState<'front' | 'back'>('front');
  const [ninePositions4to6, setNinePositions4to6] = useState<'front' | 'back'>('back');
  const [usePositionSplit, setUsePositionSplit] = useState(false);
  const [firstTeeTimeStr, setFirstTeeTimeStr] = useState<string>('');
  const [teeTimeGapStr, setTeeTimeGapStr] = useState<string>('8');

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

  const showGenerateDialog = () => {
    setGenerateDialog(true);
  };

  const showStartWeekDialog = () => {
    setStartWeekDialog(true);
  };

  const handleStartWeek = async () => {
    if (!selectedSeason) return;
    
    setStarting(true);
    setStartWeekDialog(false);
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.startWeek(selectedWeek, selectedSeason);
      
      if (result.success && result.data) {
        const data = result.data;
        showNotification(
          `Week ${selectedWeek} started! Updated ${data.player_matches_updated || 0} player matches. Handicaps are now locked.`,
          'success'
        );
        await loadPlayerMatches();
      } else {
        throw new Error(result.error || 'Failed to start week');
      }
    } catch (error) {
      console.error('Error starting week:', error);
      showNotification(
        error instanceof Error ? error.message : 'Error starting week',
        'error'
      );
    } finally {
      setStarting(false);
    }
  };

  const handleGeneratePlayerMatches = async () => {
    if (!selectedSeason) return;
    
    setGenerating(true);
    setGenerateDialog(false);
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      
      // For now, we only support individual matches (1v1)
      // Use the single nine selection for all players
      const selectedNine = usePositionSplit ? ninePositions1to3 : nineToPlay;

      // Format first tee time — value from <input type="time"> is already 'HH:MM'
      const resolvedFirstTeeTime = firstTeeTimeStr ? `${firstTeeTimeStr}:00` : undefined;
      const gapMinutes = Math.max(1, parseInt(teeTimeGapStr) || 8);

      console.log('[Generate] firstTeeTime:', resolvedFirstTeeTime, '| gap:', gapMinutes, '| nine:', selectedNine);
      
      const result = await matchesService.generatePlayerMatchesForWeek(
        selectedWeek,
        selectedSeason,
        selectedNine,
        resolvedFirstTeeTime,
        gapMinutes,
      );
      
      if (result.success) {
        const data = result.data || {};
        const nineText = data.nine_to_play === 'front'
          ? 'Front Nine'
          : data.nine_to_play === 'back'
            ? 'Back Nine'
            : data.nine_to_play === 'mixed'
              ? 'Mixed Front/Back'
              : 'Auto Assigned';
        
        let message = `Generated ${data.player_matches_created || 0} player matches for ${data.matches_processed || 0} team matches (${nineText})`;
        
        if (usePositionSplit && data.season_type === 'individual') {
          message += ' - Note: Position split not applicable for individual matches';
        }
        
        showNotification(message, 'success');
        await loadPlayerMatches();
      } else {
        throw new Error(result.error || 'Failed to generate player matches');
      }
    } catch (error) {
      console.error('Error generating player matches:', error);
      showNotification(error instanceof Error ? error.message : 'Error generating player matches', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRecalculateHCPs = async () => {
    if (!selectedSeason || playerMatches.length === 0) return;

    setRecalculating(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const matchIds = [...new Set(playerMatches.map(pm => pm.match_id))];
      let totalUpdated = 0;

      for (const matchId of matchIds) {
        const result = await matchesService.recalculateMatchHandicaps(matchId);
        if (!result.success) throw new Error(result.error);
        totalUpdated += result.rowsUpdated ?? 0;
      }

      showNotification(`Handicaps recalculated for ${matchIds.length} match${matchIds.length !== 1 ? 'es' : ''} (${totalUpdated} rows updated)`, 'success');
      await loadPlayerMatches();
    } catch (error) {
      console.error('Error recalculating handicaps:', error);
      showNotification(error instanceof Error ? error.message : 'Error recalculating handicaps', 'error');
    } finally {
      setRecalculating(false);
    }
  };

  const handleEditTeeTime = (match: PlayerMatch) => {
    setCurrentMatch(match);
    if (match.tee_time) {
      // Parse time string (HH:MM:SS)
      const [hours, minutes] = match.tee_time.split(':').map(Number);
      const date = new Date();
      date.setHours(hours, minutes, 0, 0);
      setTeeTime(date);
    } else {
      setTeeTime(null);
    }
    setEditDialog(true);
  };

  const handleEditPlayerMatch = (match: PlayerMatch) => {
    setCurrentMatchId(match.match_id);
    setCurrentPlayerMatchId(match.id);
    setEditorDialog(true);
  };

  const handleCreatePlayerMatch = (matchId: string) => {
    setCurrentMatchId(matchId);
    setCurrentPlayerMatchId(null);
    setEditorDialog(true);
  };

  const handleEditorClose = () => {
    setEditorDialog(false);
    setCurrentMatchId('');
    setCurrentPlayerMatchId(null);
  };

  const handleEditorSave = async () => {
    showNotification('Player match saved successfully', 'success');
    setEditorDialog(false);
    await loadPlayerMatches();
  };

  const handleSaveTeeTime = async () => {
    if (!currentMatch || !teeTime) return;
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      
      // Format time as HH:MM:SS
      const hours = String(teeTime.getHours()).padStart(2, '0');
      const minutes = String(teeTime.getMinutes()).padStart(2, '0');
      const timeString = `${hours}:${minutes}:00`;
      
      const result = await matchesService.updatePlayerMatchTeeTime(currentMatch.id, timeString);
      
      if (result.success) {
        showNotification('Tee time updated successfully', 'success');
        setEditDialog(false);
        await loadPlayerMatches();
      } else {
        throw new Error(result.error || 'Failed to update tee time');
      }
    } catch (error) {
      console.error('Error updating tee time:', error);
      showNotification(error instanceof Error ? error.message : 'Error updating tee time', 'error');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'info';
      case 'scheduled': return 'default';
      default: return 'default';
    }
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return 'Not Set';
    // Handle full datetime strings like '2026-02-18 08:00:00' or '2026-02-18T08:00:00'
    const timePart = timeString.includes('T')
      ? timeString.split('T')[1]
      : timeString.includes(' ')
        ? timeString.split(' ')[1]
        : timeString;
    const [hours, minutes] = timePart.split(':');
    const hour = parseInt(hours);
    if (isNaN(hour)) return 'Not Set';
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  // Group matches by team match
  const groupedMatches = playerMatches.reduce((acc, match) => {
    if (!acc[match.match_id]) {
      acc[match.match_id] = {
        matchInfo: {
          match_date: match.match_date,
          course_name: match.course_name,
          home_team_name: match.home_team_name,
          away_team_name: match.away_team_name,
          week_number: match.week_number,
        },
        players: []
      };
    }
    acc[match.match_id].players.push(match);
    return acc;
  }, {} as Record<string, { matchInfo: any; players: PlayerMatch[] }>);

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
          <Box display="flex" alignItems="center" gap={1}>
            <PeopleIcon sx={{ fontSize: 32, color: 'primary.main' }} />
            <Typography variant="h5">Player Match Management</Typography>
          </Box>
        </Box>

        {/* Season and Week Selection */}
        <Grid container spacing={2} mb={3}>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth>
              <InputLabel>Season</InputLabel>
              <Select
                value={selectedSeason}
                onChange={(e) => setSelectedSeason(e.target.value)}
                label="Season"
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

        {/* Actions */}
        <Box display="flex" gap={2} mb={3}>
          <Button
            variant="contained"
            startIcon={generating ? <CircularProgress size={20} /> : <ScheduleIcon />}
            onClick={showGenerateDialog}
            disabled={generating || !selectedSeason}
          >
            {generating ? 'Generating...' : 'Generate Player Matches'}
          </Button>
          <Button
            variant="contained"
            color="success"
            startIcon={starting ? <CircularProgress size={20} /> : <StartIcon />}
            onClick={showStartWeekDialog}
            disabled={starting || !selectedSeason || playerMatches.length === 0}
          >
            {starting ? 'Starting...' : 'Start Week'}
          </Button>
          <Button
            variant="outlined"
            color="secondary"
            startIcon={recalculating ? <CircularProgress size={20} /> : <CalculateIcon />}
            onClick={handleRecalculateHCPs}
            disabled={recalculating || playerMatches.length === 0}
          >
            {recalculating ? 'Recalculating...' : 'Recalculate HCPs'}
          </Button>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadPlayerMatches}
            disabled={loading}
          >
            Refresh
          </Button>
        </Box>

        {/* Player Matches by Team Match */}
        {loading ? (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress />
          </Box>
        ) : playerMatches.length === 0 ? (
          <Alert severity="info">
            No player matches found for this week. Click "Generate Player Matches" to create them.
          </Alert>
        ) : (
          <Box>
            {Object.entries(groupedMatches).map(([matchId, { matchInfo, players }]) => (
              <Card key={matchId} sx={{ mb: 2 }}>
                <CardContent>
                  <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                    <Box>
                      <Typography variant="h6">
                        {matchInfo.home_team_name} vs {matchInfo.away_team_name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Week {matchInfo.week_number} • {formatDateLocal(matchInfo.match_date)} • {matchInfo.course_name}
                      </Typography>
                    </Box>
                    <Box display="flex" alignItems="center" gap={2}>
                      <Typography variant="caption" color="text.secondary">
                        {players.length} player match{players.length !== 1 ? 'es' : ''}
                      </Typography>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleCreatePlayerMatch(matchId)}
                      >
                        Add Player Match
                      </Button>
                    </Box>
                  </Box>

                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Player</TableCell>
                          <TableCell>Opponent</TableCell>
                          <TableCell>Nine</TableCell>
                          <TableCell>Tee Time</TableCell>
                          <TableCell>Status</TableCell>
                          <TableCell align="right">Actions</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {players.map((match) => (
                          <TableRow key={match.id}>
                            <TableCell>{match.player_name}</TableCell>
                            <TableCell>{match.opponent_name || 'TBD'}</TableCell>
                            <TableCell>
                              <Chip
                                label={match.nine_played === 'front' ? 'Front' : 'Back'}
                                size="small"
                                variant="outlined"
                              />
                            </TableCell>
                            <TableCell>
                              <Box display="flex" alignItems="center" gap={0.5}>
                                <TimeIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                                <Typography variant="body2">
                                  {formatTime(match.tee_time)}
                                </Typography>
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={match.status}
                                color={getStatusColor(match.status) as any}
                                size="small"
                              />
                            </TableCell>
                            <TableCell align="right">
                              <Box display="flex" gap={1} justifyContent="flex-end">
                                <IconButton
                                  size="small"
                                  onClick={() => handleEditPlayerMatch(match)}
                                  title="Edit Player Match"
                                  color="primary"
                                >
                                  <EditIcon fontSize="small" />
                                </IconButton>
                                <IconButton
                                  size="small"
                                  onClick={() => handleEditTeeTime(match)}
                                  title="Quick Set Tee Time"
                                >
                                  <TimeIcon fontSize="small" />
                                </IconButton>
                              </Box>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            ))}
          </Box>
        )}

        {/* Generate Player Matches Configuration Dialog */}
        <Dialog open={generateDialog} onClose={() => setGenerateDialog(false)} maxWidth="md" fullWidth>
          <DialogTitle>Generate Player Matches Configuration</DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 2 }}>
              <Alert severity="info" sx={{ mb: 3 }}>
                Configure which nine holes will be played and tee time schedule for this week's matches.
              </Alert>

              {/* Tee time scheduling */}
              <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="First Tee Time (optional)"
                    type="time"
                    fullWidth
                    value={firstTeeTimeStr}
                    onChange={(e) => setFirstTeeTimeStr(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    helperText="Leave blank to use default (08:00 AM)"
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="Gap Between Groups (minutes)"
                    type="number"
                    fullWidth
                    value={teeTimeGapStr}
                    onChange={(e) => setTeeTimeGapStr(e.target.value)}
                    inputProps={{ min: 1, max: 60 }}
                    helperText="Minutes between tee time slots (2 matches per slot)"
                  />
                </Grid>
              </Grid>
              
              {/* Toggle for position-based configuration */}
              <FormControl component="fieldset" sx={{ mb: 3 }}>
                <Box display="flex" alignItems="center" gap={2}>
                  <Typography variant="body2">Match Type:</Typography>
                  <Button
                    variant={!usePositionSplit ? 'contained' : 'outlined'}
                    onClick={() => setUsePositionSplit(false)}
                    size="small"
                  >
                    All Players Same Nine
                  </Button>
                  <Button
                    variant={usePositionSplit ? 'contained' : 'outlined'}
                    onClick={() => setUsePositionSplit(true)}
                    size="small"
                  >
                    Team: Split by Position
                  </Button>
                </Box>
              </FormControl>

              {!usePositionSplit ? (
                // Single nine for all players
                <FormControl fullWidth>
                  <InputLabel>Nine to Play (All Players)</InputLabel>
                  <Select
                    value={nineToPlay}
                    onChange={(e) => setNineToPlay(e.target.value as 'front' | 'back')}
                    label="Nine to Play (All Players)"
                  >
                    <MenuItem value="front">Front Nine (Holes 1-9)</MenuItem>
                    <MenuItem value="back">Back Nine (Holes 10-18)</MenuItem>
                  </Select>
                </FormControl>
              ) : (
                // Different nines by position for team matches
                <Box>
                  <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>
                    Team Match Configuration:
                  </Typography>
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <FormControl fullWidth>
                        <InputLabel>Positions 1-3</InputLabel>
                        <Select
                          value={ninePositions1to3}
                          onChange={(e) => setNinePositions1to3(e.target.value as 'front' | 'back')}
                          label="Positions 1-3"
                        >
                          <MenuItem value="front">Front Nine</MenuItem>
                          <MenuItem value="back">Back Nine</MenuItem>
                        </Select>
                      </FormControl>
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        Top 3 players from each team
                      </Typography>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <FormControl fullWidth>
                        <InputLabel>Positions 4-6</InputLabel>
                        <Select
                          value={ninePositions4to6}
                          onChange={(e) => setNinePositions4to6(e.target.value as 'front' | 'back')}
                          label="Positions 4-6"
                        >
                          <MenuItem value="front">Front Nine</MenuItem>
                          <MenuItem value="back">Back Nine</MenuItem>
                        </Select>
                      </FormControl>
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        Bottom 3 players from each team
                      </Typography>
                    </Grid>
                  </Grid>
                  <Alert severity="warning" sx={{ mt: 2 }}>
                    <Typography variant="caption">
                      Note: Position-based configuration is for team matches only. 
                      Individual matches will use the first nine selected.
                    </Typography>
                  </Alert>
                </Box>
              )}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setGenerateDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleGeneratePlayerMatches} 
              variant="contained"
              startIcon={generating ? <CircularProgress size={20} /> : <ScheduleIcon />}
              disabled={generating}
            >
              {generating ? 'Generating...' : 'Generate'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Start Week Confirmation Dialog */}
        <Dialog open={startWeekDialog} onClose={() => setStartWeekDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Start Week {selectedWeek}?</DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 2 }}>
              <Alert severity="warning" sx={{ mb: 2 }}>
                <Typography variant="body2" fontWeight="bold" gutterBottom>
                  This will lock handicaps for all player matches in Week {selectedWeek}.
                </Typography>
                <Typography variant="body2">
                  • Handicaps will be recalculated from current player indexes
                </Typography>
                <Typography variant="body2">
                  • Once locked, handicaps cannot be changed for this week
                </Typography>
                <Typography variant="body2">
                  • Match status will change from "scheduled" to "upcoming"
                </Typography>
              </Alert>
              <Typography variant="body2" color="text.secondary">
                Make sure all player indexes are up to date before starting the week.
              </Typography>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setStartWeekDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleStartWeek} 
              variant="contained"
              color="success"
              startIcon={starting ? <CircularProgress size={20} /> : <StartIcon />}
              disabled={starting}
            >
              {starting ? 'Starting...' : 'Start Week'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Edit Tee Time Dialog */}
        <Dialog open={editDialog} onClose={() => setEditDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Set Tee Time</DialogTitle>
          <DialogContent>
            {currentMatch && (
              <Box sx={{ pt: 2 }}>
                <Typography variant="body2" color="text.secondary" mb={2}>
                  {currentMatch.player_name} vs {currentMatch.opponent_name || 'TBD'}
                </Typography>
                <TimePicker
                  label="Tee Time"
                  value={teeTime}
                  onChange={(newValue) => setTeeTime(newValue)}
                  slotProps={{
                    textField: {
                      fullWidth: true
                    }
                  }}
                />
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setEditDialog(false)}>Cancel</Button>
            <Button onClick={handleSaveTeeTime} variant="contained" disabled={!teeTime}>
              Save
            </Button>
          </DialogActions>
        </Dialog>

        {/* Player Match Editor Dialog */}
        {currentMatchId && (
          <PlayerMatchEditor
            open={editorDialog}
            onClose={handleEditorClose}
            onSave={handleEditorSave}
            matchId={currentMatchId}
            playerMatchId={currentPlayerMatchId}
            seasonId={selectedSeason}
          />
        )}
      </Box>
    </LocalizationProvider>
  );
};

export default PlayerMatchManagement;
