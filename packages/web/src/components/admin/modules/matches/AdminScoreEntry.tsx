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
} from '@mui/material';
import { Theme } from '@mui/material/styles';
import {
  Edit as EditIcon,
  ScoreboardOutlined as ScoreIcon,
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
import { useNavigate } from 'react-router-dom';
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

  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [playerMatches, setPlayerMatches] = useState<PlayerMatch[]>([]);
  const [sortBy, setSortBy] = useState<'player' | 'status' | 'nine'>('player');
  const [loading, setLoading] = useState(false);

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

  const handleOpenScorecard = (playerMatchId: string) => {
    navigate(`/matchDetails/${playerMatchId}/scorecard`, {
      state: { adminReturn: true },
    });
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
              minWidth: 120,
              align: 'right',
              format: (_value: any, row: any) => (
                <Button
                  size="small"
                  variant={row.status === 'completed' ? 'outlined' : 'contained'}
                  startIcon={row.status === 'completed' ? <EditIcon /> : <ScoreIcon />}
                  onClick={() => handleOpenScorecard(row.id)}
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
    </Box>
  );
};

export default AdminScoreEntry;