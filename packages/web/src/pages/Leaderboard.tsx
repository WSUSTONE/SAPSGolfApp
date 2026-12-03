import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { PlayerLink } from '../components/PlayerLink';
import { PlayerAvatar } from '../components/PlayerAvatar';
import NineAndNineStandings from '../components/leaderboard/NineAndNineStandings';
import DivisionBoard from '../components/leaderboard/DivisionBoard';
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
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import LeaderboardIcon from '@mui/icons-material/Leaderboard';
import RefreshIcon from '@mui/icons-material/Refresh';
import PaidIcon from '@mui/icons-material/Paid';
import GolfCourseIcon from '@mui/icons-material/GolfCourse';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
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
  { label: '1 · 2 · 3', positions: new Set([1, 2, 3]) },
  { label: '4 · 5 · 6', positions: new Set([4, 5, 6]) },
];

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

// --- Type Definitions ---
type SortDirection = 'asc' | 'desc';
type PlayerSortField = keyof Pick<PlayerLeaderboardEntry, 'overall_rank' | 'player_name' | 'total_points' | 'team_position'>;
type TeamSortField = keyof Pick<
  TeamLeaderboardEntry,
  | 'rank' | 'team_name' | 'total_points' | 'matches_won' | 'matches_played'
  | 'first_half_rank' | 'first_half_points' | 'first_half_wins' | 'first_half_matches'
  | 'second_half_rank' | 'second_half_points' | 'second_half_wins' | 'second_half_matches'
