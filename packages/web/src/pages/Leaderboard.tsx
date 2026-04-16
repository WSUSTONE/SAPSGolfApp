import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { PlayerLink } from '../components/PlayerLink';
import { LeaderboardService } from '@saps-golf/core';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { Season, PlayerLeaderboardEntry, TeamLeaderboardEntry, PlayerPotGameEntry, PlayerPotGameWeekEntry } from '@saps-golf/core';
import {
  Box,
  CircularProgress,
  Typography,
  Tabs,
  Tab,
  Paper,
  TextField,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  IconButton,
  Tooltip,
  Button,
  Chip,
  Divider,
  ToggleButtonGroup,
  ToggleButton,
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import RefreshIcon from '@mui/icons-material/Refresh';
import HistoryIcon from '@mui/icons-material/History';
import PaidIcon from '@mui/icons-material/Paid';
import MainHero from '../components/common/MainHero';
import { SelectChangeEvent } from '@mui/material/Select';

// --- Helper Components ---
interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} id={`leaderboard-tabpanel-${index}`} aria-labelledby={`leaderboard-tab-${index}`} {...other}>
      {value === index && <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>{children}</Box>}
    </div>
  );
}

// --- Constants ---
const POSITION_PRESETS = [
  { label: 'All', positions: null as Set<number> | null },
  { label: '1 · 3 · 6', positions: new Set([1, 3, 6]) },
  { label: '2 · 4 · 5', positions: new Set([2, 4, 5]) },
];

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// --- Type Definitions ---
type SortDirection = 'asc' | 'desc';
type PlayerSortField = keyof Pick<PlayerLeaderboardEntry, 'overall_rank' | 'player_name' | 'total_points' | 'team_position'>;
type TeamSortField = keyof Pick<TeamLeaderboardEntry, 'rank' | 'team_name' | 'total_points' | 'matches_won'>;
type SeasonWeekOption = { week_number: number; label: string; match_date: string | null };

