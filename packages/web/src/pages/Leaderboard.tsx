import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { PlayerLink } from '../components/PlayerLink';
import { LeaderboardService } from '@saps-golf/shared';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { Season, PlayerLeaderboardEntry, TeamLeaderboardEntry, PlayerPotGameEntry, PlayerPotGameWeekEntry } from '@saps-golf/shared';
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
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import RefreshIcon from '@mui/icons-material/Refresh';
import HistoryIcon from '@mui/icons-material/History';
import PaidIcon from '@mui/icons-material/Paid';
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

        // Fetch all matches for this week
        const matchesService = serviceFactory.getMatchesService();
        const matchesByWeek = await matchesService.getPlayerMatchesByWeek(selectedSeasonId, selectedWeekNumber);
        const matchData = matchesByWeek.success ? matchesByWeek.data || [] : [];

        // Create a map of player_id -> match data for quick lookup
        const playerMatchMap = new Map<string, any>();
        matchData.forEach((match: any) => {
          // Store match for the main player
          if (match.player_id) {
            playerMatchMap.set(match.player_id, match);
          }
          // Also check if any pot game player is the opponent
          if (match.opponent_id) {
            const opponentMatch = {
              match_id: match.match_id,
              player_id: match.opponent_id,
              player_name: match.opponent_name,
              opponent_id: match.player_id,
              opponent_name: match.player_name,
              date: match.date,
              course_name: match.course_name,
              gross_score: match.opponent_gross_score,
              net_score: match.opponent_net_score,
              week_number: match.week_number,
            };
            playerMatchMap.set(match.opponent_id, opponentMatch);
          }
        });

        // Map all pot game players and add their match data if it exists
        const entries = cachedPotGameEntries.map(player => {
          const match = playerMatchMap.get(player.player_id);
          return {
            match_id: match?.match_id ?? `no-match-${player.player_id}`,
            player_id: player.player_id,
            player_name: player.player_name,
            opponent_id: match?.opponent_id ?? null,
            opponent_name: match?.opponent_name ?? null,
            team_name: player.team_name ?? null,
            week_number: selectedWeekNumber as number,
            week_label: `Week ${selectedWeekNumber}`,
            match_date: match?.date ?? null,
            course_name: match?.course_name ?? null,
            gross_score: match?.gross_score ?? null,
            net_score: match?.net_score ?? null,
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

  const sortedPotGameWeekEntries = useMemo(() => {
    return [...potGameWeekEntries].sort((a, b) => a.player_name.localeCompare(b.player_name));
  }, [potGameWeekEntries]);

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
    { id: 'matches_won', label: 'Wins' },
  ];

  const showTeamColumns = currentSeason?.season_type !== 'individual';

  return (
    <Box sx={{ width: '100%', p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Header */}
      <Box sx={{ 
        display: 'flex', 
        flexDirection: { xs: 'column', sm: 'row' },
        justifyContent: 'space-between', 
        alignItems: { xs: 'flex-start', sm: 'center' }, 
        gap: { xs: 1, sm: 2 },
        mb: 2 
      }}>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
          Leaderboard
        </Typography>
        <Button
          variant="outlined"
          startIcon={<HistoryIcon />}
          onClick={() => navigate('/historical-stats')}
          size="small"
        >
          View Historical Stats
        </Button>
      </Box>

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
                      <TableCell>{entry.player_name}</TableCell>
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

          <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Player</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Date</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Course</TableCell>
                  <TableCell align="right">Gross</TableCell>
                  <TableCell align="right">Net</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedPotGameWeekEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      {selectedWeekNumber === '' ? 'Select a week to view scores.' : 'No scores recorded for this week yet.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  sortedPotGameWeekEntries.map(entry => (
                    <TableRow key={`${entry.match_id}-${entry.player_id}`} hover>
                      <TableCell>{entry.player_name}</TableCell>
                      <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{formatDate(entry.match_date)}</TableCell>
                      <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{entry.course_name ?? 'TBD'}</TableCell>
                      <TableCell align="right">{entry.gross_score ?? '-'}</TableCell>
                      <TableCell align="right">{entry.net_score ?? '-'}</TableCell>
                    </TableRow>
                  ))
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
                  <TableCell>{team.matches_won}</TableCell>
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