>;
type SeasonWeekOption = { week_number: number; label: string; match_date: string | null; status?: string | null };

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
  const [seasonWeeks, setSeasonWeeks] = useState<SeasonWeekOption[]>([]);
  const [selectedWeekNumber, setSelectedWeekNumber] = useState<number | ''>('');
  const [potGameWeekEntries, setPotGameWeekEntries] = useState<PlayerPotGameWeekEntry[]>([]);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  // 2027 "9 and 9" seasons show weekly-score standings instead of the classic tables.
  const isNineAndNine = allSeasons.find(s => s.id === selectedSeasonId)?.scoring_version === 'nine_and_nine';
  const logLeaderboard = useDebugLogger('teams', 'LeaderboardPage');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [selectedPosition, setSelectedPosition] = useState<string>('');
  const [playerSortField, setPlayerSortField] = useState<PlayerSortField>('overall_rank');
  const [playerSortDirection, setPlayerSortDirection] = useState<SortDirection>('asc');
  const [teamSortField, setTeamSortField] = useState<TeamSortField>('rank');
  const [teamSortDirection, setTeamSortDirection] = useState<SortDirection>('asc');
  const [cachedPotGameEntries, setCachedPotGameEntries] = useState<PlayerPotGameEntry[]>([]);
  const [weekSelectedPositions, setWeekSelectedPositions] = useState<Set<number> | null>(null);
  const [kpWinners, setKpWinners] = useState<{ player_id: string; player_name: string; hole_number: number }[]>([]);
  const [halfSeasonView, setHalfSeasonView] = useState<'combined' | 'first' | 'second'>('combined');

  // When the user switches between Combined / First / Second Half views,
  // reset the team sort field to that view's rank column so the table is
  // ordered correctly on first render.
  useEffect(() => {
    if (halfSeasonView === 'first') {
      setTeamSortField('first_half_rank');
    } else if (halfSeasonView === 'second') {
      setTeamSortField('second_half_rank');
    } else {
      setTeamSortField('rank');
    }
    setTeamSortDirection('asc');
  }, [halfSeasonView]);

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
      // Only load if we're on the Pot Games tab
      if (tabValue !== 1) {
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
  }, [leaderboardService, selectedSeasonId, selectedWeekNumber, tabValue, cachedPotGameEntries]);

  useEffect(() => {
    if (tabValue !== 1 || !selectedSeasonId || selectedWeekNumber === '') {
      setKpWinners([]);
      return;
    }
    (supabase as any).rpc('get_kp_winners', {
      p_season_id: selectedSeasonId,
      p_week_number: selectedWeekNumber,
    }).then(({ data }: { data: { player_id: string; player_name: string; hole_number: number }[] | null }) => {
      setKpWinners(data ?? []);
    });
  }, [tabValue, selectedSeasonId, selectedWeekNumber, supabase]);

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

    const tieRank = (sorted: typeof grossSorted, idx: number, scoreKey: 'gross_score' | 'net_score') => {
      const score = sorted[idx][scoreKey];
      const firstIdx = sorted.findIndex(s => s[scoreKey] === score);
      return firstIdx + 1;
    };
    const ranked = grossSorted.map((e, i) => {
      const netIdx = netSorted.findIndex(n => n.player_id === e.player_id);
      return { ...e, gross_position: tieRank(grossSorted, i, 'gross_score'), net_position: netIdx >= 0 ? tieRank(netSorted, netIdx, 'net_score') : (null as number | null) };
    });
    const unranked = noScores.map(e => ({ ...e, gross_position: null as number | null, net_position: null as number | null }));
    return [...ranked, ...unranked];
  }, [potGameWeekEntries]);

  const displayedWeekEntries = useMemo(() => {
    let sorted = [...rankedWeekEntries];

    // Apply position filter first
    if (weekSelectedPositions && weekSelectedPositions.size > 0) {
      sorted = sorted.filter(r => {
        const teamPos = potGameTeamPositionMap.get(r.player_id);
        return teamPos != null && weekSelectedPositions.has(teamPos);
      });
    }

    // Re-rank within the filtered set using tie-aware logic
    const rerank = (entries: typeof sorted, scoreKey: 'gross_score' | 'net_score') => {
      const withScore = [...entries]
        .filter(e => e[scoreKey] != null)
        .sort((a, b) => (a[scoreKey] ?? 999) - (b[scoreKey] ?? 999));
      const rankMap = new Map<string, number>();
      withScore.forEach((e) => {
        if (!rankMap.has(e.player_id)) {
          const firstIdx = withScore.findIndex(s => s[scoreKey] === e[scoreKey]);
          rankMap.set(e.player_id, firstIdx + 1);
        }
      });
      return rankMap;
    };

    const grossRankMap = rerank(sorted, 'gross_score');
    const netRankMap = rerank(sorted, 'net_score');

    sorted = sorted.map(e => ({
      ...e,
      gross_position: grossRankMap.get(e.player_id) ?? (e.gross_score != null ? e.gross_position : null),
      net_position: netRankMap.get(e.player_id) ?? (e.net_score != null ? e.net_position : null),
    }));

    return sorted;
  }, [rankedWeekEntries, weekSelectedPositions, potGameTeamPositionMap]);

  const grossWeekLeaderboard = useMemo(() =>
    [...displayedWeekEntries]
      .filter(e => e.gross_score != null)
      .sort((a, b) => (a.gross_position ?? 999) - (b.gross_position ?? 999)),
    [displayedWeekEntries]
  );

  const netWeekLeaderboard = useMemo(() =>
    [...displayedWeekEntries]
      .filter(e => e.net_score != null)
      .sort((a, b) => (a.net_position ?? 999) - (b.net_position ?? 999)),
    [displayedWeekEntries]
  );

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

  const hasSplit = !!currentSeason?.split_week_number;

  const teamAbsenceMap = useMemo(() => {
    const map = new Map<string, { total: number; first: number; second: number }>();
    playerLeaderboard.forEach(p => {
      if (!p.team_id) return;
      const cur = map.get(p.team_id) ?? { total: 0, first: 0, second: 0 };
      map.set(p.team_id, {
        total: cur.total + (p.times_absent ?? 0),
        first: cur.first + (p.first_half_absences ?? 0),
        second: cur.second + (p.second_half_absences ?? 0),
      });
    });
    return map;
  }, [playerLeaderboard]);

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

  // Split season team table columns.
  // Teams don't really "win" matches in this league — show only rank, team name, and total points.
  const getTeamColumns = (view: 'combined' | 'first' | 'second', hasSplit: boolean) => {
    if (!hasSplit || view === 'combined') {
      return [
        { id: 'rank', label: 'Rank' },
        { id: 'team_name', label: 'Team' },
        { id: 'total_points', label: 'Total Points' },
      ];
    }
    if (view === 'first') {
      return [
        { id: 'first_half_rank', label: '1st Half Rank' },
        { id: 'team_name', label: 'Team' },
        { id: 'first_half_points', label: '1st Half Points' },
      ];
    }
    return [
      { id: 'second_half_rank', label: '2nd Half Rank' },
      { id: 'team_name', label: 'Team' },
      { id: 'second_half_points', label: '2nd Half Points' },
    ];
  };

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
          {isNineAndNine && <Tab icon={<LeaderboardIcon />} label="This Week" value={3} />}
        </Tabs>
      </Paper>
      {/* Reset tab to Players if Teams tab disappears (individual season) */}
      {currentSeason?.season_type === 'individual' && tabValue === 2 && (() => { setTabValue(0); return null; })()}
      {/* Reset tab if the This Week tab disappears (classic season selected) */}
      {!isNineAndNine && tabValue === 3 && (() => { setTabValue(0); return null; })()}

      {isNineAndNine && selectedSeasonId && (
        <TabPanel value={tabValue} index={3}>
          <DivisionBoard seasonId={selectedSeasonId} />
        </TabPanel>
      )}

      <TabPanel value={tabValue} index={0}>
      {isNineAndNine && selectedSeasonId ? (
        <NineAndNineStandings seasonId={selectedSeasonId} view="players" />
      ) : (<>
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
                {hasSplit ? (
                  <TableCell>
                    {halfSeasonView === 'combined' && 'Absences'}
                    {halfSeasonView === 'first' && '1st Absent'}
                    {halfSeasonView === 'second' && '2nd Absent'}
                  </TableCell>
                ) : (
                  <TableCell>Absences</TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredAndSortedPlayers.map(player => (
                <TableRow key={player.player_id} hover>
                  <TableCell>{player.overall_rank}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <PlayerAvatar
                        name={player.player_name}
                        photoUrl={player.profile_photo_url}
                      />
                      <PlayerLink
                        playerId={player.player_id}
                        playerName={player.player_name}
                        variant="body2"
                        color="primary"
                        isRookie={player.year_joined === new Date().getFullYear()}
                      />
                    </Box>
                  </TableCell>
                  <TableCell>{player.total_points}</TableCell>
                  {showTeamColumns && <TableCell>{player.team_name ?? '-'}</TableCell>}
                  {showTeamColumns && <TableCell>{player.team_position ?? '-'}</TableCell>}
                  {!showTeamColumns && <TableCell>{player.team_position ?? '-'}</TableCell>}
                  <TableCell>
                    {hasSplit ? (
                      halfSeasonView === 'combined'
                        ? (player.times_absent ?? 0)
                        : halfSeasonView === 'first'
                          ? (player.first_half_absences ?? 0)
                          : (player.second_half_absences ?? 0)
                    ) : (
                      player.times_absent ?? 0
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </>)}
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        {/* Weekly Scores */}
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

          {/* Position filter controls */}
          {rankedWeekEntries.some(e => e.gross_position != null) && (
            <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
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

          {/* KP Winners */}
          {kpWinners.length > 0 && (
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <GolfCourseIcon color="secondary" />
                KP Winners
              </Typography>
              <Divider sx={{ mb: 1.5 }} />
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {kpWinners.map(w => (
                  <Chip
                    key={w.hole_number}
                    label={`Hole ${w.hole_number} — ${w.player_name}`}
                    variant="outlined"
                  />
                ))}
              </Box>
            </Paper>
          )}

          {displayedWeekEntries.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
              {selectedWeekNumber === '' ? 'Select a week to view scores.' : 'No scores recorded for this week yet.'}
            </Typography>
          ) : (
            <Paper sx={{ p: 2 }}>
              {/* Column headers */}
              <Box sx={{ display: 'grid', gridTemplateColumns: '36px 1fr 52px 16px 36px 1fr 52px', gap: 0.5, px: 1, mb: 0.5, alignItems: 'center' }}>
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>#</Typography>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>Low Gross</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>Gross</Typography>
                <Box />
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>#</Typography>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>Low Net</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>Net</Typography>
              </Box>
              <Divider sx={{ mb: 0.5 }} />

              {Array.from({ length: Math.max(grossWeekLeaderboard.length, netWeekLeaderboard.length) }).map((_, i) => {
                const g = grossWeekLeaderboard[i];
                const n = netWeekLeaderboard[i];
                return (
                  <Box
                    key={i}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: '36px 1fr 52px 16px 36px 1fr 52px',
                      gap: 0.5,
                      alignItems: 'center',
                      py: 0.75,
                      px: 1,
                      borderRadius: 1,
                    }}
                  >
                    {/* Gross side */}
                    <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary' }}>
                      {g?.gross_position != null ? ordinal(g.gross_position) : ''}
                    </Typography>
                    <Box>
                      {g && (
                        <PlayerLink
                          playerId={g.player_id}
                          playerName={g.player_name}
                          variant="body2"
                          color="primary"
                          isRookie={rookiePlayerIds.has(g.player_id)}
                        />
                      )}
                    </Box>
                    <Typography variant="body2" fontWeight={700} sx={{ textAlign: 'right' }}>
                      {g?.gross_score ?? ''}
                    </Typography>
                    {/* Center divider */}
                    <Divider orientation="vertical" flexItem sx={{ mx: 'auto' }} />
                    {/* Net side */}
                    <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary' }}>
                      {n?.net_position != null ? ordinal(n.net_position) : ''}
                    </Typography>
                    <Box>
                      {n && (
                        <PlayerLink
                          playerId={n.player_id}
                          playerName={n.player_name}
                          variant="body2"
                          color="primary"
                          isRookie={rookiePlayerIds.has(n.player_id)}
                        />
                      )}
                    </Box>
                    <Typography variant="body2" fontWeight={700} sx={{ textAlign: 'right' }}>
                      {n?.net_score ?? ''}
                    </Typography>
                  </Box>
                );
              })}
            </Paper>
          )}

        </TabPanel>

      {currentSeason?.season_type !== 'individual' && (
        <TabPanel value={tabValue} index={2}>
        {isNineAndNine && selectedSeasonId ? (
          <NineAndNineStandings seasonId={selectedSeasonId} view="teams" />
        ) : (<>
        {/* Split Season Banner — minimal one-liner */}
        {currentSeason?.split_week_number && (() => {
          const split = currentSeason.split_week_number;
          const playedWeeks = seasonWeeks.filter(w => w.status === 'completed' || w.status === 'in_progress');
          const latestPlayedWeek = playedWeeks.length > 0 ? Math.max(...playedWeeks.map(w => w.week_number)) : 0;
          const maxWeek = seasonWeeks.length > 0 ? Math.max(...seasonWeeks.map(w => w.week_number)) : split;
          const phase = latestPlayedWeek >= split ? '2nd Half' : '1st Half';
          const range = latestPlayedWeek >= split
            ? `(${split}-${maxWeek})`
            : `(1-${split - 1})`;
          const statusText = latestPlayedWeek > 0
            ? `${phase} ${range} · Week ${latestPlayedWeek}`
            : `${phase} ${range} · Week ${split === 1 ? split : 1}`;
          return (
            <Paper
              variant="outlined"
              sx={{ mb: 2, px: 2, py: 1, display: 'flex', alignItems: 'center', gap: 1, borderLeft: 4, borderLeftColor: 'primary.main' }}
            >
              <CalendarTodayIcon fontSize="small" color="primary" />
              <Typography variant="body2">
                <Box component="span" sx={{ fontWeight: 600 }}>Split Season</Box>
                <Box component="span" sx={{ mx: 1, color: 'text.secondary' }}>·</Box>
                {statusText}
              </Typography>
            </Paper>
          );
        })()}

        {/* View Toggle for Split Seasons */}
        {currentSeason?.split_week_number && (
          <Box sx={{ mb: 2, display: 'flex', gap: 1 }}>
            <Button 
              variant={halfSeasonView === 'combined' ? 'contained' : 'outlined'}
              size="small"
              onClick={() => setHalfSeasonView('combined')}
            >
              Combined
            </Button>
            <Button 
              variant={halfSeasonView === 'first' ? 'contained' : 'outlined'}
              size="small"
              onClick={() => setHalfSeasonView('first')}
            >
              First Half Only
            </Button>
            <Button 
              variant={halfSeasonView === 'second' ? 'contained' : 'outlined'}
              size="small"
              onClick={() => setHalfSeasonView('second')}
              disabled={!teamLeaderboard.some(t => (t.second_half_matches || 0) > 0)}
            >
              Second Half Only
            </Button>
          </Box>
        )}

        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {getTeamColumns(halfSeasonView, !!currentSeason?.split_week_number).map(column => (
                  <TableCell key={column.id} sortDirection={teamSortField === column.id ? teamSortDirection : false}>
                    <TableSortLabel
                      active={teamSortField === column.id}
                      direction={teamSortField === column.id ? teamSortDirection : 'asc'}
                      onClick={() => handleTeamSort(column.id as TeamSortField)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
                {hasSplit ? (
                  <TableCell>
                    {halfSeasonView === 'combined' && 'Absences'}
                    {halfSeasonView === 'first' && '1st Absent'}
                    {halfSeasonView === 'second' && '2nd Absent'}
                  </TableCell>
                ) : (
                  <TableCell>Absences</TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedTeams.map(team => {
                // Determine which values to show based on view
                const isFirstHalf = halfSeasonView === 'first';
                const isSecondHalf = halfSeasonView === 'second';
                const displayRank = isFirstHalf ? (team.first_half_rank || '-') :
                                   isSecondHalf ? (team.second_half_rank || '-') : team.rank;
                const displayPoints = isFirstHalf ? (team.first_half_points || 0) :
                                     isSecondHalf ? (team.second_half_points || 0) : team.total_points;
                const absences = teamAbsenceMap.get(team.team_id);
                const displayAbsences = isFirstHalf
                  ? (absences?.first ?? 0)
                  : isSecondHalf
                    ? (absences?.second ?? 0)
                    : (absences?.total ?? 0);

                return (
                  <TableRow key={team.team_id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/teams/${team.team_id}`)}>
                    <TableCell>{displayRank}</TableCell>
                    <TableCell>{team.team_name}</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>{displayPoints}</TableCell>
                    <TableCell>{displayAbsences}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        </>)}
      </TabPanel>
      )}
    </Box>
  );
};

export default Leaderboard;