// --- Main Component ---
const Leaderboard: React.FC = () => {
  const navigate = useNavigate();
  const supabase = useSupabase();
  const serviceFactory = useServiceFactory();
  const leaderboardService = useMemo(() => new LeaderboardService(supabase), [supabase]);
  const historicalDataService = useMemo(() => serviceFactory.getHistoricalDataService(), [serviceFactory]);

  // --- State Management ---
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [playerLeaderboard, setPlayerLeaderboard] = useState<PlayerLeaderboardEntry[]>([]);
  const [teamLeaderboard, setTeamLeaderboard] = useState<TeamLeaderboardEntry[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [potGameEntries, setPotGameEntries] = useState<PlayerPotGameEntry[]>([]);
  const [seasonWeeks, setSeasonWeeks] = useState<SeasonWeekOption[]>([]);
  const [selectedWeekNumber, setSelectedWeekNumber] = useState<number | ''>('');
  const [potGameWeekEntries, setPotGameWeekEntries] = useState<PlayerPotGameWeekEntry[]>([]);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const logLeaderboard = useDebugLogger('teams', 'LeaderboardPage');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [selectedPosition, setSelectedPosition] = useState<string>('');
  const [playerSortField, setPlayerSortField] = useState<PlayerSortField>('overall_rank');
  const [playerSortDirection, setPlayerSortDirection] = useState<SortDirection>('asc');
  const [teamSortField, setTeamSortField] = useState<TeamSortField>('rank');
  const [teamSortDirection, setTeamSortDirection] = useState<SortDirection>('asc');
  const [potGameSubTab, setPotGameSubTab] = useState(0);
  const [cachedPotGameEntries, setCachedPotGameEntries] = useState<PlayerPotGameEntry[]>([]);
  const [weekSortBy, setWeekSortBy] = useState<'gross' | 'net'>('gross');
  const [weekSelectedPositions, setWeekSelectedPositions] = useState<Set<number> | null>(null);

  // --- Data Fetching ---
  // Accept explicit seasonId OR fall back to the freshly-loaded active season.
  // Never read selectedSeasonId from closure to avoid stale-closure bugs.
  const loadData = async (seasonId?: string) => {
    const startTime = performance.now();
    logLeaderboard('Starting data load');
    
    try {
      setLoading(true);
      
      // Load all seasons and active season in parallel
      const seasonsStart = performance.now();
      const [seasons, activeSeason] = await Promise.all([
        historicalDataService.getSeasons(),
        leaderboardService.getCurrentSeason(),
      ]);
      logLeaderboard('Seasons loaded', { durationMs: (performance.now() - seasonsStart).toFixed(2) });
      setAllSeasons(seasons);
      setCurrentSeason(activeSeason);

      const targetSeasonId = seasonId || activeSeason?.id;

      // Set the selector to the resolved season immediately
      if (targetSeasonId) {
        setSelectedSeasonId(targetSeasonId);
      }

      // Use the freshly-fetched seasons list (not stale state) for historical check
      const targetSeason = seasons.find(s => s.id === targetSeasonId);
      const isHistoricalSeason = targetSeason ? !targetSeason.is_active : false;
      
      let players: PlayerLeaderboardEntry[] = [];
      let teamsData: TeamLeaderboardEntry[] = [];
      
      const leaderboardStart = performance.now();
      if (isHistoricalSeason) {
        logLeaderboard('Loading historical leaderboard data', { seasonId: targetSeasonId });
        [players, teamsData] = await Promise.all([
          historicalDataService.getHistoricalPlayerLeaderboard(targetSeasonId!),
          historicalDataService.getHistoricalTeamLeaderboard(targetSeasonId!)
        ]);
      } else {
        logLeaderboard('Loading active leaderboard data', { seasonId: targetSeasonId });
        [players, teamsData] = await Promise.all([
          leaderboardService.getPlayerLeaderboard(targetSeasonId),
          leaderboardService.getTeamLeaderboard(targetSeasonId)
        ]);
      }
      logLeaderboard('Player/team leaderboards loaded', { durationMs: (performance.now() - leaderboardStart).toFixed(2) });
      
      const potGamesStart = performance.now();
      const [potEntries, weeks] = await Promise.all([
        leaderboardService.getPlayerPotGameEntries(targetSeasonId),
        targetSeasonId ? leaderboardService.getSeasonWeeks(targetSeasonId) : Promise.resolve([] as SeasonWeekOption[])
      ]);
      logLeaderboard('Pot games & weeks loaded', { durationMs: (performance.now() - potGamesStart).toFixed(2) });

      setPlayerLeaderboard(players);
      setTeamLeaderboard(teamsData);
      
      const uniqueTeams = Array.from(
        new Map(
          players
            .filter(p => p.team_id && p.team_name)
            .map(p => [p.team_id, { id: p.team_id, name: p.team_name }])
        ).values()
      ).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setTeams(uniqueTeams);
      
      setPotGameEntries(potEntries);
      setCachedPotGameEntries(potEntries);
      setSeasonWeeks(weeks);
      const nextWeekNumber: number | '' = weeks.length === 0
        ? ''
        : (typeof selectedWeekNumber === 'number' && weeks.some(week => week.week_number === selectedWeekNumber)
            ? selectedWeekNumber
            : weeks[0].week_number);
      setSelectedWeekNumber(nextWeekNumber);
      
      logLeaderboard('Total load time', { durationMs: (performance.now() - startTime).toFixed(2) });
    } catch (err: any) {
      logLeaderboard('Load failed', { durationMs: (performance.now() - startTime).toFixed(2), error: err });
      setError(err.message || 'Failed to load leaderboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [leaderboardService]);

  useEffect(() => {
    const loadWeekEntries = async () => {
      // Only load if we're on the Weekly Scores sub-tab
      if (tabValue !== 1 || potGameSubTab !== 1) {
        return;
      }
      
      if (!selectedSeasonId || selectedSeasonId === '' || selectedWeekNumber === '') {
        setPotGameWeekEntries([]);
        return;
      }

      try {
        if (!cachedPotGameEntries.length) {
          setPotGameWeekEntries([]);
          return;
        }

        // Get match IDs and metadata for this week
        const { data: matchRows } = await supabase
          .from('matches')
          .select('id, date, course')
          .eq('season_id', selectedSeasonId)
          .eq('week_number', selectedWeekNumber as number);

        const matchIds = (matchRows ?? []).map((m: any) => m.id as string);

        if (matchIds.length === 0) {
          setPotGameWeekEntries([]);
          return;
        }

        const matchMetaById = new Map<string, { date: string; course_name: string }>(
          (matchRows ?? []).map((m: any) => [m.id, { date: m.date, course_name: m.course ?? null }])
        );

        // Fetch scores directly from player_matches — both sides of each match
        const { data: pmRows } = await supabase
          .from('player_matches')
          .select('player_id, opponent_id, match_id, gross_score, net_score, opponent_gross_score, opponent_net_score')
          .in('match_id', matchIds);

        const scoreByPlayerId = new Map<string, { match_id: string; gross_score: number | null; net_score: number | null; date: string | null; course_name: string | null }>();
        const absentIds = new Set<string>();
        for (const pm of (pmRows ?? []) as any[]) {
          const meta = matchMetaById.get(pm.match_id);
          const shared = { match_id: pm.match_id, date: meta?.date ?? null, course_name: meta?.course_name ?? null };
          if (pm.player_id) {
            if (pm.gross_score === 0) {
              absentIds.add(pm.player_id);
            } else if (!scoreByPlayerId.has(pm.player_id)) {
              scoreByPlayerId.set(pm.player_id, { ...shared, gross_score: pm.gross_score, net_score: pm.net_score });
            }
          }
          if (pm.opponent_id) {
            if (pm.opponent_gross_score === 0) {
              absentIds.add(pm.opponent_id);
            } else if (!scoreByPlayerId.has(pm.opponent_id)) {
              scoreByPlayerId.set(pm.opponent_id, { ...shared, gross_score: pm.opponent_gross_score, net_score: pm.opponent_net_score });
            }
          }
        }

        const entries = cachedPotGameEntries.filter(p => !absentIds.has(p.player_id)).map(player => {
          const score = scoreByPlayerId.get(player.player_id);
          return {
            match_id: score?.match_id ?? `no-match-${player.player_id}`,
            player_id: player.player_id,
            player_name: player.player_name,
            opponent_id: null,
            opponent_name: null,
            team_name: player.team_name ?? null,
            team_position: player.team_position ?? null,
            week_number: selectedWeekNumber as number,
            week_label: `Week ${selectedWeekNumber}`,
            match_date: score?.date ?? '',
            course_name: score?.course_name ?? null,
            gross_score: score?.gross_score ?? null,
            net_score: score?.net_score ?? null,
            kp_awarded: false,
          };
        });
        
        setPotGameWeekEntries(entries);
      } catch (err: any) {
        logLeaderboard('Failed to load pot game week entries', err);
        setPotGameWeekEntries([]);
        setError(err.message || 'Failed to load pot game week entries');
      }
    };

    loadWeekEntries();
  }, [leaderboardService, selectedSeasonId, selectedWeekNumber, tabValue, potGameSubTab, cachedPotGameEntries]);

  const handleRefreshLeaderboard = async () => {
    setRefreshing(true);
    await leaderboardService.refreshLeaderboardStats();
    await loadData(selectedSeasonId || currentSeason?.id);
    setRefreshing(false);
  };

  const handleSeasonChange = async (seasonId: string) => {
    await loadData(seasonId);
  };

  const handleWeekChange = (event: SelectChangeEvent<string>) => {
    const value = event.target.value;
    if (value === '') {
      setSelectedWeekNumber('');
    } else {
      setSelectedWeekNumber(Number(value));
    }
  };

  const formatDate = (date: string | null) => {
    if (!date) return '-';
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString();
  };

  // --- Memoized Sorting and Filtering ---
  const filteredAndSortedPlayers = useMemo(() => {
    let players = [...playerLeaderboard];

    if (searchQuery) {
      players = players.filter(p => p.player_name.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    if (selectedTeam) {
      players = players.filter(p => p.team_id === selectedTeam);
    }

    if (selectedPosition) {
      const positionNumber = parseInt(selectedPosition);
      players = players.filter(p => p.team_position === positionNumber);
    }

    return players.sort((a, b) => {
      const valA = a[playerSortField] ?? 0;
      const valB = b[playerSortField] ?? 0;
      if (typeof valA === 'string' && typeof valB === 'string') {
        return playerSortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return playerSortDirection === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
    });
  }, [playerLeaderboard, searchQuery, selectedTeam, selectedPosition, playerSortField, playerSortDirection]);

  const sortedTeams = useMemo(() => {
    return [...teamLeaderboard].sort((a, b) => {
      const valA = a[teamSortField] ?? 0;
      const valB = b[teamSortField] ?? 0;
      if (typeof valA === 'string' && typeof valB === 'string') {
        return teamSortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return teamSortDirection === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
    });
  }, [teamLeaderboard, teamSortField, teamSortDirection]);

  const sortedPotGameEntries = useMemo(() => {
    return [...potGameEntries].sort((a, b) => a.player_name.localeCompare(b.player_name));
  }, [potGameEntries]);

  const potGameTeamPositionMap = useMemo(
    () => new Map(cachedPotGameEntries.map(e => [e.player_id, e.team_position ?? null])),
    [cachedPotGameEntries]
  );

  const currentYear = new Date().getFullYear();
  const rookiePlayerIds = useMemo(
    () => new Set(playerLeaderboard.filter(p => p.year_joined === currentYear).map(p => p.player_id)),
    [playerLeaderboard, currentYear]
  );

  const rankedWeekEntries = useMemo(() => {
    const withScores = potGameWeekEntries.filter(e => e.gross_score != null);
    const noScores = potGameWeekEntries.filter(e => e.gross_score == null);

    const grossSorted = [...withScores].sort((a, b) => (a.gross_score ?? 999) - (b.gross_score ?? 999));
    const netSorted = [...withScores].filter(e => e.net_score != null).sort((a, b) => (a.net_score ?? 999) - (b.net_score ?? 999));

    const ranked = grossSorted.map((e, i) => {
      const netIdx = netSorted.findIndex(n => n.player_id === e.player_id);
      return { ...e, gross_position: i + 1, net_position: netIdx >= 0 ? netIdx + 1 : (null as number | null) };
    });
    const unranked = noScores.map(e => ({ ...e, gross_position: null as number | null, net_position: null as number | null }));
    return [...ranked, ...unranked];
  }, [potGameWeekEntries]);

  const displayedWeekEntries = useMemo(() => {
    let sorted = [...rankedWeekEntries];
    if (weekSortBy === 'net') {
      const withNet = sorted.filter(r => r.net_position != null).sort((a, b) => (a.net_position ?? 999) - (b.net_position ?? 999));
      const rest = sorted.filter(r => r.net_position == null);
      sorted = [...withNet, ...rest];
    }
    if (weekSelectedPositions && weekSelectedPositions.size > 0) {
      sorted = sorted.filter(r => {
        const teamPos = potGameTeamPositionMap.get(r.player_id);
        return teamPos != null && weekSelectedPositions.has(teamPos);
      });
    }
    return sorted;
  }, [rankedWeekEntries, weekSortBy, weekSelectedPositions, potGameTeamPositionMap]);

  const isWeekPresetActive = (preset: typeof POSITION_PRESETS[0]) => {
    if (!preset.positions && !weekSelectedPositions) return true;
    if (!preset.positions || !weekSelectedPositions) return false;
    if (preset.positions.size !== weekSelectedPositions.size) return false;
    for (const p of preset.positions) if (!weekSelectedPositions.has(p)) return false;
    return true;
  };

  const toggleWeekPosition = (pos: number) => {
    setWeekSelectedPositions(prev => {
      if (!prev) return new Set([pos]);
      const next = new Set(prev);
      if (next.has(pos)) { next.delete(pos); return next.size === 0 ? null : next; }
      next.add(pos);
      return next;
    });
  };

  // --- Event Handlers ---
  const handlePlayerSort = (field: PlayerSortField) => {
    const isAsc = playerSortField === field && playerSortDirection === 'asc';
    setPlayerSortDirection(isAsc ? 'desc' : 'asc');
    setPlayerSortField(field);
  };

  const handleTeamSort = (field: TeamSortField) => {
    const isAsc = teamSortField === field && teamSortDirection === 'asc';
    setTeamSortDirection(isAsc ? 'desc' : 'asc');
    setTeamSortField(field);
  };

  // --- Render Logic ---
  if (loading) return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="40vh">
      <CircularProgress />
    </Box>
  );
  if (error) return (
    <Box sx={{ p: 3, textAlign: 'center' }}>
      <Typography color="error" gutterBottom>{error}</Typography>
      <Button variant="outlined" onClick={() => loadData(selectedSeasonId || undefined)}>Retry</Button>
    </Box>
  );

  const playerSortableColumns: { id: PlayerSortField; label: string }[] = [
    { id: 'overall_rank', label: 'Rank' },
    { id: 'player_name', label: 'Player' },
    { id: 'total_points', label: 'Total Points' },
  ];

  const teamSortableColumns: { id: TeamSortField; label: string }[] = [
    { id: 'rank', label: 'Rank' },
    { id: 'team_name', label: 'Team' },
    { id: 'total_points', label: 'Total Points' },
  ];

  const showTeamColumns = currentSeason?.season_type !== 'individual';

  return (
    <Box sx={{ width: '100%', p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Leaderboard"
        subtitle="View player and team standings"
      />
      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <FormControl variant="outlined" size="small" sx={{ minWidth: { xs: '100%', sm: 200 } }}>
          <InputLabel>Season</InputLabel>
          <Select value={selectedSeasonId} onChange={e => handleSeasonChange(e.target.value)} label="Season">
            {allSeasons.map(season => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active && '(Active)'}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Tabs 
          value={tabValue} 
          onChange={(_, v) => setTabValue(v)} 
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
        >
          <Tab icon={<PersonIcon />} label="Players" />
          <Tab icon={<PaidIcon />} label="Pot Games" />
          {currentSeason?.season_type !== 'individual' && <Tab icon={<GroupIcon />} label="Teams" />}
        </Tabs>
      </Paper>
      {/* Reset tab to Players if Teams tab disappears (individual season) */}
      {currentSeason?.season_type === 'individual' && tabValue === 2 && (() => { setTabValue(0); return null; })()}

      <TabPanel value={tabValue} index={0}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: { xs: 1, sm: 2 } }}>
          <TextField label="Search Players" variant="outlined" size="small" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} sx={{ flexGrow: 1, minWidth: { xs: '100%', sm: '200px' } }} />
          {currentSeason?.season_type !== 'individual' && (
            <>
              <FormControl variant="outlined" size="small" sx={{ minWidth: { xs: '48%', sm: 200 }, flexGrow: 1 }}>
                <InputLabel>Team</InputLabel>
                <Select value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)} label="Team">
                  <MenuItem value="">All</MenuItem>
                  {teams.map(team => (
                    <MenuItem key={team.id} value={team.id}>
                      {team.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl variant="outlined" size="small" sx={{ minWidth: { xs: '48%', sm: 150 }, flexGrow: 1 }}>
                <InputLabel>Position</InputLabel>
                <Select value={selectedPosition} onChange={e => setSelectedPosition(e.target.value)} label="Position">
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="1">1</MenuItem>
                  <MenuItem value="2">2</MenuItem>
                  <MenuItem value="3">3</MenuItem>
                  <MenuItem value="4">4</MenuItem>
                  <MenuItem value="5">5</MenuItem>
                  <MenuItem value="6">6</MenuItem>
                </Select>
              </FormControl>
            </>
          )}
          <Tooltip title={refreshing ? 'Refreshing leaderboard stats...' : 'Refresh leaderboard stats from matches'}>
            <IconButton onClick={handleRefreshLeaderboard} disabled={refreshing} color="primary">
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {playerSortableColumns.map(column => (
                  <TableCell key={column.id} sortDirection={playerSortField === column.id ? playerSortDirection : false}>
                    <TableSortLabel
                      active={playerSortField === column.id}
                      direction={playerSortField === column.id ? playerSortDirection : 'asc'}
                      onClick={() => handlePlayerSort(column.id)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
                {showTeamColumns && <TableCell>Team</TableCell>}
                {showTeamColumns && <TableCell>Position</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredAndSortedPlayers.map(player => (
                <TableRow key={player.player_id} hover>
                  <TableCell>{player.overall_rank}</TableCell>
                  <TableCell>
                    <PlayerLink
                      playerId={player.player_id}
                      playerName={player.player_name}
                      variant="body2"
                      color="primary"
                      isRookie={player.year_joined === new Date().getFullYear()}
                    />
                  </TableCell>
                  <TableCell>{player.total_points}</TableCell>
                  {showTeamColumns && <TableCell>{player.team_name ?? '-'}</TableCell>}
                  {showTeamColumns && <TableCell>{player.team_position ?? '-'}</TableCell>}
                  {!showTeamColumns && <TableCell>{player.team_position ?? '-'}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        {/* Pot Games Sub-Tabs */}
        <Paper sx={{ borderRadius: 2, overflow: 'hidden', mb: 2 }}>
          <Tabs value={potGameSubTab} onChange={(_, v) => setPotGameSubTab(v)} variant="fullWidth">
            <Tab label="Overview" />
            <Tab label="Weekly Scores" />
          </Tabs>
        </Paper>

        {/* Overview Sub-Tab: Pot Game Participants */}
        <TabPanel value={potGameSubTab} index={0}>
          <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell align="center">Pot Game</TableCell>
                  <TableCell align="center">KP Game</TableCell>
                  <TableCell align="center">Paid</TableCell>
                  <TableCell align="right">Amount Paid ($)</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedPotGameEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center">No players are currently in the pot game.</TableCell>
                  </TableRow>
                ) : (
                  sortedPotGameEntries.map(entry => (
                    <TableRow key={entry.player_id} hover>
                      <TableCell>
                        <PlayerLink
                          playerId={entry.player_id}
                          playerName={entry.player_name}
                          variant="body2"
                          color="primary"
                          isRookie={rookiePlayerIds.has(entry.player_id)}
                        />
                      </TableCell>
                      <TableCell align="center">{entry.in_pot_game ? 'Yes' : 'No'}</TableCell>
                      <TableCell align="center">{entry.in_kp_game ? 'Yes' : 'No'}</TableCell>
                      <TableCell align="center">{entry.has_paid ? 'Yes' : 'No'}</TableCell>
                      <TableCell align="right">{entry.amount_paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* Weekly Scores Sub-Tab */}
        <TabPanel value={potGameSubTab} index={1}>
          {/* Week selector */}
          <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <FormControl variant="outlined" size="small" sx={{ minWidth: { xs: '100%', sm: 180 } }} disabled={seasonWeeks.length === 0}>
              <InputLabel>Week</InputLabel>
              <Select
                value={selectedWeekNumber === '' ? '' : selectedWeekNumber.toString()}
                onChange={handleWeekChange}
                label="Week"
              >
                {seasonWeeks.length === 0 && <MenuItem value="">No weeks available</MenuItem>}
                {seasonWeeks.map(week => (
                  <MenuItem key={week.week_number} value={week.week_number.toString()}>
                    {week.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          {/* Sort + position filter controls */}
          {rankedWeekEntries.some(e => e.gross_position != null) && (
            <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <ToggleButtonGroup
                value={weekSortBy}
                exclusive
                onChange={(_, v) => { if (v) { setWeekSortBy(v); setWeekSelectedPositions(null); } }}
                size="small"
              >
                <ToggleButton value="gross">Sort by Gross</ToggleButton>
                <ToggleButton value="net">Sort by Net</ToggleButton>
              </ToggleButtonGroup>

              <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                <Typography variant="caption" color="text.secondary" sx={{ mr: 0.25 }}>Team Pos:</Typography>
                {POSITION_PRESETS.map(preset => (
                  <Chip
                    key={preset.label}
                    label={preset.label}
                    onClick={() => setWeekSelectedPositions(preset.positions ? new Set(preset.positions) : null)}
                    color={isWeekPresetActive(preset) ? 'primary' : 'default'}
                    variant={isWeekPresetActive(preset) ? 'filled' : 'outlined'}
                    size="small"
                  />
                ))}
                <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                {[1,2,3,4,5,6].map(pos => (
                  <Chip
                    key={pos}
                    label={pos}
                    onClick={() => toggleWeekPosition(pos)}
                    color={weekSelectedPositions?.has(pos) ? 'secondary' : 'default'}
                    variant={weekSelectedPositions?.has(pos) ? 'filled' : 'outlined'}
                    size="small"
                    sx={{ minWidth: 36 }}
                  />
                ))}
              </Box>
            </Box>
          )}

          <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 56 }}>Rank</TableCell>
                  <TableCell sx={{ width: 48 }} align="center">Pos</TableCell>
                  <TableCell>Player</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Date</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Course</TableCell>
                  <TableCell align="right">Gross</TableCell>
                  <TableCell align="right">Net</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {displayedWeekEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      {selectedWeekNumber === '' ? 'Select a week to view scores.' : 'No scores recorded for this week yet.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  displayedWeekEntries.map(entry => {
                    const position = weekSortBy === 'gross' ? entry.gross_position : entry.net_position;
                    const teamPos = potGameTeamPositionMap.get(entry.player_id);
                    const isSelected = weekSelectedPositions ? (teamPos != null && weekSelectedPositions.has(teamPos)) : false;
                    return (
                      <TableRow
                        key={`${entry.match_id}-${entry.player_id}`}
                        hover
                        sx={{ bgcolor: isSelected ? 'action.selected' : undefined }}
                      >
                        <TableCell>
                          {position != null ? (
                            <Chip
                              label={ordinal(position)}
                              size="small"
                              color={position === 1 ? 'warning' : position <= 3 ? 'success' : 'default'}
                              sx={{ minWidth: 44 }}
                            />
                          ) : '—'}
                        </TableCell>
                        <TableCell align="center">
                          <Typography variant="body2" color="text.secondary">{teamPos ?? '—'}</Typography>
                        </TableCell>
                        <TableCell>
                          <PlayerLink
                            playerId={entry.player_id}
                            playerName={entry.player_name}
                            variant="body2"
                            color="primary"
                            isRookie={rookiePlayerIds.has(entry.player_id)}
                          />
                        </TableCell>
                        <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{formatDate(entry.match_date)}</TableCell>
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{entry.course_name ?? 'TBD'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: weekSortBy === 'gross' ? 700 : 400 }}>
                          {entry.gross_score ?? '-'}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: weekSortBy === 'net' ? 700 : 400 }}>
                          {entry.net_score ?? '-'}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
      </TabPanel>

      {currentSeason?.season_type !== 'individual' && (
        <TabPanel value={tabValue} index={2}>
        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {teamSortableColumns.map(column => (
                  <TableCell key={column.id} sortDirection={teamSortField === column.id ? teamSortDirection : false}>
                    <TableSortLabel
                      active={teamSortField === column.id}
                      direction={teamSortField === column.id ? teamSortDirection : 'asc'}
                      onClick={() => handleTeamSort(column.id)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedTeams.map(team => (
                <TableRow key={team.team_id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/teams/${team.team_id}`)}>
                  <TableCell>{team.rank}</TableCell>
                  <TableCell>{team.team_name}</TableCell>
                  <TableCell>{team.total_points}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>
      )}
    </Box>
  );
};

export default Leaderboard;