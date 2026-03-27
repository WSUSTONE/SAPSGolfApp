import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { useAuth } from '../contexts/AuthContext';
import { Season, PlayerProfile, PlayerSeasonStats } from '@saps-golf/core';
import { ContactInfo } from '../components/ContactInfo';
import {
  Box,
  Typography,
  CircularProgress,
  Card,
  CardContent,
  Paper,
  Avatar,
  Grid,
  Select,
  MenuItem,
  SelectChangeEvent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Divider,
  Alert,
  Chip,
  Stack
} from '@mui/material';
import {
  PersonOutline as PersonIcon,
  KeyboardArrowLeft as BackIcon,
  EmojiEvents as TrophyIcon,
  SportsTennis as GolfIcon,
  Timeline as ChartIcon,
  CalendarToday as CalendarIcon
} from '@mui/icons-material';
import { format } from 'date-fns';
import { parseDateLocal } from '@saps-golf/core';
import { PlayerTeePreferences } from '../components/player/PlayerTeePreferences';

type MatchHistoryRow = {
  match_id: string;
  date: string;
  course_name?: string | null;
  opponent_name?: string | null;
  player_gross_score?: number | null;
  player_net_score?: number | null;
  player_points?: number | null;
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
}

const StatCard = ({ title, value, icon }: StatCardProps) => (
  <Card sx={{ height: '100%' }}>
    <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
        {icon && <Box sx={{ mr: 0.5, color: 'primary.main', fontSize: { xs: 18, sm: 24 } }}>{icon}</Box>}
        <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
          {title}
        </Typography>
      </Box>
      <Typography variant="h5" component="div" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
        {value}
      </Typography>
    </CardContent>
  </Card>
);

