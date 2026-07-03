import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Grid,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Stack,
  SelectChangeEvent,
  Autocomplete,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Chip,
  Divider
} from '@mui/material';
import { 
  AddCircle as AddIcon, 
  People as PeopleIcon, 
  SportsSoccer as TeamIcon, 
  Delete as DeleteIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAdmin } from '../../contexts/AdminContext';
import { useDebugLogger } from '../../contexts/DebugLoggingContext';
import { TestDataManagementService } from '@saps-golf/core/services/testDataManagementService';
import type { Season } from '@saps-golf/core/types/team';
import AdminHero from './common/AdminHero';

const TestDataTools: React.FC = () => {
  const supabase = useSupabase();
  const { showNotification } = useAdmin();
  const [loading, setLoading] = useState<string>('');
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [teams, setTeams] = useState<any[]>([]);
  const [playerCount, setPlayerCount] = useState(6 as number);
  const [teamCount, setTeamCount] = useState(8 as number);
  const [courseCount, setCourseCount] = useState(3 as number);
  const [weekNumber, setWeekNumber] = useState(1);
  const [operationResult, setOperationResult] = useState<{
    success: boolean;
    message: string;
    details?: string;
  } | null>(null);
  const logger = useDebugLogger('core', 'TestDataTools');

  // Player handicap admin state
  type HandicapCardRow = {
    round_date: string | null;
    course_name: string | null;
    tee_name: string | null;
    gross_total: number | null;
    adjusted_gross_total: number | null;
    differential: number | null;
  };
  type IndexBreakdown = {
    match_index: number | null;
    tournament_index: number | null;
    tournament_source: 'real' | 'historical' | 'none';
    tournament_count: number;
    match_weight: number;
    tournament_weight: number;
    combined_raw: number | null;
    stored_index: number | null;
    season_id: string | null;
    season_name: string | null;
  };
  type TournamentCardRow = {
    row_id: string;
    source: 'real' | 'historical';
    tournament_name: string;
    round_date: string | null;
    course_nickname: string;
    gross_score: number;
    rating: number;
    slope: number;
    differential_9h: number;
    is_used: boolean;
  };
  const [players, setPlayers] = useState<Array<{ id: string; name: string; index: number | null }>>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [handicapCard, setHandicapCard] = useState<HandicapCardRow[] | null>(null);
  const [cardLoading, setCardLoading] = useState<boolean>(false);
  const [indexBreakdown, setIndexBreakdown] = useState<IndexBreakdown | null>(null);
  const [tournamentCard, setTournamentCard] = useState<TournamentCardRow[] | null>(null);

  // Initialize the TestDataManagementService
  const testDataService = new TestDataManagementService(supabase);
  
  // No need for testDataServiceAny anymore since we've properly typed our service

  // Fetch seasons on component mount
  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        const { data, error } = await supabase
          .from('seasons')
          .select('*')
          .order('created_at', { ascending: false });
        
        if (error) throw error;
        if (data) {
          setSeasons(data as Season[]);
          if (data.length > 0) {
            setSelectedSeason(data[0].id);
            fetchTeams(data[0].id);
          }
        }
      } catch (error: any) {
        logger('Error fetching seasons', error);
        showNotification('Failed to load seasons: ' + (error.message || 'Unknown error'), 'error');
      }
    };

    fetchSeasons();
  }, [supabase, showNotification]);

  // Fetch players on mount (admin-wide)
  useEffect(() => {
    const fetchPlayers = async () => {
      try {
        const { data, error } = await supabase
          .from('players')
          .select('id, name, index')
          .order('name', { ascending: true });
        if (error) throw error;
        setPlayers((data as any[])?.map(p => ({ id: p.id, name: p.name, index: p.index })) || []);
      } catch (err: any) {
        logger('Error fetching players', err);
        showNotification('Failed to load players: ' + (err.message || 'Unknown error'), 'error');
      }
    };
    fetchPlayers();
  }, [supabase, showNotification]);

  // Fetch teams when selected season changes
  const fetchTeams = async (seasonId: string) => {
    try {
      const { data, error } = await supabase
        .from('teams')
        .select('*')
        .eq('season_id', seasonId)
        .order('name');
      
      if (error) throw error;
      setTeams(data || []);
      if (data && data.length > 0) {
        setSelectedTeam(data[0].id);
      } else {
        setSelectedTeam('');
      }
    } catch (error: any) {
      logger('Error fetching teams', error);
    }
  };

  const handleRefreshHandicapIndexes = async () => {
    setLoading('refreshIndexes');
    setOperationResult(null);

    try {
      const result = await testDataService.updateAllPlayerIndexes();

      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Updated indexes for ${result.data?.updatedCount || 0} players.`
      });

      if (result.success) {
        showNotification(
          `Refreshed handicap indexes for ${result.data?.updatedCount || 0} players`,
          'success'
        );
      } else {
        showNotification(`Error: ${result.message || 'Failed to refresh indexes'}`, 'error');
      }
    } catch (error: any) {
      logger('Error refreshing handicap indexes', error);
      setOperationResult({
        success: false,
        message: 'Failed to refresh handicap indexes',
        details: error.message || 'An unknown error occurred'
      });
      showNotification(`Error: ${error.message || 'Failed to refresh handicap indexes'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  // Backfills player_index_history with one row per (player, week) for every
  // player rostered in the selected season and every week that has matches
  // (weeks with no matches, e.g. a holiday bye, are skipped automatically).
  // A single server-side RPC call handles the whole season -- re-runnable,
  // upserts on (player_id, season_id, week_number).
  const handleBackfillIndexHistory = async () => {
    if (!selectedSeason) {
      showNotification('Select a season first', 'warning');
      return;
    }
    setLoading('backfillIndexHistory');
    setOperationResult(null);

    try {
      const { data, error } = await (supabase as any).rpc('admin_backfill_player_index_history', {
        p_season_id: selectedSeason,
      });
      if (error) throw error;
      const result = (data || {}) as {
        success?: boolean;
        players?: number;
        weeks?: number;
        rows_written?: number;
        rows_skipped_no_data?: number;
      };

      setOperationResult({
        success: !!result.success,
        message: result.success ? 'Backfilled weekly index history.' : 'Backfill failed.',
        details: `${result.players ?? 0} players × ${result.weeks ?? 0} weeks — ${result.rows_written ?? 0} rows written, ${result.rows_skipped_no_data ?? 0} skipped (no data that week).`,
      });
      showNotification(
        `Backfilled ${result.rows_written ?? 0} weekly rows for ${result.players ?? 0} players (${result.rows_skipped_no_data ?? 0} skipped, no data).`,
        'success'
      );
    } catch (error: any) {
      logger('Error backfilling index history', error);
      showNotification(`Error: ${error.message || 'Failed to backfill index history'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleUpdateSelectedPlayerIndex = async () => {
    if (!selectedPlayerId) {
      showNotification('Select a player first', 'warning');
      return;
    }
    setLoading('updatePlayerIndex');
    try {
      const result = await testDataService.updatePlayerIndexFromGross(selectedPlayerId);
      if (result.success) {
        showNotification(`Updated player index to ${result.data?.index ?? 'N/A'}`, 'success');
        // Update local players state so the Autocomplete label reflects the new HI
        setPlayers(prev => prev.map(p => p.id === selectedPlayerId ? { ...p, index: result.data?.index ?? p.index } : p));
        // Refresh the card after updating
        await handleFetchHandicapCard(false);
      } else {
        showNotification(`Error: ${result.message}`, 'error');
      }
    } catch (err: any) {
      logger('Error updating player index', err);
      showNotification(`Error: ${err?.message || 'Failed to update player index'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleFetchHandicapCard = async (requireSelection: boolean = true) => {
    if (requireSelection && !selectedPlayerId) {
      showNotification('Select a player first', 'warning');
      return;
    }
    if (!selectedPlayerId) return;
    setCardLoading(true);
    try {
      // Fetch match card, index breakdown, and tournament card in parallel
      const [cardResult, breakdownResult, tournamentResult] = await Promise.all([
        testDataService.getPlayerHandicapCard(selectedPlayerId),
        supabase.rpc('get_player_index_breakdown' as any, { p_player_id: selectedPlayerId }),
        supabase.rpc('get_player_tournament_handicap_card' as any, { p_player_id: selectedPlayerId }),
      ]);

      if (cardResult.success) {
        setHandicapCard(cardResult.data || []);
      } else {
        setHandicapCard(null);
        showNotification(`Error: ${cardResult.message}`, 'error');
      }

      if (!breakdownResult.error && breakdownResult.data) {
        setIndexBreakdown(breakdownResult.data as unknown as IndexBreakdown);
      } else {
        setIndexBreakdown(null);
      }

      if (!tournamentResult.error && tournamentResult.data) {
        setTournamentCard(tournamentResult.data as unknown as TournamentCardRow[]);
      } else {
        setTournamentCard(null);
      }
    } catch (err: any) {
      logger('Error fetching handicap card', err);
      setHandicapCard(null);
      setIndexBreakdown(null);
      setTournamentCard(null);
      showNotification(`Error: ${err?.message || 'Failed to fetch handicap card'}`, 'error');
    } finally {
      setCardLoading(false);
    }
  };

  const handlePopulatePlayerMatches = async () => {
    setLoading('populatePlayerMatches');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }

      const result = await testDataService.populatePlayerMatchesForWeek(selectedSeason, weekNumber);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: result.success ? `Populated player matches for week ${weekNumber}` : 'Failed to populate player matches'
      });
      
      if (result.success) {
        showNotification(`Successfully populated player matches for week ${weekNumber}`, 'success');
      } else {
        showNotification(`Error: ${result.message || 'Failed to populate player matches'}`, 'error');
      }
    } catch (error: any) {
      logger('Error populating player matches', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to populate player matches',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to populate player matches'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleTrueUpWeekForTeam = async () => {
    setLoading('trueUpWeekTeam');
    setOperationResult(null);
    try {
      if (!selectedSeason) throw new Error('Please select a season first');
      if (!selectedTeam) throw new Error('Please select a team first');

      const result = await testDataService.trueUpMatchesForWeekAndTeam(
        selectedSeason,
        weekNumber,
        selectedTeam
      );

      setOperationResult({
        success: result.success,
        message: result.message,
        details: result.success
          ? `Trued up ${result.data?.matchesProcessed || 0} matches for week ${weekNumber} and team.`
          : 'Failed to true up matches'
      });

      if (result.success) {
        showNotification(`True Up complete for week ${weekNumber} and selected team`, 'success');
      } else {
        showNotification(`Error: ${result.message || 'Failed to true up matches'}`, 'error');
      }
    } catch (error: any) {
      setOperationResult({
        success: false,
        message: 'Failed to true up matches',
        details: error.message || 'An unknown error occurred'
      });
      showNotification(`Error: ${error.message || 'Failed to true up matches'}`, 'error');
      logger('Error truing up matches', error);
    } finally {
      setLoading('');
    }
  };

  const handleReorderTeamPositions = async () => {
    setLoading('reorderPositions');
    setOperationResult(null);
    
    try {
      if (!selectedTeam) {
        throw new Error('Please select a team first');
      }

      const result = await testDataService.reorderTeamPositions(selectedTeam, selectedSeason);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: result.success ? `Reordered positions for team ${selectedTeam}. ${result.data?.updatedCount || 0} players updated.` : 'Failed to reorder team positions'
      });
      
      if (result.success) {
        showNotification(`Successfully reordered positions for team - refresh page to see changes`, 'success');
      } else {
        showNotification(`Error: ${result.message || 'Failed to reorder team positions'}`, 'error');
      }
    } catch (error: any) {
      logger('Error reordering team positions', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to reorder team positions',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to reorder team positions'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleSeasonChange = (event: SelectChangeEvent) => {
    const newSeasonId = event.target.value as string;
    setSelectedSeason(newSeasonId);
    if (newSeasonId) {
      fetchTeams(newSeasonId);
    } else {
      setTeams([]);
      setSelectedTeam('');
    }
  };

  const handleTeamChange = (event: SelectChangeEvent) => {
    setSelectedTeam(event.target.value as string);
  };

  const handleGenerateTestPlayers = async () => {
    setLoading('generatePlayers');
    setOperationResult(null);
    
    try {
      const result = await testDataService.generateTestPlayers(playerCount);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Generated ${result.data?.length || 0} test players.`
      });
      
      showNotification(`Successfully generated ${result.data?.length || 0} test players`, 'success');
    } catch (error: any) {
      logger('Error generating test players', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to generate test players',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to generate test players'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleGenerateTeamsWithRandomNames = async () => {
    setLoading('generateTeams');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.generateTeamsWithRandomNames(
        selectedSeason,
        teamCount as 2 | 4 | 8 | 12 | 16
      );
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Generated ${result.data?.length || 0} teams with random names.`
      });
      
      showNotification(`Successfully generated ${result.data?.length || 0} teams with random names`, 'success');
      
      // Refresh teams list
      if (selectedSeason) {
        fetchTeams(selectedSeason);
      }
    } catch (error: any) {
      logger('Error generating teams with random names', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to generate teams',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to generate teams'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleAssignPlayersToTeam = async () => {
    setLoading('assignPlayers');
    setOperationResult(null);
    
    try {
      if (!selectedTeam) {
        throw new Error('Please select a team first');
      }
      
      const result = await testDataService.assignPlayersToTeam(
        selectedTeam,
        playerCount
      );
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Assigned ${result.data?.length || 0} players to the team.`
      });
      
      showNotification(`Successfully assigned ${result.data?.length || 0} players to the team`, 'success');
    } catch (error: any) {
      logger('Error assigning players to team', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to assign players',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to assign players'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleSimulateMatchResults = async () => {
    setLoading('simulateMatches');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.simulateMatchWeekResultsForSeason(selectedSeason);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Simulated matches for season. Created ${result.data?.matchesSimulated || 0} matches and ${result.data?.playerMatchesUpdated || 0} player matches.`
      });
      
      showNotification(`Successfully simulated match results for the season`, 'success');
    } catch (error: any) {
      logger('Error simulating match results', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to simulate match results',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to simulate match results'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleRemoveOrphanPlayers = async () => {
    setLoading('removeOrphans');
    setOperationResult(null);
    
    try {
      const result = await testDataService.removeOrphanedData();
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Removed ${result.data?.deletedPlayerSeasonStats || 0} orphan players and ${result.data?.deletedPlayerBaseStats || 0} player statistics from the season.`
      });
      
      showNotification(`Successfully removed orphan players from the season`, 'success');
    } catch (error: any) {
      logger('Error removing orphan players', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to remove orphan players',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to remove orphan players'}`, 'error');
    
      setOperationResult({
        success: false,
        message: 'Failed to populate player matches',
        details: error.message || 'An unknown error occurred'
      });
    }
  };

  const handleReorderAllTeamPositions = async () => {
    setLoading('reorderAllPositions');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.reorderAllTeamPositionsInSeason(selectedSeason);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Updated positions for ${result.data?.playersUpdated || 0} players across ${result.data?.teamsUpdated || 0} teams.`
      });
      
      showNotification(`Successfully reordered all team positions in the season`, 'success');
    } catch (error: any) {
      logger('Error reordering all team positions', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to reorder all team positions',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to reorder all team positions'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  return (
    <Box>
      <AdminHero
        title="Test Data Tools"
        subtitle="Manage test data, refresh handicap indexes, and view player handicap cards"
        theme="green"
      />
      <Box sx={{ mt: 2 }}>
        <Grid container spacing={3}>
        {/* Season and Team Selection */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>Select Season & Team</Typography>
            <Stack spacing={2}>
              <FormControl fullWidth>
                <InputLabel id="season-select-label">Season</InputLabel>
                <Select
                  labelId="season-select-label"
                  id="season-select"
                  value={selectedSeason}
                  label="Season"
                  onChange={handleSeasonChange}
                >
                  {seasons.map((season) => (
                    <MenuItem key={season.id} value={season.id}>
                      {season.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              
              <FormControl fullWidth>
                <InputLabel id="team-select-label">Team</InputLabel>
                <Select
                  labelId="team-select-label"
                  id="team-select"
                  value={selectedTeam}
                  label="Team"
                  onChange={handleTeamChange}
                  disabled={teams.length === 0}
                >
                  {teams.map((team) => (
                    <MenuItem key={team.id} value={team.id}>
                      {team.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
          </Paper>
        </Grid>

        {/* Handicap Index Tools */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Handicap Index Tools</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Recalculate players' handicap indexes from their last 20 9-hole gross scores.
            </Typography>
            <Stack spacing={2} direction="row" alignItems="center">
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'refreshIndexes' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleRefreshHandicapIndexes}
                disabled={!!loading}
                sx={{ typography: 'caption', py: 1 }}
              >
                Refresh Handicap Indexes
              </Button>
            </Stack>
          </Paper>
        </Grid>

        {/* Weekly Index History Backfill — occasional admin tool */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Weekly Index History Backfill</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Calculates and records each rostered player's index as of every week that has
              matches in the season selected above (weeks with no matches are skipped
              automatically). Safe to re-run — upserts per player per week.
            </Typography>
            <Stack spacing={2} direction="row" alignItems="center">
              <Button
                variant="contained"
                color="secondary"
                size="small"
                startIcon={loading === 'backfillIndexHistory' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleBackfillIndexHistory}
                disabled={!!loading || !selectedSeason}
                sx={{ typography: 'caption', py: 1 }}
              >
                Backfill Weekly Index History
              </Button>
            </Stack>
          </Paper>
        </Grid>

        {/* Single Player Handicap Admin */}
        <Grid item xs={12}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Single Player Handicap Admin</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Select a player to recompute index and view the handicap card. Lowest 8 differentials used are highlighted.
            </Typography>
            <Stack spacing={2} direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }}>
              <Autocomplete
                options={players}
                getOptionLabel={(o) => `${o.name}${o.index != null ? ` (HI ${o.index})` : ''}`}
                onChange={(_e, val) => {
                  setSelectedPlayerId(val?.id || '');
                  setHandicapCard(null);
                  setIndexBreakdown(null);
                  setTournamentCard(null);
                }}
                renderInput={(params) => <TextField {...params} label="Player" placeholder="Search players" size="small" />}
                sx={{ minWidth: 280, flex: 1 }}
                isOptionEqualToValue={(o, v) => o.id === v.id}
              />
              <Stack direction="row" spacing={1}>
                <Button
                  variant="contained"
                  color="primary"
                  size="small"
                  onClick={handleUpdateSelectedPlayerIndex}
                  disabled={!!loading || !selectedPlayerId}
                  startIcon={loading === 'updatePlayerIndex' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                  sx={{ typography: 'caption', py: 1 }}
                >
                  Recompute Index
                </Button>
                <Button
                  variant="outlined"
                  color="primary"
                  size="small"
                  onClick={() => handleFetchHandicapCard(true)}
                  disabled={!selectedPlayerId}
                  sx={{ typography: 'caption', py: 1 }}
                >
                  Show Handicap Card
                </Button>
              </Stack>
            </Stack>
            {selectedPlayerId && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                Current HI: {players.find(p => p.id === selectedPlayerId)?.index ?? 'N/A'}
              </Typography>
            )}

            {/* Handicap Card Table */}
            <Box sx={{ mt: 3 }}>
              {cardLoading && (
                <Stack direction="row" spacing={1} alignItems="center">
                  <CircularProgress size={16} />
                  <Typography variant="caption">Loading handicap card…</Typography>
                </Stack>
              )}
              {!cardLoading && handicapCard && (
                <Box>
                  {/* Index Breakdown Summary */}
                  {indexBreakdown && (
                    <Box sx={{ mb: 2, p: 2, bgcolor: 'background.paper', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                      <Typography variant="subtitle2" gutterBottom>Combined Index Breakdown</Typography>
                      <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap>
                        <Box>
                          <Typography variant="caption" color="text.secondary">Match Index</Typography>
                          <Typography variant="body2" fontWeight="bold">
                            {indexBreakdown.match_index != null ? indexBreakdown.match_index.toFixed(1) : 'N/A'}
                            <Typography component="span" variant="caption" color="text.secondary">
                              {' × '}{indexBreakdown.tournament_index != null ? `${(indexBreakdown.match_weight * 100).toFixed(0)}%` : '100%'}
                            </Typography>
                          </Typography>
                        </Box>
                        <Box>
                          <Typography variant="caption" color="text.secondary">
                            Tournament Index
                            {indexBreakdown.tournament_source !== 'none' && (
                              <Chip
                                label={indexBreakdown.tournament_source === 'historical' ? 'Historical' : 'Real'}
                                size="small"
                                color={indexBreakdown.tournament_source === 'historical' ? 'warning' : 'success'}
                                sx={{ ml: 0.5, height: 16, fontSize: '0.65rem' }}
                              />
                            )}
                          </Typography>
                          <Typography variant="body2" fontWeight="bold">
                            {indexBreakdown.tournament_index != null ? indexBreakdown.tournament_index.toFixed(1) : 'N/A'}
                            <Typography component="span" variant="caption" color="text.secondary">
                              {indexBreakdown.tournament_index != null
                                ? ` × ${(indexBreakdown.tournament_weight * 100).toFixed(0)}% (${indexBreakdown.tournament_count} rounds)`
                                : ' (no data)'}
                            </Typography>
                          </Typography>
                        </Box>
                        <Divider orientation="vertical" flexItem />
                        <Box>
                          <Typography variant="caption" color="text.secondary">Combined Raw</Typography>
                          <Typography variant="body2" fontWeight="bold">
                            {indexBreakdown.combined_raw != null ? indexBreakdown.combined_raw.toFixed(1) : 'N/A'}
                          </Typography>
                        </Box>
                        <Box>
                          <Typography variant="caption" color="text.secondary">Stored Index</Typography>
                          <Typography variant="body2" fontWeight="bold" color="primary">
                            {indexBreakdown.stored_index != null ? indexBreakdown.stored_index.toFixed(1) : 'N/A'}
                          </Typography>
                        </Box>
                      </Stack>
                      {indexBreakdown.season_name && (
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                          Season: {indexBreakdown.season_name}
                        </Typography>
                      )}
                    </Box>
                  )}

                  {/* Match Play Rounds */}
                  <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Match Play Rounds (Last 20)</Typography>
                  {/* compute used set */}
                  {(() => {
                    const annotated = handicapCard.map((r, idx) => ({ ...r, _idx: idx }));
                    const valid = annotated.filter(r => r.differential !== null) as Array<HandicapCardRow & { _idx: number; differential: number }>;
                    const sortedByDiff = valid.slice().sort((a, b) => (a.differential! - b.differential!) || (new Date(a.round_date || '1970-01-01').getTime() - new Date(b.round_date || '1970-01-01').getTime()));
                    const usedSet = new Set(sortedByDiff.slice(0, Math.min(8, sortedByDiff.length)).map(r => r._idx));
                    const usedCount = Math.min(8, sortedByDiff.length);
                    return (
                      <>
                        <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                          Highlighted rows are the {usedCount} lowest differentials used to compute the match index.
                        </Typography>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell sx={{ typography: 'caption' }}>Date</TableCell>
                              <TableCell sx={{ typography: 'caption' }}>Course</TableCell>
                              <TableCell sx={{ typography: 'caption' }}>Tee</TableCell>
                              <TableCell sx={{ typography: 'caption' }} align="right">Gross</TableCell>
                              <TableCell sx={{ typography: 'caption' }} align="right">Adj Gross</TableCell>
                              <TableCell sx={{ typography: 'caption' }} align="right">Differential</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {handicapCard.map((row, idx) => {
                              const used = usedSet.has(idx);
                              const bg = used ? 'success.light' : undefined;
                              const opacity = used ? 0.25 : 1;
                              // Check if adjusted gross is different from gross (score was capped)
                              const wasAdjusted = row.gross_total !== null && row.adjusted_gross_total !== null && row.gross_total !== row.adjusted_gross_total;
                              return (
                                <TableRow key={`${row.round_date}-${idx}`} sx={{ backgroundColor: bg, '& td': { opacity } }}>
                                  <TableCell sx={{ typography: 'caption' }}>{row.round_date ? new Date(row.round_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</TableCell>
                                  <TableCell sx={{ typography: 'caption' }}>{row.course_name || ''}</TableCell>
                                  <TableCell sx={{ typography: 'caption' }}>{row.tee_name || ''}</TableCell>
                                  <TableCell sx={{ typography: 'caption' }} align="right">{row.gross_total ?? ''}</TableCell>
                                  <TableCell 
                                    sx={{ 
                                      typography: 'caption',
                                      border: wasAdjusted ? '2px solid orange' : undefined,
                                      fontWeight: wasAdjusted ? 'bold' : undefined
                                    }} 
                                    align="right"
                                  >
                                    {row.adjusted_gross_total ?? ''}
                                  </TableCell>
                                  <TableCell sx={{ typography: 'caption' }} align="right">{row.differential ?? ''}</TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </>
                    );
                  })()}

                  {/* Tournament Rounds */}
                  {tournamentCard && tournamentCard.length > 0 && (
                    <Box sx={{ mt: 3 }}>
                      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                        Tournament Rounds
                        {indexBreakdown?.tournament_source === 'historical' && (
                          <Chip label="Historical Data" size="small" color="warning" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />
                        )}
                        {indexBreakdown?.tournament_source === 'real' && (
                          <Chip label="Real Data" size="small" color="success" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />
                        )}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                        {(() => {
                          const usedCount = tournamentCard.filter(r => r.is_used).length;
                          return `${usedCount} best differential(s) used for tournament index. Highlighted rows are included.`;
                        })()}
                      </Typography>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell sx={{ typography: 'caption' }}>Source</TableCell>
                            <TableCell sx={{ typography: 'caption' }}>Tournament / Course</TableCell>
                            <TableCell sx={{ typography: 'caption' }} align="right">Gross</TableCell>
                            <TableCell sx={{ typography: 'caption' }} align="right">Rating</TableCell>
                            <TableCell sx={{ typography: 'caption' }} align="right">Slope</TableCell>
                            <TableCell sx={{ typography: 'caption' }} align="right">Diff (9h)</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {tournamentCard.map((row, idx) => {
                            const bg = row.is_used ? 'info.light' : undefined;
                            const opacity = row.is_used ? 0.25 : 1;
                            return (
                              <TableRow key={`t-${row.row_id}-${idx}`} sx={{ backgroundColor: bg, '& td': { opacity } }}>
                                <TableCell sx={{ typography: 'caption' }}>
                                  <Chip
                                    label={row.source === 'historical' ? 'Hist' : 'Real'}
                                    size="small"
                                    color={row.source === 'historical' ? 'warning' : 'success'}
                                    sx={{ height: 16, fontSize: '0.6rem' }}
                                  />
                                </TableCell>
                                <TableCell sx={{ typography: 'caption' }}>
                                  {row.source === 'historical' ? row.course_nickname : row.tournament_name}
                                </TableCell>
                                <TableCell sx={{ typography: 'caption' }} align="right">{row.gross_score}</TableCell>
                                <TableCell sx={{ typography: 'caption' }} align="right">{row.rating}</TableCell>
                                <TableCell sx={{ typography: 'caption' }} align="right">{row.slope}</TableCell>
                                <TableCell sx={{ typography: 'caption' }} align="right">{row.differential_9h?.toFixed(2)}</TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </Box>
                  )}
                  {tournamentCard && tournamentCard.length === 0 && (
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        No tournament rounds found for this player in the active season.
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}
            </Box>
          </Paper>
        </Grid>
        
        {/* Generate Players */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Generate Test Players</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Create test players with random names and handicap indices.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <TextField
                label="Number of Players"
                type="number"
                value={playerCount}
                onChange={(e) => setPlayerCount(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 50 }}
                sx={{ width: '150px' }}
              />
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'generatePlayers' ? <CircularProgress size={16} color="inherit" /> : <PeopleIcon fontSize="small" />}
                onClick={handleGenerateTestPlayers}
                disabled={!!loading}
                sx={{ typography: 'caption', py: 1 }}
              >
                Generate Players
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Generate Courses */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Generate Test Courses</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Create test golf courses with default tees and realistic parameters.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <TextField
                label="Number of Courses"
                type="number"
                value={courseCount}
                onChange={(e) => setCourseCount(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 10 }}
                sx={{ width: '150px' }}
              />
            </Stack>
          </Paper>
        </Grid>
        
        {/* Generate Teams */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Generate Teams with Random Names</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Create teams with golf-themed random names for the selected season.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <FormControl sx={{ width: '150px' }}>
                <InputLabel id="team-count-label">Team Count</InputLabel>
                <Select
                  labelId="team-count-label"
                  value={teamCount}
                  label="Team Count"
                  onChange={(e) => setTeamCount(e.target.value as number)}
                >
                  <MenuItem value={2}>2 Teams</MenuItem>
                  <MenuItem value={4}>4 Teams</MenuItem>
                  <MenuItem value={8}>8 Teams</MenuItem>
                  <MenuItem value={12}>12 Teams</MenuItem>
                  <MenuItem value={16}>16 Teams</MenuItem>
                </Select>
              </FormControl>
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'generateTeams' ? <CircularProgress size={16} color="inherit" /> : <TeamIcon fontSize="small" />}
                onClick={handleGenerateTeamsWithRandomNames}
                disabled={!!loading || !selectedSeason}
                sx={{ typography: 'caption', py: 1 }}
              >
                Generate Teams
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Assign Players to Team */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Assign Players to Team</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Assign players to the selected team, sorted by index into positions 1-6.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <TextField
                label="Number of Players"
                type="number"
                value={playerCount}
                onChange={(e) => setPlayerCount(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 12 }}
                sx={{ width: '150px' }}
              />
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'assignPlayers' ? <CircularProgress size={16} color="inherit" /> : <AddIcon fontSize="small" />}
                onClick={handleAssignPlayersToTeam}
                disabled={!!loading || !selectedTeam}
                sx={{ typography: 'caption', py: 1 }}
              >
                Assign Players
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Simulate Match Results */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Simulate Match Results</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Simulate match results for the selected season, including player scores and points.
            </Typography>
            
            <Stack spacing={2}>
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'simulateMatches' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleSimulateMatchResults}
                disabled={!!loading || !selectedSeason}
                fullWidth
                sx={{ typography: 'caption', py: 1 }}
              >
                Simulate Match Results
              </Button>
              
              <Stack direction="row" spacing={2} alignItems="center">
                <TextField
                  label="Week Number"
                  type="number"
                  value={weekNumber}
                  onChange={(e) => setWeekNumber(Math.max(1, parseInt(e.target.value) || 1))}
                  inputProps={{ min: 1 }}
                  size="small"
                  sx={{ width: '120px' }}
                />
                <Button
                  variant="outlined"
                  color="primary"
                  size="small"
                  startIcon={loading === 'populatePlayerMatches' ? <CircularProgress size={16} color="inherit" /> : <PeopleIcon fontSize="small" />}
                  onClick={handlePopulatePlayerMatches}
                  disabled={!!loading || !selectedSeason}
                  fullWidth
                  sx={{ typography: 'caption', py: 1 }}
                >
                  Setup Player Matches
                </Button>
              </Stack>
              <Button
                variant="outlined"
                color="secondary"
                size="small"
                startIcon={loading === 'trueUpWeekTeam' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleTrueUpWeekForTeam}
                disabled={!!loading || !selectedSeason || !selectedTeam}
                fullWidth
                sx={{ typography: 'caption', py: 1 }}
              >
                True Up Week for Team
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Team Position Management */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Team Position Management</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Reorder team positions based on player handicap index (lower index = better position).
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'reorderPositions' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleReorderTeamPositions}
                disabled={!!loading || !selectedTeam}
                sx={{ typography: 'caption', py: 1 }}
              >
                Reorder Selected Team
              </Button>
              
              <Button
                variant="contained"
                color="secondary"
                size="small"
                startIcon={loading === 'reorderAllPositions' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleReorderAllTeamPositions}
                disabled={!!loading || !selectedSeason}
                sx={{ typography: 'caption', py: 1 }}
              >
                Reorder All Teams
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Remove Orphan Players */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Remove Orphan Players</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Remove players that are not assigned to any team in the selected season.
            </Typography>
            
            <Button
              variant="contained"
              color="warning"
              size="small"
              startIcon={loading === 'removeOrphans' ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon fontSize="small" />}
              onClick={handleRemoveOrphanPlayers}
              disabled={!!loading || !selectedSeason}
              fullWidth
              sx={{ typography: 'caption', py: 1 }}
            >
              Remove Orphan Players
            </Button>
          </Paper>
        </Grid>
      </Grid>
      
      {/* Operation Result */}
      {operationResult && (
        <Alert 
          severity={operationResult.success ? "success" : "error"}
          sx={{ mt: 2 }}
        >
          <Typography variant="subtitle2">{operationResult.message}</Typography>
          {operationResult.details && (
            <Typography variant="body2">{operationResult.details}</Typography>
          )}
        </Alert>
      )}
      </Box>
    </Box>
  );
};

export default TestDataTools;
