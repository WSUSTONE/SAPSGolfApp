import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import { Theme } from '@mui/material/styles';
import {
  Edit as EditIcon,
  ScoreboardOutlined as ScoreIcon,
  PersonOff as PersonOffIcon,
  CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import {
  adminPageShellSx,
  adminPanelPaperSx,
  adminLoadingPaperSx,
  adminSelectSx,
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { RookieChip } from '../../../../components/RookieChip';

interface PlayerMatch {
  id: string;
  player_id?: string;
  opponent_id?: string;
  player_name: string;
  opponent_name: string;
  status: string;
  match_date: string;
  course_name: string;
  week_number: number;
  nine_played: string;
}

const AdminScoreEntry: React.FC = () => {
  const { seasons, players, showNotification } = useAdmin();
  const currentYear = new Date().getFullYear();
  const rookiePlayerIds = useMemo(
    () => new Set(players.filter(p => (p as any).year_joined === currentYear).map(p => p.id)),
    [players, currentYear]
  );
  const serviceFactory = useServiceFactory();
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedSeason, setSelectedSeason] = useState<string>('');
  // Initialised to 1 then updated to the current week of the active season
  // once seasons load (unless we're returning from a scorecard with location state).
  const [selectedWeek, setSelectedWeek] = useState<number>(
    (location.state as any)?.weekNumber ?? 1
  );
  const [weekAutoSet, setWeekAutoSet] = useState<boolean>(
    Boolean((location.state as any)?.weekNumber)
  );
  const [playerMatches, setPlayerMatches] = useState<PlayerMatch[]>([]);
  const [sortBy, setSortBy] = useState<'player' | 'status' | 'nine'>('player');
  const [loading, setLoading] = useState(false);

  interface AbsentConfirm { id: string; side: 'player' | 'opponent'; name: string; }
  const [absentConfirm, setAbsentConfirm] = useState<AbsentConfirm | null>(null);
  const [absentProcessing, setAbsentProcessing] = useState(false);

  useEffect(() => {
    if (seasons.length > 0 && !selectedSeason) {
      const activeSeason = seasons.find(s => s.is_active) || seasons[0];
      setSelectedSeason(activeSeason.id);

      // Auto-pick the current week from season start_date (one-time, only if the
      // caller didn't already supply a weekNumber in location state).
      if (!weekAutoSet && activeSeason.start_date) {
        const start = new Date(activeSeason.start_date + 'T00:00:00');
        const today = new Date();
        const msPerWeek = 7 * 24 * 60 * 60 * 1000;
        const diffWeeks = Math.floor((today.getTime() - start.getTime()) / msPerWeek) + 1;
        const week = Math.min(18, Math.max(1, diffWeeks));
        setSelectedWeek(week);
        setWeekAutoSet(true);
      }
    }
  }, [seasons, selectedSeason, weekAutoSet]);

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

  const handleOpenScorecard = (playerMatchId: string) => {
    navigate(`/matchDetails/${playerMatchId}/scorecard`, {
      state: { adminReturn: true, weekNumber: selectedWeek },
    });
  };

  const handleMarkAbsent = async () => {
    if (!absentConfirm) return;
    setAbsentProcessing(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = absentConfirm.side === 'player'
        ? await matchesService.markPlayerAbsent(absentConfirm.id)
        : await matchesService.markOpponentAbsent(absentConfirm.id);
      if (result.success) {
        showNotification(`${absentConfirm.name} marked as absent`, 'success');
        setAbsentConfirm(null);
        await loadPlayerMatches();
      } else {
        showNotification(result.error || 'Failed to mark absent', 'error');
      }
    } catch {
      showNotification('Error marking player absent', 'error');
    } finally {
      setAbsentProcessing(false);
    }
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

  const allMatchesCompleted = useMemo(
    () => playerMatches.length > 0 && playerMatches.every(pm => pm.status === 'completed'),
    [playerMatches]
  );

  // Sort matches for consistent ordering
  const sortedMatches = useMemo(() => {
    const sorted = [...playerMatches];
    switch (sortBy) {
      case 'player':
        return sorted.sort((a, b) => a.player_name.localeCompare(b.player_name));
      case 'status':
        // In progress first, then completed, then others
        const statusOrder: Record<string, number> = { in_progress: 0, upcoming: 1, scheduled: 2, completed: 3 };
        return sorted.sort((a, b) => (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99));
      case 'nine':
        // Front 9 first, then Back 9
        return sorted.sort((a, b) => (a.nine_played === 'front' ? 0 : 1) - (b.nine_played === 'front' ? 0 : 1));
      default:
        return sorted;
    }
  }, [playerMatches, sortBy]);

  return (
    <>
    <Box sx={(theme) => adminPageShellSx(theme)}>
      <AdminHero
        title="Score Entry"
        subtitle="Enter and review head-to-head scores for the week"
        theme="green"
      />

      <Paper elevation={0} sx={(theme) => adminPanelPaperSx(theme)}>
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
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="body2" color="text.secondary">Sort by:</Typography>
              <ToggleButtonGroup
                value={sortBy}
                exclusive
                onChange={(_, value) => value && setSortBy(value)}
                size="small"
              >
                <ToggleButton value="player">Player Name</ToggleButton>
                <ToggleButton value="status">Status</ToggleButton>
                <ToggleButton value="nine">Front/Back</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      {loading ? (
        <Paper elevation={0} sx={(theme) => adminLoadingPaperSx(theme)}>
          <CircularProgress />
        </Paper>
      ) : sortedMatches.length === 0 ? (
        <Alert severity="info" sx={{ borderRadius: 2 }}>
          No player matches found for this week.
        </Alert>
      ) : (
        <>
          {allMatchesCompleted && (
            <Alert
              severity="success"
              icon={<CheckCircleIcon fontSize="large" />}
              sx={{
                borderRadius: 2,
                mb: 2,
                py: 2,
                fontSize: '1rem',
                fontWeight: 600,
                alignItems: 'center',
                '& .MuiAlert-icon': { fontSize: 32 },
              }}
            >
              All matches for Week {selectedWeek} have been entered.
            </Alert>
          )}
          <SearchableTable
          data={sortedMatches}
          keyField="id"
          searchFields={['player_name', 'opponent_name', 'course_name']}
          searchPlaceholder="Search by player, opponent, or course..."
          columns={[
            {
              id: 'player_name',
              label: 'Player',
              minWidth: 150,
              format: (value: any, row: any) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <span>{value}</span>
                  {row.player_id && rookiePlayerIds.has(row.player_id) && <RookieChip />}
                </Box>
              ),
            },
            {
              id: 'opponent_name',
              label: 'Opponent',
              minWidth: 150,
              format: (value: any, row: any) => value ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <span>{value}</span>
                  {row.opponent_id && rookiePlayerIds.has(row.opponent_id) && <RookieChip />}
                </Box>
              ) : 'TBD',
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
              minWidth: 180,
              align: 'right',
              format: (_value: any, row: any) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, justifyContent: 'flex-end' }}>
                  {row.status !== 'completed' && (
                    <>
                      <Tooltip title={`${row.player_name?.split(' ')[0]} absent`} placement="top" arrow>
                        <IconButton
                          size="small"
                          color="warning"
                          onClick={(e) => { e.stopPropagation(); setAbsentConfirm({ id: row.id, side: 'player', name: row.player_name }); }}
                        >
                          <PersonOffIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={`${row.opponent_name?.split(' ')[0]} absent`} placement="top" arrow>
                        <IconButton
                          size="small"
                          color="warning"
                          onClick={(e) => { e.stopPropagation(); setAbsentConfirm({ id: row.id, side: 'opponent', name: row.opponent_name }); }}
                        >
                          <PersonOffIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </>
                  )}
                  <Button
                    size="small"
                    variant={row.status === 'completed' ? 'outlined' : 'contained'}
                    startIcon={row.status === 'completed' ? <EditIcon /> : <ScoreIcon />}
                    onClick={() => handleOpenScorecard(row.id)}
                  >
                    {row.status === 'completed' ? 'Edit' : 'Enter'}
                  </Button>
                </Box>
              ),
            },
          ]}
          maxHeight={560}
          sx={(theme: Theme) => adminTableSurfaceSx(theme)}
        />
        </>
      )}
    </Box>

    <Dialog open={!!absentConfirm} onClose={() => !absentProcessing && setAbsentConfirm(null)}>
      <DialogTitle>Mark Player Absent</DialogTitle>
      <DialogContent>
        <Typography>
          Mark <strong>{absentConfirm?.name}</strong> as absent?
          Their opponent will receive 8 points and this match will be completed.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setAbsentConfirm(null)} disabled={absentProcessing}>Cancel</Button>
        <Button onClick={handleMarkAbsent} color="warning" variant="contained" disabled={absentProcessing}>
          {absentProcessing ? 'Marking...' : 'Mark Absent'}
        </Button>
      </DialogActions>
    </Dialog>
    </>
  );
};

export default AdminScoreEntry;