const PlayerDetails: React.FC = () => {
  const navigate = useNavigate();
  const { playerId } = useParams<{ playerId: string }>();
  const { player, isAdmin } = useAuth();
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const log = useDebugLogger('core', 'PlayerDetails');
  const playerService = useMemo(() => serviceFactory.getPlayerService(), [serviceFactory]);

  const getYearsInLeague = (yearJoined?: number | null) => {
    if (!yearJoined) return null;
    return Math.max(0, new Date().getFullYear() - yearJoined + 1);
  };

  const resolveJoinYear = (record: any): number | null => {
    if (!record) return null;
    if (record.year_joined != null) return Number(record.year_joined);
    if (record.years_active != null) return new Date().getFullYear() - Number(record.years_active);
    return null;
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

  type MatchPlayCardRow = {
    differential: number | null;
    gross_total: number | null;
    adjusted_gross_total: number | null;
    tee_name: string | null;
    round_date: string | null;
  };
  
  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [indexBreakdown, setIndexBreakdown] = useState<IndexBreakdown | null>(null);
  const [tournamentCard, setTournamentCard] = useState<TournamentCardRow[] | null>(null);
  const [matchPlayCard, setMatchPlayCard] = useState<MatchPlayCardRow[]>([]);
  const [matchPlayExpanded, setMatchPlayExpanded] = useState(false);
  const [tournamentExpanded, setTournamentExpanded] = useState(false);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string | null>(null);
  const [activeSeasonId, setActiveSeasonId] = useState<string | null>(null);
  const [seasonStats, setSeasonStats] = useState<PlayerSeasonStats | null>(null);
  const [currentSeasonStats, setCurrentSeasonStats] = useState<PlayerSeasonStats | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Load player data
  useEffect(() => {
    const loadPlayerData = async () => {
      if (!playerId) {
        setError('Player ID is required');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // Fetch player data using available PlayerRepository methods
        // Note: PlayerRepository is returned by getPlayerService() until PlayerService is implemented
        const [playerProfile, playerSeasons, breakdownResult, tournamentResult, matchPlayResult, activeSeasonRes] = await Promise.all([
          playerService.getPlayerById(playerId),
          [] as Season[], // TODO: Add seasons fetching when method is available
          supabase.rpc('get_player_index_breakdown' as any, { p_player_id: playerId }),
          supabase.rpc('get_player_tournament_handicap_card' as any, { p_player_id: playerId }),
          supabase.rpc('get_player_handicap_card' as any, { p_player_id: playerId }),
          supabase
            .from('seasons')
            .select('id')
            .eq('is_active', true)
            .limit(1)
            .single(),
        ]);
        
        setProfile(playerProfile);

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

        if (!matchPlayResult.error && matchPlayResult.data) {
          setMatchPlayCard(Array.isArray(matchPlayResult.data) ? matchPlayResult.data : []);
        } else {
          setMatchPlayCard([]);
        }
        setSeasons(playerSeasons);
        setActiveSeasonId(activeSeasonRes.data?.id ?? null);
        setSelectedSeason(null);
        setSeasonStats(null);
        setCurrentSeasonStats(null);
        setMatchHistory([]);
      } catch (error: any) {
        log('Error loading player data:', error);
        setError(error.message || 'Failed to load player data');
      } finally {
        setLoading(false);
      }
    };

    loadPlayerData();
  }, [playerId, playerService]);

  // Handle season selection change
  const handleSeasonChange = async (event: SelectChangeEvent) => {
    const newSeasonId = event.target.value;
    setSelectedSeason(newSeasonId);
    
    if (!playerId || !newSeasonId) return;
    
    try {
      setRefreshing(true);
      
      // Fetch season-specific data
      const [stats, matches] = await Promise.all([
        playerService.getPlayerSeasonStats(playerId, newSeasonId),
        playerService.getPlayerMatchHistory(playerId)
      ]);
      
      setSeasonStats(stats);
      setMatchHistory(matches as unknown as MatchHistoryRow[]);
    } catch (error) {
      log('Error loading season data:', error);
    } finally {
      setRefreshing(false);
    }
  };

  // Navigate to match details
  const handleViewMatch = (matchId: string) => {
    navigate(`/matches/${matchId}`);
  };

  // Handle back navigation
  const handleBack = () => {
    navigate(-1);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !profile) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">
          {error || 'Player not found'}
        </Alert>
        <Box sx={{ mt: 2 }}>
          <Button 
            startIcon={<BackIcon />} 
            variant="outlined" 
            onClick={handleBack}
          >
            Go Back
          </Button>
        </Box>
      </Box>
    );
  }

  const stats = seasonStats || currentSeasonStats;
  const canManageTeePreferences = isAdmin || player?.id === profile.id;

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Header with Back Button */}
      <Box sx={{ 
        display: 'flex', 
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'center' }, 
        gap: { xs: 1, sm: 2 },
        mb: { xs: 2, sm: 3 } 
      }}>
        <Button 
          startIcon={<BackIcon />} 
          variant="outlined" 
          onClick={handleBack}
          size="small"
        >
          Back
        </Button>
        <Typography variant="h5" component="h1" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
          Player Details
        </Typography>
      </Box>

      {/* Player Profile Card */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' }, mb: 2, gap: { xs: 1, sm: 0 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', width: { xs: '100%', sm: 'auto' } }}>
            <Avatar sx={{ width: { xs: 48, sm: 64 }, height: { xs: 48, sm: 64 }, mr: 2, bgcolor: 'primary.main' }}>
              <PersonIcon sx={{ fontSize: { xs: 28, sm: 36 } }} />
            </Avatar>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h5" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>{profile.name}</Typography>
              <Box sx={{ mt: 0.5 }}>
                <ContactInfo 
                  email={profile.email}
                  phone={profile.phone}
                  variant="body2"
                  showIcons={true}
                  direction="column"
                  spacing={0.25}
                />
              </Box>
            </Box>
            <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
              <Chip 
                label={profile.is_active ? 'Active' : 'Inactive'} 
                color={profile.is_active ? 'success' : 'default'} 
                size="small"
              />
            </Box>
          </Box>
          <Box sx={{ ml: 'auto', display: { xs: 'none', sm: 'block' } }}>
            <Chip 
              label={profile.is_active ? 'Active' : 'Inactive'} 
              color={profile.is_active ? 'success' : 'default'} 
              size="small"
            />
          </Box>
        </Box>
        
        <Divider sx={{ my: 2 }} />
        
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Index</Typography>
            <Typography variant="body1">{profile.index?.toFixed(1) || 'N/A'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Years in League</Typography>
            <Typography variant="body1">{getYearsInLeague(resolveJoinYear(profile as any)) ?? 'N/A'}</Typography>
          </Grid>
          {profile.date_of_birth && (
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">Date of Birth</Typography>
              <Typography variant="body1">
                {format(parseDateLocal(profile.date_of_birth)!, 'MMMM d, yyyy')}
              </Typography>
            </Grid>
          )}
        </Grid>
      </Paper>

      {/* Tee Preferences */}
      {canManageTeePreferences && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          {activeSeasonId ? (
            <PlayerTeePreferences
              playerId={profile.id}
              seasonId={activeSeasonId}
              isAdminView={isAdmin}
              onPreferenceUpdated={() => {
                log('Tee preference updated from player details');
              }}
            />
          ) : (
            <Alert severity="warning">
              No active season found. Tee preferences require an active season.
            </Alert>
          )}
        </Paper>
      )}

      {/* Index Breakdown */}
      {indexBreakdown && (indexBreakdown.match_index != null || indexBreakdown.tournament_index != null) && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Typography variant="subtitle1" gutterBottom sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>Index Breakdown</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 3 }} flexWrap="wrap" useFlexGap>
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
                    label={indexBreakdown.tournament_source === 'historical' ? 'Historical' : 'Live'}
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
            <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
            <Box>
              <Typography variant="caption" color="text.secondary">Combined Index</Typography>
              <Typography variant="body2" fontWeight="bold" color="primary">
                {indexBreakdown.stored_index != null ? indexBreakdown.stored_index.toFixed(1) : 'N/A'}
              </Typography>
            </Box>
          </Stack>

          {/* Match Play Rounds (collapsible) */}
          {matchPlayCard.length > 0 && (
            <Box sx={{ mt: 2, borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
              <Box
                onClick={() => setMatchPlayExpanded(!matchPlayExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  mb: matchPlayExpanded ? 1 : 0,
                  '&:hover': { backgroundColor: 'action.hover' },
                  px: 1,
                  py: 0.5,
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Match Play Rounds
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {matchPlayExpanded ? '▲' : '▼'}
                </Typography>
              </Box>

              {!matchPlayExpanded && (
                <Typography variant="caption" color="text.secondary">
                  {matchPlayCard.length} round{matchPlayCard.length !== 1 ? 's' : ''} · Click to expand
                </Typography>
              )}

              {matchPlayExpanded && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                    Best 8 differentials highlighted. Orange border = adjusted score.
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                      gap: 1,
                    }}
                  >
                    {matchPlayCard.slice(0, 20).concat(Array.from({ length: Math.max(0, 20 - matchPlayCard.length) }, () => ({ differential: null, gross_total: null, adjusted_gross_total: null, tee_name: null, round_date: null }))).map((row, idx) => {
                      const isEmpty = row.differential == null;
                      const diffs = matchPlayCard
                        .map((r, i) => ({ i, d: r?.differential ?? Number.POSITIVE_INFINITY }))
                        .sort((a, b) => a.d - b.d)
                        .slice(0, 8)
                        .map((x) => x.i);
                      const isUsed = !isEmpty && diffs.includes(idx);
                      const wasAdjusted = !isEmpty && row.gross_total != null && row.adjusted_gross_total != null && row.gross_total !== row.adjusted_gross_total;

                      return (
                        <Box
                          key={idx}
                          sx={{
                            border: '1px solid',
                            borderColor: wasAdjusted ? 'warning.main' : 'divider',
                            borderRadius: 1,
                            p: 0.75,
                            textAlign: 'center',
                            backgroundColor: isEmpty ? 'grey.100' : isUsed ? 'success.light' : 'background.paper',
                            minHeight: 80,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                          }}
                        >
                          {isEmpty ? (
                            <Typography variant="caption" color="text.disabled">—</Typography>
                          ) : (
                            <>
                              <Typography variant="body2" fontWeight="bold" color={isUsed ? 'success.dark' : 'text.primary'}>
                                {row.differential?.toFixed(1)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {row.gross_total ? `G${row.gross_total}` : ''}
                              </Typography>
                              {wasAdjusted && (
                                <Typography variant="caption" color="warning.main" noWrap>
                                  A{row.adjusted_gross_total}
                                </Typography>
                              )}
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {row.tee_name || ''}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                                {row.round_date ? format(parseDateLocal(row.round_date)!, 'M/d/yy') : ''}
                              </Typography>
                            </>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              )}
            </Box>
          )}

          {/* Tournament Rounds Table (collapsible) */}
          {tournamentCard && tournamentCard.length > 0 && (
            <Box sx={{ mt: 2, borderTop: '1px solid', borderColor: 'divider', pt: 2 }}>
              <Box
                onClick={() => setTournamentExpanded(!tournamentExpanded)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  mb: tournamentExpanded ? 1 : 0,
                  '&:hover': { backgroundColor: 'action.hover' },
                  px: 1,
                  py: 0.5,
                  borderRadius: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Tournament Rounds
                  {indexBreakdown.tournament_source === 'historical' && (
                    <Chip label="Historical" size="small" color="warning" sx={{ ml: 1, height: 18, fontSize: '0.65rem' }} />
                  )}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {tournamentExpanded ? '▲' : '▼'}
                </Typography>
              </Box>

              {!tournamentExpanded && (
                <Typography variant="caption" color="text.secondary">
                  {tournamentCard.length} round{tournamentCard.length !== 1 ? 's' : ''} · Click to expand
                </Typography>
              )}

              {tournamentExpanded && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                    Best 8 differentials highlighted. {indexBreakdown.tournament_source === 'historical' ? 'Historical rounds shown in chronological order.' : ''}
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))',
                      gap: 1,
                    }}
                  >
                    {tournamentCard.map((row, idx) => (
                      <Box
                        key={`t-${row.row_id}-${idx}`}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          p: 0.75,
                          textAlign: 'center',
                          backgroundColor: row.is_used ? 'success.light' : 'background.paper',
                          minHeight: 80,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                        }}
                      >
                        <Typography variant="body2" fontWeight="bold" color={row.is_used ? 'success.dark' : 'text.primary'}>
                          {row.differential_9h?.toFixed(1)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          G{row.gross_score}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {row.rating}/{row.slope}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                          {row.source === 'historical' ? row.course_nickname : row.tournament_name?.substring(0, 10)}
                        </Typography>
                        {row.round_date && row.source !== 'historical' && (
                          <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: '0.65rem' }}>
                            {format(new Date(row.round_date), 'M/d/yy')}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          )}
        </Paper>
      )}

      {/* Season Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>Season:</Typography>
          <Select
            value={selectedSeason || ''}
            onChange={handleSeasonChange}
            size="small"
            sx={{ minWidth: { xs: 150, sm: 200 } }}
            disabled={refreshing || seasons.length === 0}
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active && '(Active)'}
              </MenuItem>
            ))}
          </Select>
          {refreshing && <CircularProgress size={20} sx={{ ml: 1 }} />}
        </Box>
      </Paper>

      {/* Season Stats */}
      {stats ? (
        <>
          <Typography variant="h6" sx={{ mb: { xs: 1, sm: 2 }, fontSize: { xs: '1rem', sm: '1.25rem' } }}>Statistics</Typography>
          <Grid container spacing={{ xs: 1, sm: 2 }} sx={{ mb: { xs: 2, sm: 3 } }}>
            <Grid item xs={6} sm={3}>
              <StatCard title="Total Points" value={stats.total_points.toFixed(1)} icon={<TrophyIcon />} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard title="Matches Played" value={stats.matches_played} icon={<CalendarIcon />} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard title="Avg Points/Match" value={stats.average_points.toFixed(2)} icon={<ChartIcon />} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard title="Rank" value={`#${stats.position}`} icon={<TrophyIcon />} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <StatCard title="Avg Gross Score" value={stats.average_gross_score.toFixed(1)} icon={<GolfIcon />} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <StatCard title="Avg Net Score" value={stats.average_net_score.toFixed(1)} icon={<GolfIcon />} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <StatCard 
                title="Low Net Score" 
                value={stats.low_net_score?.toFixed(1) || 'N/A'} 
                icon={<GolfIcon />} 
              />
            </Grid>
          </Grid>
        </>
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          No statistics available for the selected season
        </Alert>
      )}

      {/* Match History */}
      <Typography variant="h6" sx={{ mb: { xs: 1, sm: 2 }, fontSize: { xs: '1rem', sm: '1.25rem' } }}>Match History</Typography>
      {matchHistory.length > 0 ? (
        <TableContainer component={Paper} sx={{ mb: { xs: 2, sm: 3 }, overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Course</TableCell>
                <TableCell>Opponent</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Gross</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Net</TableCell>
                <TableCell align="right">Pts</TableCell>
                <TableCell align="right"></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {matchHistory.map((match) => (
                <TableRow key={match.match_id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {format(parseDateLocal(match.date)!, 'MMM d')}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{match.course_name}</TableCell>
                  <TableCell>{match.opponent_name}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.player_gross_score}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.player_net_score}</TableCell>
                  <TableCell align="right">{match.player_points}</TableCell>
                  <TableCell align="right">
                    <Button 
                      size="small" 
                      onClick={() => handleViewMatch(match.match_id)}
                      variant="text"
                    >
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          No match history available for the selected season
        </Alert>
      )}
    </Box>
  );
};

export default PlayerDetails;
