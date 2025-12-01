import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Grid,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Snackbar,
  Alert,
  CircularProgress,
  Chip,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  SportsGolf as GolfIcon,
  Lock as LockIcon,
  CloudOff as CloudOffIcon,
  CloudDone as CloudDoneIcon,
  CheckCircle as CheckCircleIcon,
  HourglassEmpty as HourglassEmptyIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { cacheScores, isOnline, onConnectivityChange, markAsSynced, markSyncFailed, getPendingCount } from '../../services/scoreCache';
import { useAuth } from '../../contexts/AuthContext';
import {
  Tournament,
  TournamentSessionMatch,
  TournamentSessionMatchMetadata,
  TournamentSessionMatchPlayerMetadata,
  TournamentDaySchedule,
  ServiceFactory,
  CourseHole,
  getHandicapFormatFromMatchFormat,
  getMatchFormatLabel,
} from '@saps-golf/shared';

interface PlayerHoleScores {
  [holeNumber: number]: number | null;
}

interface MatchPlayerScore {
  tournamentPlayerId: string;
  playerId: string;
  playerName: string;
  teamSide: 'home' | 'away';
  handicap: number | null;
  adjustedHandicap: number | null;
  teeId: string | null;
  teeName: string | null;
  holeScores: PlayerHoleScores;
  grossTotal: number | null;
  netTotal: number | null;
}

interface TeeHoleData {
  hole_number: number;
  par: number;
  yardage: number;
  stroke_index: number;
}

interface TeeInfo {
  id: string;
  name: string;
  slope: number;
  rating: number;
  holes: TeeHoleData[];
  totalYardage: number;
}

const SessionMatchScorecard: React.FC = () => {
  const { tournamentId, sessionMatchId } = useParams<{
    tournamentId: string;
    sessionMatchId: string;
  }>();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const { player: currentPlayer, isAdmin, adminModeEnabled } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [sessionMatch, setSessionMatch] = useState<TournamentSessionMatch | null>(null);
  const [daySchedule, setDaySchedule] = useState<TournamentDaySchedule | null>(null);
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [teeData, setTeeData] = useState<Record<string, TeeInfo>>({});
  const [playerScores, setPlayerScores] = useState<MatchPlayerScore[]>([]);
  // Shamble drive tracking: { [holeNumber]: playerId } - whose drive was used per team
  const [homeShambleDrives, setHomeShambleDrives] = useState<Record<number, string | null>>({});
  const [awayShambleDrives, setAwayShambleDrives] = useState<Record<number, string | null>>({});
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'info';
  }>({ open: false, message: '', severity: 'info' });
  const [online, setOnline] = useState(isOnline());
  const [pendingSync, setPendingSync] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedScores, setLastSavedScores] = useState<string>('');
  const [matchResult, setMatchResult] = useState<any>(null);
  const [confirming, setConfirming] = useState(false);
  const [playerNameLookup, setPlayerNameLookup] = useState<Record<string, string>>({});
  const playerNameLookupRef = useRef<Record<string, string>>({});
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; team: 'home' | 'away' | null }>({
    open: false,
    team: null
  });
  const [teamColors, setTeamColors] = useState<{ home: string; away: string }>({
    home: '#1976d2', // Default blue
    away: '#9c27b0', // Default purple
  });
  const homeColor = teamColors.home || '#1976d2';
  const awayColor = teamColors.away || '#9c27b0';

  useEffect(() => {
    playerNameLookupRef.current = playerNameLookup;
  }, [playerNameLookup]);

  // Track online/offline status
  useEffect(() => {
    const unsubscribe = onConnectivityChange((isOnlineNow) => {
      setOnline(isOnlineNow);
      if (isOnlineNow) {
        // Could trigger sync of pending scores here
        getPendingCount().then(setPendingSync);
      }
    });
    // Initial pending count
    getPendingCount().then(setPendingSync);
    return unsubscribe;
  }, []);

  // Warn user before leaving with unsaved changes (browser close/refresh)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Check if scores or drives have changed from last saved state
  useEffect(() => {
    if (!playerScores.length || !lastSavedScores) return;
    const currentState = JSON.stringify({
      scores: playerScores.map(p => p.holeScores),
      homeDrives: homeShambleDrives,
      awayDrives: awayShambleDrives,
    });
    setIsDirty(currentState !== lastSavedScores);
  }, [playerScores, homeShambleDrives, awayShambleDrives, lastSavedScores]);

  const serviceFactory = useMemo(() => ServiceFactory.create(supabase), [supabase]);

  const metadata = useMemo(() => {
    return (sessionMatch?.metadata || {}) as TournamentSessionMatchMetadata;
  }, [sessionMatch?.metadata]);

  // Check if current user can edit scores (admin mode enabled or player in the match)
  const canEdit = useMemo(() => {
    const currentPlayerId = currentPlayer?.id;

    // Admin override requires explicit toggle
    if (isAdmin && adminModeEnabled) return true;

    if (!currentPlayerId) return false;

    const matchPlayerIds = playerScores.map(ps => ps.playerId).filter(Boolean);
    if (matchPlayerIds.includes(currentPlayerId)) return true;

    const metadataPlayerIds = [
      ...((metadata.home_players ?? []).map((p) => p.player_id).filter(Boolean) as string[]),
      ...((metadata.away_players ?? []).map((p) => p.player_id).filter(Boolean) as string[]),
    ];

    return metadataPlayerIds.includes(currentPlayerId);
  }, [isAdmin, adminModeEnabled, currentPlayer?.id, playerScores, metadata.home_players, metadata.away_players]);

  const mergePlayerNames = useCallback((entries: Record<string, string>) => {
    setPlayerNameLookup((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [id, name] of Object.entries(entries)) {
        if (id && !next[id]) {
          next[id] = name;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const fetchPlayerNames = useCallback(async (playerIds: Array<string | null | undefined>) => {
    if (!playerIds?.length) return;
    const currentLookup = playerNameLookupRef.current;
    const missing = playerIds.filter((id): id is string => typeof id === 'string' && !currentLookup[id]);
    if (!missing.length) return;

    const { data, error } = await supabase
      .from('players')
      .select('id, name')
      .in('id', missing);

    if (error) {
      console.error('Failed to fetch confirmer names:', error);
      return;
    }

    if (data) {
      const newEntries: Record<string, string> = {};
      data.forEach((row: { id: string; name: string }) => {
        if (row.id && row.name) {
          newEntries[row.id] = row.name;
        }
      });
      if (Object.keys(newEntries).length) {
        mergePlayerNames(newEntries);
      }
    }
  }, [supabase, mergePlayerNames]);

  const refreshMatchResult = useCallback(async () => {
    if (!sessionMatchId) return;
    const { data: resultData } = await (supabase as any)
      .from('tournament_match_results')
      .select('*')
      .eq('session_match_id', sessionMatchId)
      .maybeSingle();
    if (resultData) {
      await fetchPlayerNames([resultData.home_confirmed_by, resultData.away_confirmed_by]);
      setMatchResult(resultData);
    } else {
      setMatchResult(null);
    }
  }, [sessionMatchId, supabase, fetchPlayerNames]);

  // Load tournament and session match data
  useEffect(() => {
    const fetchData = async () => {
      if (!tournamentId || !sessionMatchId) return;

      setLoading(true);
      try {
        // Fetch tournament
        const { data: tournamentData, error: tournamentError } = await supabase
          .from('tournaments')
          .select('*')
          .eq('id', tournamentId)
          .single();
        if (tournamentError || !tournamentData) throw new Error('Tournament not found');
        setTournament(tournamentData as Tournament);

        // Fetch session match
        const { data: matchData, error: matchError } = await supabase
          .from('tournament_session_matches')
          .select('*')
          .eq('id', sessionMatchId)
          .single();

        if (matchError || !matchData) throw new Error('Session match not found');
        setSessionMatch(matchData as TournamentSessionMatch);

        // Fetch team colors using RPC
        const { data: teamColorsData, error: teamColorsError } = await supabase.rpc('get_session_match_team_colors', {
          p_session_match_id: sessionMatchId
        });
        
        console.log('Team colors RPC response:', { teamColorsData, teamColorsError });
        
        if (teamColorsData && teamColorsData.length > 0) {
          console.log('Setting team colors:', {
            home: teamColorsData[0].home_team_color,
            away: teamColorsData[0].away_team_color,
          });
          setTeamColors({
            home: teamColorsData[0].home_team_color || '#1976d2',
            away: teamColorsData[0].away_team_color || '#9c27b0',
          });
        }

        // Fetch day schedule for context (include course info)
        const { data: dayData } = await supabase
          .from('tournament_days')
          .select('*, sessions:tournament_sessions(*), course:courses(*)')
          .eq('id', matchData.tournament_day_id)
          .single();

        if (dayData) {
          setDaySchedule(dayData as TournamentDaySchedule);
        }

        // Fetch match result for confirmation status (may not exist yet)
        await refreshMatchResult();

        // Initialize player scores from metadata
        const metadata = (matchData.metadata || {}) as TournamentSessionMatchMetadata;
        const homePlayers: TournamentSessionMatchPlayerMetadata[] = metadata.home_players || [];
        const awayPlayers: TournamentSessionMatchPlayerMetadata[] = metadata.away_players || [];
        const allMatchPlayers: TournamentSessionMatchPlayerMetadata[] = [...homePlayers, ...awayPlayers];

        // Determine format multiplier for adjusted index
        const matchFormat = matchData.match_format || '';
        const multiplier = (() => {
          switch (matchFormat) {
            case 'shamble': return 0.75;
            case 'best_ball': return 0.85;
            case 'scramble': return 0.35;
            default: return 1.0;
          }
        })();

        // Helper to compute adjusted index (raw × multiplier)
        // Keep full precision for course handicap calculation (matches projections)
        const getAdjustedIndex = (rawIndex: number | null): number | null => {
          if (rawIndex === null) return null;
          return rawIndex * multiplier;
        };

        // Determine primary tee for displaying course par (use first assigned tee)
        const playerTeeIds = allMatchPlayers
          .map((p) => p.tee_id)
          .filter(Boolean) as string[];
        const primaryTeeId = playerTeeIds[0] || null;
        const courseId = matchData.course_id || dayData?.course_id;

        if (primaryTeeId) {
          const { data: teeHolesData } = await supabase
            .from('course_data')
            .select('*')
            .eq('tee_id', primaryTeeId)
            .order('hole_number');
          if (teeHolesData && teeHolesData.length > 0) {
            setCourseHoles(teeHolesData as CourseHole[]);
          } else if (courseId) {
            const { data: holesData } = await supabase
              .from('course_data')
              .select('*')
              .eq('course_id', courseId)
              .order('hole_number');
            if (holesData) {
              const uniqueHoles: CourseHole[] = [];
              const seenHoles = new Set<number>();
              for (const hole of holesData as CourseHole[]) {
                if (!seenHoles.has(hole.hole_number)) {
                  seenHoles.add(hole.hole_number);
                  uniqueHoles.push(hole);
                }
              }
              setCourseHoles(uniqueHoles);
            }
          }
        } else if (courseId) {
          const { data: holesData } = await supabase
            .from('course_data')
            .select('*')
            .eq('course_id', courseId)
            .order('hole_number');
          if (holesData) {
            const uniqueHoles: CourseHole[] = [];
            const seenHoles = new Set<number>();
            for (const hole of holesData as CourseHole[]) {
              if (!seenHoles.has(hole.hole_number)) {
                seenHoles.add(hole.hole_number);
                uniqueHoles.push(hole);
              }
            }
            setCourseHoles(uniqueHoles);
          }
        }

        // Fetch player names from players table
        const allPlayerIds = allMatchPlayers
          .map(p => p.player_id)
          .filter(Boolean) as string[];
        
        // Get tournament_player_ids to fetch tournament-specific indexes
        const allTournamentPlayerIds = allMatchPlayers
          .map(p => p.tournament_player_id)
          .filter(Boolean) as string[];
        
        let playerNamesMap: Record<string, string> = {};
        let playerRawIndexMap: Record<string, number> = {};  // Tournament handicap index (18-hole snapshot)
        
        // Fetch player names
        if (allPlayerIds.length > 0) {
          const { data: playersData } = await supabase
            .from('players')
            .select('id, name')
            .in('id', allPlayerIds);
          
          if (playersData) {
            for (const p of playersData) {
              playerNamesMap[p.id] = p.name;
            }
          }
        }
        
        // Fetch tournament-specific handicap indexes from tournament_players
        // This is the 18-hole index snapshot taken at tournament registration
        if (allTournamentPlayerIds.length > 0) {
          const { data: tournamentPlayersData } = await supabase
            .from('tournament_players')
            .select('id, player_id, index_override')
            .in('id', allTournamentPlayerIds);
          
          if (tournamentPlayersData) {
            for (const tp of tournamentPlayersData) {
              if (tp.index_override != null && tp.player_id) {
                playerRawIndexMap[tp.player_id] = Number(tp.index_override);
              }
            }
          }
        }

        // Load existing hole scores from database
        // Note: Using 'as any' because new tables aren't in generated types yet
        const { data: existingHoleScores } = await (supabase as any)
          .from('tournament_hole_scores')
          .select('*')
          .eq('session_match_id', sessionMatchId);

        // Load existing player match scores
        const { data: existingPlayerScores } = await (supabase as any)
          .from('tournament_player_match_scores')
          .select('*')
          .eq('session_match_id', sessionMatchId);

        // Build a map of existing scores by player_id
        const holeScoresByPlayer: Record<string, PlayerHoleScores> = {};
        const playerTotalsByPlayer: Record<string, { gross: number | null; net: number | null }> = {};

        interface HoleScoreRow {
          player_id: string;
          hole_number: number;
          gross_score: number | null;
        }
        interface PlayerScoreRow {
          player_id: string;
          gross_total: number | null;
          net_total: number | null;
        }

        if (existingHoleScores) {
          for (const hs of existingHoleScores as HoleScoreRow[]) {
            if (!holeScoresByPlayer[hs.player_id]) {
              holeScoresByPlayer[hs.player_id] = {};
            }
            holeScoresByPlayer[hs.player_id][hs.hole_number] = hs.gross_score;
          }
        }

        if (existingPlayerScores) {
          for (const ps of existingPlayerScores as PlayerScoreRow[]) {
            playerTotalsByPlayer[ps.player_id] = {
              gross: ps.gross_total,
              net: ps.net_total,
            };
          }
        }

        // Collect unique tee IDs and names from all players
        const allPlayers = [...homePlayers, ...awayPlayers];
        const uniqueTeeIds = [...new Set(allPlayers.map(p => p.tee_id).filter(Boolean))] as string[];
        

        // Fetch tee-specific hole data for each tee
        const teeDataMap: Record<string, TeeInfo> = {};
        if (uniqueTeeIds.length > 0) {
          // Fetch hole data by tee_id (tees are already course-specific)
          const { data: teeHolesData } = await supabase
            .from('course_data')
            .select('*')
            .in('tee_id', uniqueTeeIds)
            .order('hole_number');

          // Fetch tee data via RPC (bypasses RLS) using course ID
          const { data: teesData, error: teesError } = courseId
            ? await supabase.rpc('get_tees_by_course_ids', { p_course_ids: [courseId] })
            : { data: null, error: null };

          if (teesError) {
            console.error('[Scorecard HCP] Error fetching tees via RPC', teesError);
          } else if (teesData) {
            console.log('[Scorecard HCP] Loaded tees via RPC', teesData.map((tee: any) => ({
              id: tee.id,
              name: tee.name,
              slope: tee.slope,
              rating: tee.rating,
              par_total: tee.par_total,
            })));
          }

          const teeInfo: Record<string, { name: string; slope: number | null; rating: number | null; par?: number | null }> = {};
          if (teesData) {
            for (const tee of teesData) {
              teeInfo[tee.id] = {
                name: tee.name,
                slope: tee.slope != null ? Number(tee.slope) : null,
                rating: tee.rating != null ? Number(tee.rating) : null,
                par: tee.par_total != null ? Number(tee.par_total) : null,
              };
              // Initialize teeDataMap from tees table data (ensures we have slope/rating even without hole data)
              teeDataMap[tee.id] = {
                id: tee.id,
                name: tee.name,
                slope: tee.slope != null ? Number(tee.slope) : 113,
                rating: tee.rating != null ? Number(tee.rating) : 72,
                holes: [],
                totalYardage: 0,
              };
            }
          }

          // Add hole data if available
          if (teeHolesData && teeHolesData.length > 0) {
            for (const hole of teeHolesData as any[]) {
              const teeId = hole.tee_id;
              if (!teeId) continue;

              if (!teeDataMap[teeId]) {
                teeDataMap[teeId] = {
                  id: teeId,
                  name: teeInfo[teeId]?.name || 'Unknown Tee',
                  slope: teeInfo[teeId]?.slope ?? 113,
                  rating: teeInfo[teeId]?.rating ?? 72,
                  holes: [],
                  totalYardage: 0,
                };
              }

              teeDataMap[teeId].holes.push({
                hole_number: hole.hole_number,
                par: hole.par,
                yardage: hole.yardage,
                stroke_index: hole.stroke_index,
              });
              teeDataMap[teeId].totalYardage += hole.yardage || 0;
            }
          } else {
            console.warn('[Scorecard HCP] No tee hole data found for tee IDs', uniqueTeeIds);
          }

          console.log('[Scorecard HCP] teeDataMap summary', Object.values(teeDataMap).map((tee) => ({
            id: tee.id,
            name: tee.name,
            slope: tee.slope,
            rating: tee.rating,
            totalYardage: tee.totalYardage,
            holeCount: tee.holes.length,
          })));
        }
        setTeeData(teeDataMap);

        interface CourseHandicapOverrides {
          teeId?: string | null;
          slope?: number | null;
          rating?: number | null;
          par?: number | null;
        }

        const getCourseHandicap = (
          adjustedIndex: number | null,
          overrides: CourseHandicapOverrides = {}
        ): number | null => {
          if (adjustedIndex === null) return null;

          const tee = overrides.teeId ? teeDataMap[overrides.teeId] : null;
          const slope = overrides.slope ?? tee?.slope;
          const rating = overrides.rating ?? tee?.rating;

          if (!slope || !rating) {
            return Math.round(adjustedIndex);
          }

          const teeParFromHoles = tee?.holes?.reduce?.((sum, h) => sum + h.par, 0) || null;
          const par = overrides.par ?? (teeParFromHoles && teeParFromHoles > 0 ? teeParFromHoles : 72);

          const courseHcp = (adjustedIndex * slope) / 113 + (rating - par);
          return Math.round(courseHcp);
        };

        const initialScores: MatchPlayerScore[] = [
          ...homePlayers.map((p) => {
            const rawIndex = playerRawIndexMap[p.player_id || ''] ?? null;
            const adjustedIndex = getAdjustedIndex(rawIndex);
            const teeId = p.tee_id || null;
            const teeInfoEntry = teeId ? teeDataMap[teeId] : null;
            const playerName = p.name || playerNamesMap[p.player_id || ''] || 'Player';
            const teeSlopeUsed = teeInfoEntry?.slope ?? null;
            const teeRatingUsed = teeInfoEntry?.rating ?? null;
            const parFromTee = teeInfoEntry?.holes?.reduce?.((sum, h) => sum + h.par, 0) || null;
            const parUsed = parFromTee && parFromTee > 0 ? parFromTee : 72;
            const courseHandicap = getCourseHandicap(adjustedIndex, {
              teeId,
              slope: teeSlopeUsed,
              rating: teeRatingUsed,
              par: parUsed,
            });

            console.log('[Scorecard HCP] Home player', {
              playerName,
              rawIndex,
              adjustedIndex,
              multiplier,
              teeId,
              teeName: teeInfoEntry?.name || null,
              teeSlope: teeSlopeUsed,
              teeRating: teeRatingUsed,
              par: parUsed,
              courseHandicap,
            });

            return {
              tournamentPlayerId: p.tournament_player_id || '',
              playerId: p.player_id || '',
              playerName,
              teamSide: 'home' as const,
              handicap: adjustedIndex,
              adjustedHandicap: courseHandicap,
              teeId,
              teeName: (teeId ? teeDataMap[teeId]?.name : null) || null,
              holeScores: holeScoresByPlayer[p.player_id || ''] || {},
              grossTotal: playerTotalsByPlayer[p.player_id || '']?.gross ?? null,
              netTotal: playerTotalsByPlayer[p.player_id || '']?.net ?? null,
            };
          }),
          ...awayPlayers.map((p) => {
            const rawIndex = playerRawIndexMap[p.player_id || ''] ?? null;
            const adjustedIndex = getAdjustedIndex(rawIndex);
            const teeId = p.tee_id || null;
            const teeInfoEntry = teeId ? teeDataMap[teeId] : null;
            const playerName = p.name || playerNamesMap[p.player_id || ''] || 'Player';
            const teeSlopeUsed = teeInfoEntry?.slope ?? null;
            const teeRatingUsed = teeInfoEntry?.rating ?? null;
            const parFromTee = teeInfoEntry?.holes?.reduce?.((sum, h) => sum + h.par, 0) || null;
            const parUsed = parFromTee && parFromTee > 0 ? parFromTee : 72;
            const courseHandicap = getCourseHandicap(adjustedIndex, {
              teeId,
              slope: teeSlopeUsed,
              rating: teeRatingUsed,
              par: parUsed,
            });

            console.log('[Scorecard HCP] Away player', {
              playerName,
              rawIndex,
              adjustedIndex,
              multiplier,
              teeId,
              teeName: teeInfoEntry?.name || null,
              teeSlope: teeSlopeUsed,
              teeRating: teeRatingUsed,
              par: parUsed,
              courseHandicap,
            });

            return {
              tournamentPlayerId: p.tournament_player_id || '',
              playerId: p.player_id || '',
              playerName,
              teamSide: 'away' as const,
              handicap: adjustedIndex,
              adjustedHandicap: courseHandicap,
              teeId,
              teeName: (teeId ? teeDataMap[teeId]?.name : null) || null,
              holeScores: holeScoresByPlayer[p.player_id || ''] || {},
              grossTotal: playerTotalsByPlayer[p.player_id || '']?.gross ?? null,
              netTotal: playerTotalsByPlayer[p.player_id || '']?.net ?? null,
            };
          }),
        ];

        setPlayerScores(initialScores);
        if (Object.keys(playerNamesMap).length) {
          mergePlayerNames(playerNamesMap);
        }
        
        // Load saved shamble drives from metadata if available
        const savedHomeDrives = (metadata as any).home_shamble_drives || {};
        const savedAwayDrives = (metadata as any).away_shamble_drives || {};
        setHomeShambleDrives(savedHomeDrives);
        setAwayShambleDrives(savedAwayDrives);
        
        // Store initial state for dirty checking (includes drives)
        setLastSavedScores(JSON.stringify({
          scores: initialScores.map(p => p.holeScores),
          homeDrives: savedHomeDrives,
          awayDrives: savedAwayDrives,
        }));
        setIsDirty(false);
      } catch (error) {
        console.error('Error fetching session match data:', error);
        showSnackbar('Error loading session match data', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [tournamentId, sessionMatchId, supabase, serviceFactory, refreshMatchResult]);

  const showSnackbar = (message: string, severity: 'success' | 'error' | 'info') => {
    setSnackbar({ open: true, message, severity });
  };

  const closeSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const updateHoleScore = useCallback(
    (tournamentPlayerId: string, holeNumber: number, value: string | null) => {
      setPlayerScores((prev) =>
        prev.map((ps) => {
          if (ps.tournamentPlayerId !== tournamentPlayerId) return ps;

          let scoreValue = value === null || value === '' ? null : parseInt(value, 10);
          
          // Validate score - reject obviously wrong values (double-tap like 44, 55, etc.)
          // Max reasonable score per hole is 15 (even for a very bad hole)
          const MAX_SCORE_PER_HOLE = 15;
          if (scoreValue !== null && (isNaN(scoreValue) || scoreValue < 1 || scoreValue > MAX_SCORE_PER_HOLE)) {
            // If it looks like a double-tap (e.g., 44, 55, 66), extract single digit
            if (scoreValue >= 11 && scoreValue <= 99) {
              const str = String(scoreValue);
              if (str.length === 2 && str[0] === str[1]) {
                // Double-tap detected (44 -> 4, 55 -> 5, etc.)
                scoreValue = parseInt(str[0], 10);
              } else if (scoreValue > MAX_SCORE_PER_HOLE) {
                // Other invalid high score - keep previous value
                return ps;
              }
            } else if (scoreValue < 1 || scoreValue > MAX_SCORE_PER_HOLE) {
              return ps; // Invalid score, don't update
            }
          }
          
          const updatedHoleScores = {
            ...ps.holeScores,
            [holeNumber]: scoreValue,
          };

          // Calculate gross total
          const grossTotal = Object.values(updatedHoleScores).reduce<number | null>(
            (sum, score) => (score !== null ? (sum ?? 0) + score : sum),
            null
          );

          // Calculate net total (gross - adjusted handicap)
          const netTotal =
            grossTotal !== null && ps.adjustedHandicap !== null
              ? grossTotal - ps.adjustedHandicap
              : grossTotal;

          return {
            ...ps,
            holeScores: updatedHoleScores,
            grossTotal,
            netTotal,
          };
        })
      );
    },
    []
  );

  const handleSaveScores = async () => {
    if (!sessionMatchId || !tournamentId || !sessionMatch) return;

    setSaving(true);
    try {
      const metadata = (sessionMatch.metadata || {}) as TournamentSessionMatchMetadata;
      const allMetadataPlayers = [...(metadata.home_players || []), ...(metadata.away_players || [])];
      
      // Get handicap format adjustment percentage
      const handicapFormat = getHandicapFormatFromMatchFormat(sessionMatch.match_format);
      const getAdjustmentPercentage = (format: string): number => {
        switch (format) {
          case 'best_ball': return 0.85;
          case 'shamble': return 0.80;
          case 'scramble': return 0.35;
          default: return 1.0;
        }
      };

      // Build player scores array for batch insert
      const playerScoresData = playerScores.filter(p => p.playerId).map(player => {
        const playerMeta = allMetadataPlayers.find(p => p.player_id === player.playerId);
        const teamId = player.teamSide === 'home' ? sessionMatch.home_team_id : sessionMatch.away_team_id;
        return {
          player_id: player.playerId,
          tournament_player_id: player.tournamentPlayerId || null,
          team_id: teamId,
          team_side: player.teamSide,
          handicap_index: player.handicap,
          adjusted_handicap: player.adjustedHandicap,
          adjustment_percentage: playerMeta?.adjustment_percentage ?? getAdjustmentPercentage(handicapFormat),
          course_handicap: player.adjustedHandicap,
          tee_id: player.teeId,
          tee_name: player.teeName || playerMeta?.tee_name,
          // Slope/rating looked up from tees table by tee_id
          gross_total: player.grossTotal,
          net_total: player.netTotal,
        };
      });

      // Build hole scores array for batch insert
      const holeScoresData: any[] = [];
      for (const player of playerScores) {
        if (!player.playerId) continue;
        const teamId = player.teamSide === 'home' ? sessionMatch.home_team_id : sessionMatch.away_team_id;
        const adjHcp = player.adjustedHandicap ?? 0;
        
        for (const [holeNum, score] of Object.entries(player.holeScores)) {
          if (score === null) continue;
          const holeNumber = parseInt(holeNum, 10);
          const hole = courseHoles.find(h => h.hole_number === holeNumber);
          const strokeIndex = hole?.stroke_index ?? holeNumber;
          const getsStroke = adjHcp >= strokeIndex;
          const strokesReceived = getsStroke ? 1 : 0;
          
          holeScoresData.push({
            player_id: player.playerId,
            tournament_player_id: player.tournamentPlayerId || null,
            team_id: teamId,
            team_side: player.teamSide,
            hole_number: holeNumber,
            gross_score: score,
            net_score: score - strokesReceived,
            strokes_received: strokesReceived,
            is_team_score: false,
          });
        }
      }

      // Calculate team totals
      const homePlayers = playerScores.filter((p) => p.teamSide === 'home');
      const awayPlayers = playerScores.filter((p) => p.teamSide === 'away');
      let homeGross = 0, homeNet = 0, awayGross = 0, awayNet = 0;

      if (handicapFormat === 'best_ball' || handicapFormat === 'shamble') {
        for (const hole of courseHoles) {
          const holeNum = hole.hole_number;
          let bestHomeGross: number | null = null, bestHomeNet: number | null = null;
          for (const p of homePlayers) {
            const gross = p.holeScores[holeNum];
            if (gross == null) continue;
            const net = gross - ((p.adjustedHandicap ?? 0) >= hole.stroke_index ? 1 : 0);
            if (bestHomeNet === null || net < bestHomeNet) { bestHomeNet = net; bestHomeGross = gross; }
          }
          if (bestHomeGross !== null) homeGross += bestHomeGross;
          if (bestHomeNet !== null) homeNet += bestHomeNet;
          
          let bestAwayGross: number | null = null, bestAwayNet: number | null = null;
          for (const p of awayPlayers) {
            const gross = p.holeScores[holeNum];
            if (gross == null) continue;
            const net = gross - ((p.adjustedHandicap ?? 0) >= hole.stroke_index ? 1 : 0);
            if (bestAwayNet === null || net < bestAwayNet) { bestAwayNet = net; bestAwayGross = gross; }
          }
          if (bestAwayGross !== null) awayGross += bestAwayGross;
          if (bestAwayNet !== null) awayNet += bestAwayNet;
        }
      } else {
        homeGross = homePlayers.reduce((sum, p) => sum + (p.grossTotal ?? 0), 0);
        homeNet = homePlayers.reduce((sum, p) => sum + (p.netTotal ?? 0), 0);
        awayGross = awayPlayers.reduce((sum, p) => sum + (p.grossTotal ?? 0), 0);
        awayNet = awayPlayers.reduce((sum, p) => sum + (p.netTotal ?? 0), 0);
      }

      // Determine winner
      const pointsAvailable = sessionMatch.points_per_match || 1;
      let winningTeamId: string | null = null;
      let homePoints = 0, awayPoints = 0;
      if (homeNet < awayNet) { winningTeamId = sessionMatch.home_team_id; homePoints = pointsAvailable; }
      else if (awayNet < homeNet) { winningTeamId = sessionMatch.away_team_id; awayPoints = pointsAvailable; }
      else { homePoints = pointsAvailable / 2; awayPoints = pointsAvailable / 2; }

      // Build match result object
      const matchResult = {
        home_team_gross: homeGross || null,
        home_team_net: homeNet || null,
        home_team_handicap: metadata.scoring?.home_team_handicap ?? null,
        away_team_gross: awayGross || null,
        away_team_net: awayNet || null,
        away_team_handicap: metadata.scoring?.away_team_handicap ?? null,
        winning_team_id: winningTeamId,
        home_team_points: homePoints,
        away_team_points: awayPoints,
        points_available: pointsAvailable,
      };

      // Cache locally first for offline support
      await cacheScores({
        tournamentId,
        sessionMatchId,
        playerScores: playerScoresData,
        holeScores: holeScoresData,
        matchResult,
      });

      // Try batch RPC call (single database round-trip)
      if (online) {
        const { data, error } = await (supabase as any).rpc('save_match_scores', {
          p_session_match_id: sessionMatchId,
          p_tournament_id: tournamentId,
          p_match_format: sessionMatch.match_format,
          p_handicap_format: handicapFormat,
          p_home_team_id: sessionMatch.home_team_id,
          p_away_team_id: sessionMatch.away_team_id,
          p_player_scores: playerScoresData,
          p_hole_scores: holeScoresData,
          p_match_result: matchResult,
        });

        // Also save shamble drives to session match metadata
        if (handicapFormat === 'shamble') {
          const updatedMetadata = {
            ...metadata,
            home_shamble_drives: homeShambleDrives,
            away_shamble_drives: awayShambleDrives,
          };
          await (supabase as any)
            .from('tournament_session_matches')
            .update({ metadata: updatedMetadata })
            .eq('id', sessionMatchId);
        }

        if (error) {
          console.error('Batch save RPC error:', error);
          await markSyncFailed(sessionMatchId, error.message);
          showSnackbar('Scores cached locally - will sync when possible', 'info');
        } else if (data?.success === false) {
          console.error('Batch save failed:', data.error);
          await markSyncFailed(sessionMatchId, data.error);
          showSnackbar('Scores cached locally - will sync when possible', 'info');
        } else {
          await markAsSynced(sessionMatchId);
          // Update saved state to mark as clean (includes drives)
          setLastSavedScores(JSON.stringify({
            scores: playerScores.map(p => p.holeScores),
            homeDrives: homeShambleDrives,
            awayDrives: awayShambleDrives,
          }));
          setIsDirty(false);
          showSnackbar('Scores saved successfully', 'success');
          await refreshMatchResult();
        }
      } else {
        // Offline - scores cached, will sync later
        setLastSavedScores(JSON.stringify({
          scores: playerScores.map(p => p.holeScores),
          homeDrives: homeShambleDrives,
          awayDrives: awayShambleDrives,
        }));
        setIsDirty(false);
        showSnackbar('Offline - scores saved locally', 'info');
      }

      // Update pending count
      getPendingCount().then(setPendingSync);
    } catch (error) {
      console.error('Error saving scores:', error);
      showSnackbar('Error saving scores', 'error');
    } finally {
      setSaving(false);
    }
  };

  const getCoursePar = (): number => {
    if (!courseHoles.length) return 0;
    return courseHoles.reduce((sum, hole) => sum + hole.par, 0);
  };

  // Determine which team the current player can confirm for
  const canConfirmForTeam = useMemo(() => {
    if (!currentPlayer?.id || !sessionMatch) return null;
    const homePlayerIds = playerScores.filter(p => p.teamSide === 'home').map(p => p.playerId);
    const awayPlayerIds = playerScores.filter(p => p.teamSide === 'away').map(p => p.playerId);
    if (homePlayerIds.includes(currentPlayer.id)) return 'home';
    if (awayPlayerIds.includes(currentPlayer.id)) return 'away';
    // Admins can confirm for either team
    if (isAdmin && adminModeEnabled) return 'both';
    return null;
  }, [currentPlayer, sessionMatch, playerScores, isAdmin, adminModeEnabled]);

  const confirmScorecard = async (teamSide: 'home' | 'away') => {
    if (!sessionMatchId) return;

    if (!(canConfirmForTeam === 'both' || canConfirmForTeam === teamSide)) {
      showSnackbar('You are not authorized to confirm this scorecard.', 'error');
      return;
    }

    if (!currentPlayer?.id) {
      showSnackbar('You must be linked to a player profile to confirm.', 'error');
      return;
    }

    setConfirming(true);
    try {
      const { data, error } = await (supabase as any).rpc('confirm_match_scorecard', {
        p_session_match_id: sessionMatchId,
        p_team_side: teamSide,
        p_confirmed_by: currentPlayer.id,
      });

      if (error) {
        console.error('Confirmation error:', error);
        showSnackbar('Error confirming scorecard', 'error');
        return;
      }

      if (data?.success) {
        await refreshMatchResult();

        if (data.match_completed) {
          showSnackbar('Match completed! Both teams have confirmed.', 'success');
        } else {
          showSnackbar(`${teamSide === 'home' ? 'Home' : 'Away'} team scorecard confirmed. Waiting for other team.`, 'success');
        }
      } else {
        showSnackbar(data?.error || 'Confirmation failed', 'error');
      }
    } catch (error) {
      console.error('Error confirming scorecard:', error);
      showSnackbar('Error confirming scorecard', 'error');
    } finally {
      setConfirming(false);
      setConfirmDialog({ open: false, team: null });
    }
  };

  const handleConfirmRequest = (teamSide: 'home' | 'away') => {
    if (!(canConfirmForTeam === 'both' || canConfirmForTeam === teamSide)) {
      showSnackbar('You are not authorized to confirm this scorecard.', 'error');
      return;
    }
    if (isDirty) {
      showSnackbar('Save score changes before confirming.', 'info');
      return;
    }
    setConfirmDialog({ open: true, team: teamSide });
  };

  const closeConfirmDialog = () => {
    if (!confirming) {
      setConfirmDialog({ open: false, team: null });
    }
  };

  const handicapFormat = useMemo(() => {
    if (!sessionMatch?.match_format) return 'individual';
    return getHandicapFormatFromMatchFormat(sessionMatch.match_format);
  }, [sessionMatch?.match_format]);

  const getTeamLabel = useCallback((teamSide: 'home' | 'away') => {
    return teamSide === 'home'
      ? (metadata.home_team_name || 'Home Team')
      : (metadata.away_team_name || 'Away Team');
  }, [metadata.home_team_name, metadata.away_team_name]);

  const getConfirmationDetails = useCallback((teamSide: 'home' | 'away') => {
    if (!matchResult) return null;
    const confirmedAt = matchResult?.[`${teamSide}_confirmed_at`];
    if (!confirmedAt) return null;
    const confirmerId = matchResult?.[`${teamSide}_confirmed_by`];
    const confirmerName = confirmerId ? playerNameLookup[confirmerId] : undefined;
    return {
      confirmedAt: new Date(confirmedAt).toLocaleString(),
      confirmerName: confirmerName || 'Unknown Player',
    };
  }, [matchResult, playerNameLookup]);

  const homeConfirmationDetails = getConfirmationDetails('home');
  const awayConfirmationDetails = getConfirmationDetails('away');

  const homeTeamHandicap = metadata.scoring?.home_team_handicap;
  const awayTeamHandicap = metadata.scoring?.away_team_handicap;

  const homePlayers = playerScores.filter((p) => p.teamSide === 'home');
  const awayPlayers = playerScores.filter((p) => p.teamSide === 'away');

  // Get unique tees being used in this match
  const uniqueTees = useMemo(() => {
    const teeIds = [...new Set(playerScores.map(p => p.teeId).filter(Boolean))] as string[];
    return teeIds.map(id => teeData[id]).filter(Boolean);
  }, [playerScores, teeData]);

  // Calculate team net scores based on match format (best ball for shamble/best_ball)
  const teamNetScores = useMemo(() => {
    const matchFormat = sessionMatch?.match_format || '';
    const isBestBallFormat = ['shamble', 'best_ball', 'fourball'].includes(matchFormat);
    
    if (isBestBallFormat && courseHoles.length > 0) {
      // For best ball formats, take best net score per hole
      let homeNet = 0;
      let awayNet = 0;
      let homeHolesPlayed = 0;
      let awayHolesPlayed = 0;
      
      for (const hole of courseHoles) {
        const holeNum = hole.hole_number;
        
        // Home team best net for this hole
        let bestHomeNet: number | null = null;
        for (const p of homePlayers) {
          const gross = p.holeScores[holeNum];
          if (gross == null) continue;
          const adjHcp = p.adjustedHandicap ?? 0;
          const getsStroke = adjHcp >= hole.stroke_index;
          const net = gross - (getsStroke ? 1 : 0);
          if (bestHomeNet === null || net < bestHomeNet) {
            bestHomeNet = net;
          }
        }
        if (bestHomeNet !== null) {
          homeNet += bestHomeNet;
          homeHolesPlayed++;
        }
        
        // Away team best net for this hole
        let bestAwayNet: number | null = null;
        for (const p of awayPlayers) {
          const gross = p.holeScores[holeNum];
          if (gross == null) continue;
          const adjHcp = p.adjustedHandicap ?? 0;
          const getsStroke = adjHcp >= hole.stroke_index;
          const net = gross - (getsStroke ? 1 : 0);
          if (bestAwayNet === null || net < bestAwayNet) {
            bestAwayNet = net;
          }
        }
        if (bestAwayNet !== null) {
          awayNet += bestAwayNet;
          awayHolesPlayed++;
        }
      }
      
      return {
        homeNet: homeHolesPlayed > 0 ? homeNet : null,
        awayNet: awayHolesPlayed > 0 ? awayNet : null,
      };
    } else {
      // Standard: sum all player net totals
      const homeNet = homePlayers.reduce((sum, p) => sum + (p.netTotal ?? 0), 0);
      const awayNet = awayPlayers.reduce((sum, p) => sum + (p.netTotal ?? 0), 0);
      return {
        homeNet: homePlayers.some(p => p.netTotal !== null) ? homeNet : null,
        awayNet: awayPlayers.some(p => p.netTotal !== null) ? awayNet : null,
      };
    }
  }, [sessionMatch?.match_format, courseHoles, homePlayers, awayPlayers]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament || !sessionMatch) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Session match not found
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
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={() => navigate(-1)}
          >
            Back
          </Button>
          <Typography variant="h5">
            <GolfIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
            Session Match Scorecard
          </Typography>
          {!canEdit && (
            <Tooltip title="Only players in this match or admins can edit scores">
              <Chip 
                icon={<LockIcon />} 
                label="View Only" 
                size="small" 
                color="default"
                variant="outlined"
              />
            </Tooltip>
          )}
        </Box>
        {canEdit && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {/* Unsaved changes indicator */}
            {isDirty && (
              <Chip
                label="Unsaved changes"
                size="small"
                color="warning"
                variant="filled"
                sx={{ animation: 'pulse 2s infinite', '@keyframes pulse': { '0%, 100%': { opacity: 1 }, '50%': { opacity: 0.6 } } }}
              />
            )}
            {/* Online/Offline indicator */}
            <Tooltip title={online ? 'Online - scores will sync immediately' : `Offline - ${pendingSync} scores pending sync`}>
              <Chip
                icon={online ? <CloudDoneIcon /> : <CloudOffIcon />}
                label={online ? 'Online' : `Offline (${pendingSync})`}
                size="small"
                color={online ? 'success' : 'warning'}
                variant="outlined"
              />
            </Tooltip>
            <Button
              variant="contained"
              color={isDirty ? 'warning' : 'primary'}
              startIcon={<SaveIcon />}
              onClick={handleSaveScores}
              disabled={saving}
            >
              {saving ? 'Saving...' : isDirty ? 'Save Changes' : 'Save Scores'}
            </Button>
          </Box>
        )}
      </Box>

      {/* Match Info */}
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={3}>
            <Typography variant="subtitle2" color="text.secondary">
              Tournament
            </Typography>
            <Typography variant="body1">{tournament.name}</Typography>
          </Grid>
          <Grid item xs={12} md={3}>
            <Typography variant="subtitle2" color="text.secondary">
              Format
            </Typography>
            <Chip
              label={getMatchFormatLabel(sessionMatch.match_format)}
              size="small"
              color="primary"
              variant="outlined"
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <Typography variant="subtitle2" color="text.secondary">
              Course
            </Typography>
            <Typography variant="body1">
              {(daySchedule as any)?.course?.name || 'N/A'}
              {courseHoles.length > 0 && ` (Par ${getCoursePar()})`}
            </Typography>
          </Grid>
          <Grid item xs={12} md={3}>
            <Typography variant="subtitle2" color="text.secondary">
              Day / Session
            </Typography>
            <Typography variant="body1">
              {(() => {
                const dayNum = (daySchedule as any)?.day_number;
                const sessions = (daySchedule as any)?.sessions || [];
                const currentSession = sessions.find((s: any) => s.id === sessionMatch.tournament_session_id);
                const sessionName = currentSession?.name || `Day ${dayNum || '?'} Session ${currentSession?.session_number || '?'}`;
                return `${sessionName} - Match #${sessionMatch.sequence_number || 1}`;
              })()}
            </Typography>
          </Grid>
        </Grid>

        {/* Team Handicaps for Scramble */}
        {handicapFormat === 'scramble' && (
          <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">
                  Home Team Handicap
                </Typography>
                <Typography variant="h6" sx={{ color: homeColor }}>
                  {homeTeamHandicap ?? '—'}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">
                  Away Team Handicap
                </Typography>
                <Typography variant="h6" sx={{ color: awayColor }}>
                  {awayTeamHandicap ?? '—'}
                </Typography>
              </Grid>
            </Grid>
          </Box>
        )}
      </Paper>

      {/* Unified Scorecard for Scramble */}
      {handicapFormat === 'scramble' ? (
        <Paper elevation={1} sx={{ mb: 2, overflow: 'auto' }}>
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { py: 0.25, px: 0.5 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.200' }}>
                  <TableCell sx={{ minWidth: 120, fontWeight: 'bold', fontSize: '0.75rem' }}>Hole</TableCell>
                  {courseHoles.map((hole) => (
                    <TableCell key={hole.hole_number} align="center" sx={{ minWidth: 32, fontWeight: 'bold', fontSize: '0.75rem' }}>
                      {hole.hole_number}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ minWidth: 50, fontWeight: 'bold', fontSize: '0.75rem' }}>Tot</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {/* Par row */}
                <TableRow>
                  <TableCell sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>Par</TableCell>
                  {courseHoles.map((hole) => (
                    <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.7rem' }}>
                      {hole.par}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>{getCoursePar()}</TableCell>
                  <TableCell align="center" sx={{ fontSize: '0.7rem' }}>—</TableCell>
                </TableRow>
                {/* Yardage row */}
                {uniqueTees.slice(0, 1).map((tee) => (
                  <TableRow key={`${tee.id}-yds`}>
                    <TableCell sx={{ fontSize: '0.7rem', color: 'primary.main' }}>{tee.name}</TableCell>
                    {courseHoles.map((hole) => {
                      const teeHole = tee.holes.find(h => h.hole_number === hole.hole_number);
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.65rem' }}>
                          {teeHole?.yardage ?? '—'}
                        </TableCell>
                      );
                    })}
                    <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>{tee.totalYardage}</TableCell>
                    <TableCell align="center" sx={{ fontSize: '0.7rem' }}>—</TableCell>
                  </TableRow>
                ))}
                {/* Stroke Index row */}
                {uniqueTees.slice(0, 1).map((tee) => (
                  <TableRow key={`${tee.id}-si`} sx={{ bgcolor: 'grey.50' }}>
                    <TableCell sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>SI</TableCell>
                    {courseHoles.map((hole) => {
                      const teeHole = tee.holes.find(h => h.hole_number === hole.hole_number);
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.65rem' }}>
                          {teeHole?.stroke_index ?? '—'}
                        </TableCell>
                      );
                    })}
                    <TableCell align="center" sx={{ fontSize: '0.7rem' }}>—</TableCell>
                    <TableCell align="center" sx={{ fontSize: '0.7rem' }}>—</TableCell>
                  </TableRow>
                ))}

                {/* Home Team - 2 rows for players, 1 score row */}
                <TableRow sx={{ bgcolor: alpha(homeColor, 0.13) }}>
                  <TableCell 
                    rowSpan={2} 
                    sx={{ 
                      fontSize: '0.75rem', 
                      fontWeight: 'bold',
                      bgcolor: homeColor,
                      color: 'white',
                      verticalAlign: 'top',
                      pt: 1
                    }}
                  >
                    <Box>
                      {metadata.home_team_name || 'Home'}
                      <Typography variant="caption" display="block" sx={{ opacity: 0.9, fontWeight: 'normal' }}>
                        HCP: {homeTeamHandicap ?? '—'}
                      </Typography>
                    </Box>
                  </TableCell>
                  {courseHoles.map((hole) => (
                    <TableCell 
                      key={hole.hole_number} 
                      rowSpan={2} 
                      align="center" 
                      sx={{ p: 0.25, verticalAlign: 'middle', bgcolor: 'white' }}
                    >
                      <TextField
                        variant="outlined"
                        type="number"
                        size="small"
                        disabled={!canEdit}
                        value={homePlayers[0]?.holeScores[hole.hole_number] ?? ''}
                        onChange={(e) =>
                          updateHoleScore(
                            homePlayers[0]?.tournamentPlayerId,
                            hole.hole_number,
                            e.target.value || null
                          )
                        }
                        inputProps={{
                          min: 1,
                          max: 15,
                          style: { textAlign: 'center', width: '28px', fontSize: '0.85rem', padding: '4px' },
                        }}
                        sx={{
                          '& .MuiOutlinedInput-root': { 
                            bgcolor: 'white',
                            '& fieldset': { borderColor: 'grey.400' },
                          },
                          '& .MuiOutlinedInput-input': { p: '4px' },
                          width: '36px',
                        }}
                      />
                    </TableCell>
                  ))}
                  <TableCell rowSpan={2} align="center" sx={{ fontSize: '0.85rem', fontWeight: 'bold', verticalAlign: 'middle', bgcolor: 'white' }}>
                    {homePlayers[0]?.grossTotal ?? '—'}
                  </TableCell>
                  <TableCell rowSpan={2} align="center" sx={{ fontSize: '0.85rem', fontWeight: 'bold', color: homeColor, verticalAlign: 'middle', bgcolor: 'white' }}>
                    {homePlayers[0]?.grossTotal && homeTeamHandicap 
                      ? homePlayers[0].grossTotal - homeTeamHandicap 
                      : '—'}
                  </TableCell>
                </TableRow>
                <TableRow sx={{ bgcolor: alpha(homeColor, 0.13) }}>
                  {/* Player names shown in first cell via rowSpan, scores via rowSpan */}
                </TableRow>
                {/* Player names sub-row */}
                <TableRow sx={{ bgcolor: alpha(homeColor, 0.08) }}>
                  <TableCell colSpan={courseHoles.length + 3} sx={{ fontSize: '0.7rem', color: 'text.secondary', py: 0.5 }}>
                    {homePlayers.map(p => p.playerName).join(' & ')}
                  </TableCell>
                </TableRow>

                {/* Away Team - 2 rows for players, 1 score row */}
                <TableRow sx={{ bgcolor: alpha(awayColor, 0.13) }}>
                  <TableCell 
                    rowSpan={2} 
                    sx={{ 
                      fontSize: '0.75rem', 
                      fontWeight: 'bold',
                      bgcolor: teamColors.away,
                      color: 'white',
                      verticalAlign: 'top',
                      pt: 1
                    }}
                  >
                    <Box>
                      {metadata.away_team_name || 'Away'}
                      <Typography variant="caption" display="block" sx={{ opacity: 0.9, fontWeight: 'normal' }}>
                        HCP: {awayTeamHandicap ?? '—'}
                      </Typography>
                    </Box>
                  </TableCell>
                  {courseHoles.map((hole) => (
                    <TableCell 
                      key={hole.hole_number} 
                      rowSpan={2} 
                      align="center" 
                      sx={{ p: 0.25, verticalAlign: 'middle', bgcolor: 'white' }}
                    >
                      <TextField
                        variant="outlined"
                        type="number"
                        size="small"
                        disabled={!canEdit}
                        value={awayPlayers[0]?.holeScores[hole.hole_number] ?? ''}
                        onChange={(e) =>
                          updateHoleScore(
                            awayPlayers[0]?.tournamentPlayerId,
                            hole.hole_number,
                            e.target.value || null
                          )
                        }
                        inputProps={{
                          min: 1,
                          max: 15,
                          style: { textAlign: 'center', width: '28px', fontSize: '0.85rem', padding: '4px' },
                        }}
                        sx={{
                          '& .MuiOutlinedInput-root': { 
                            bgcolor: 'white',
                            '& fieldset': { borderColor: 'grey.400' },
                          },
                          '& .MuiOutlinedInput-input': { p: '4px' },
                          width: '36px',
                        }}
                      />
                    </TableCell>
                  ))}
                  <TableCell rowSpan={2} align="center" sx={{ fontSize: '0.85rem', fontWeight: 'bold', verticalAlign: 'middle', bgcolor: 'white' }}>
                    {awayPlayers[0]?.grossTotal ?? '—'}
                  </TableCell>
                  <TableCell rowSpan={2} align="center" sx={{ fontSize: '0.85rem', fontWeight: 'bold', color: awayColor, verticalAlign: 'middle', bgcolor: 'white' }}>
                    {awayPlayers[0]?.grossTotal && awayTeamHandicap 
                      ? awayPlayers[0].grossTotal - awayTeamHandicap 
                      : '—'}
                  </TableCell>
                </TableRow>
                <TableRow sx={{ bgcolor: alpha(teamColors.away, 0.13) }}>
                  {/* Player names shown in first cell via rowSpan, scores via rowSpan */}
                </TableRow>
                {/* Player names sub-row */}
                <TableRow sx={{ bgcolor: alpha(awayColor, 0.08) }}>
                  <TableCell colSpan={courseHoles.length + 3} sx={{ fontSize: '0.7rem', color: 'text.secondary', py: 0.5 }}>
                    {awayPlayers.map(p => p.playerName).join(' & ')}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      ) : (
        /* Non-Scramble: Unified table with hole info + player scores */
        <Paper elevation={1} sx={{ mb: 2, overflow: 'auto' }}>
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { py: 0.25, px: 0.5 } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.200' }}>
                  <TableCell sx={{ minWidth: 80, fontWeight: 'bold', fontSize: '0.75rem', p: 0.25 }}>Hole</TableCell>
                  <TableCell align="center" sx={{ minWidth: 24, fontWeight: 'bold', fontSize: '0.65rem', p: 0.25 }}>Idx</TableCell>
                  <TableCell align="center" sx={{ minWidth: 24, fontWeight: 'bold', fontSize: '0.65rem', p: 0.25 }}>Adj</TableCell>
                  {courseHoles.slice(0, 9).map((hole) => (
                    <TableCell key={hole.hole_number} align="center" sx={{ minWidth: 32, fontWeight: 'bold', fontSize: '0.75rem' }}>
                      {hole.hole_number}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ minWidth: 40, fontWeight: 'bold', fontSize: '0.75rem', bgcolor: 'grey.300' }}>IN</TableCell>
                  {courseHoles.slice(9, 18).map((hole) => (
                    <TableCell key={hole.hole_number} align="center" sx={{ minWidth: 32, fontWeight: 'bold', fontSize: '0.75rem' }}>
                      {hole.hole_number}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ minWidth: 40, fontWeight: 'bold', fontSize: '0.75rem', bgcolor: 'grey.300' }}>OUT</TableCell>
                  <TableCell align="center" sx={{ minWidth: 50, fontWeight: 'bold', fontSize: '0.75rem' }}>Tot</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {/* Par row */}
                <TableRow>
                  <TableCell sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>Par</TableCell>
                  <TableCell />
                  <TableCell />
                  {courseHoles.slice(0, 9).map((hole) => (
                    <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.7rem' }}>
                      {hole.par}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>
                    {courseHoles.slice(0, 9).reduce((sum, h) => sum + h.par, 0)}
                  </TableCell>
                  {courseHoles.slice(9, 18).map((hole) => (
                    <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.7rem' }}>
                      {hole.par}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>
                    {courseHoles.slice(9, 18).reduce((sum, h) => sum + h.par, 0)}
                  </TableCell>
                  <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>{getCoursePar()}</TableCell>
                </TableRow>
                {/* Yardage row */}
                {uniqueTees.slice(0, 1).map((tee) => {
                  const frontYardage = tee.holes.filter(h => h.hole_number <= 9).reduce((sum, h) => sum + (h.yardage || 0), 0);
                  const backYardage = tee.holes.filter(h => h.hole_number > 9).reduce((sum, h) => sum + (h.yardage || 0), 0);
                  return (
                    <TableRow key={`${tee.id}-yds`}>
                      <TableCell sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>{tee.name}</TableCell>
                      <TableCell />
                      <TableCell />
                      {courseHoles.slice(0, 9).map((hole) => {
                        const teeHole = tee.holes.find(h => h.hole_number === hole.hole_number);
                        return (
                          <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.65rem' }}>
                            {teeHole?.yardage ?? '—'}
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" sx={{ fontSize: '0.65rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>{frontYardage}</TableCell>
                      {courseHoles.slice(9, 18).map((hole) => {
                        const teeHole = tee.holes.find(h => h.hole_number === hole.hole_number);
                        return (
                          <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.65rem' }}>
                            {teeHole?.yardage ?? '—'}
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" sx={{ fontSize: '0.65rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>{backYardage}</TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>{tee.totalYardage}</TableCell>
                    </TableRow>
                  );
                })}
                {/* Stroke Index row */}
                {uniqueTees.slice(0, 1).map((tee) => (
                  <TableRow key={`${tee.id}-si`} sx={{ bgcolor: 'grey.50' }}>
                    <TableCell sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>SI</TableCell>
                    <TableCell />
                    <TableCell />
                    {courseHoles.slice(0, 9).map((hole) => {
                      const teeHole = tee.holes.find(h => h.hole_number === hole.hole_number);
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.65rem' }}>
                          {teeHole?.stroke_index ?? '—'}
                        </TableCell>
                      );
                    })}
                    <TableCell sx={{ bgcolor: 'grey.100' }} />
                    {courseHoles.slice(9, 18).map((hole) => {
                      const teeHole = tee.holes.find(h => h.hole_number === hole.hole_number);
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ fontSize: '0.65rem' }}>
                          {teeHole?.stroke_index ?? '—'}
                        </TableCell>
                      );
                    })}
                    <TableCell sx={{ bgcolor: 'grey.100' }} />
                    <TableCell align="center" sx={{ fontSize: '0.7rem' }}>—</TableCell>
                  </TableRow>
                ))}

                {/* Home Team Header */}
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell 
                    colSpan={courseHoles.length + 6} 
                    sx={{ 
                      color: 'primary.main', 
                      fontWeight: 600, 
                      fontSize: '0.8rem',
                      py: 0.5,
                      borderLeft: '4px solid',
                      borderLeftColor: 'primary.main',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{metadata.home_team_name || 'Home Team'}</span>
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        {(handicapFormat === 'best_ball' || handicapFormat === 'shamble') && homeTeamHandicap !== null && homeTeamHandicap !== undefined && (
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                            Team HCP: {homeTeamHandicap}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </TableCell>
                </TableRow>
                {/* Home Team Players */}
                {homePlayers.map((player, playerIndex) => {
                  const frontNineGross = courseHoles.slice(0, 9).reduce((sum, h) => sum + (player.holeScores[h.hole_number] ?? 0), 0);
                  const backNineGross = courseHoles.slice(9, 18).reduce((sum, h) => sum + (player.holeScores[h.hole_number] ?? 0), 0);
                  const hasFrontScores = courseHoles.slice(0, 9).some(h => player.holeScores[h.hole_number] != null);
                  const hasBackScores = courseHoles.slice(9, 18).some(h => player.holeScores[h.hole_number] != null);
                  // Calculate strokes per nine (simplified: half of adjusted handicap per nine)
                  const adjHcp = player.adjustedHandicap ?? 0;
                  const frontStrokes = Math.ceil(adjHcp / 2);
                  const backStrokes = Math.floor(adjHcp / 2);
                  const frontNineNet = hasFrontScores ? frontNineGross - frontStrokes : null;
                  const backNineNet = hasBackScores ? backNineGross - backStrokes : null;
                  
                  // Determine which holes player gets strokes on (based on stroke index <= adjusted handicap)
                  const getsStrokeOnHole = (strokeIndex: number) => adjHcp >= strokeIndex;
                  
                  // Calculate net score per hole
                  const getNetScore = (holeNumber: number, strokeIndex: number) => {
                    const gross = player.holeScores[holeNumber];
                    if (gross == null) return null;
                    return gross - (getsStrokeOnHole(strokeIndex) ? 1 : 0);
                  };
                  
                  // For team formats, find if this player has low net on each hole
                  const isLowNetOnHole = (holeNumber: number, strokeIndex: number) => {
                    if (handicapFormat !== 'best_ball' && handicapFormat !== 'shamble') return false;
                    const myNet = getNetScore(holeNumber, strokeIndex);
                    if (myNet == null) return false;
                    
                    // Compare with other home players
                    for (const otherPlayer of homePlayers) {
                      if (otherPlayer.tournamentPlayerId === player.tournamentPlayerId) continue;
                      const otherAdj = otherPlayer.adjustedHandicap ?? 0;
                      const otherGross = otherPlayer.holeScores[holeNumber];
                      if (otherGross == null) continue;
                      const otherNet = otherGross - (otherAdj >= strokeIndex ? 1 : 0);
                      if (otherNet < myNet) return false;
                      if (otherNet === myNet && homePlayers.indexOf(otherPlayer) < playerIndex) return false; // Tie goes to first player
                    }
                    return true;
                  };
                  
                  return (
                    <TableRow key={player.tournamentPlayerId} hover sx={{ bgcolor: 'rgba(25, 118, 210, 0.04)' }}>
                      <TableCell sx={{ fontSize: '0.75rem', p: 0.25, maxWidth: 90 }}>
                        <Box sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {player.playerName}
                        </Box>
                        <Typography variant="caption" display="block" color="text.secondary" sx={{ fontSize: '0.6rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {player.teeName || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.65rem', p: 0.25 }}>
                        {player.handicap != null ? player.handicap.toFixed(1) : '—'}
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.65rem', fontWeight: 'bold', p: 0.25 }}>
                        {player.adjustedHandicap ?? '—'}
                      </TableCell>
                      {courseHoles.slice(0, 9).map((hole) => {
                        const getsStroke = getsStrokeOnHole(hole.stroke_index);
                        const isLowNet = isLowNetOnHole(hole.hole_number, hole.stroke_index);
                        const grossScore = player.holeScores[hole.hole_number];
                        const netScore = grossScore != null && getsStroke ? grossScore - 1 : null;
                        // Color coding: red = under par, blue = par, black = over par
                        const netScoreColor = netScore != null 
                          ? netScore < hole.par ? 'error.main' : netScore === hole.par ? 'primary.main' : 'text.primary'
                          : 'text.primary';
                        return (
                          <TableCell 
                            key={hole.hole_number} 
                            align="center" 
                            sx={{ 
                              p: 0.25, 
                              position: 'relative',
                            }}
                          >
                            <TextField
                              variant="outlined"
                              type="number"
                              size="small"
                              disabled={!canEdit}
                              value={grossScore ?? ''}
                              onChange={(e) =>
                                updateHoleScore(
                                  player.tournamentPlayerId,
                                  hole.hole_number,
                                  e.target.value || null
                                )
                              }
                              inputProps={{
                                min: 1,
                                max: 15,
                                style: { textAlign: 'center', width: '28px', fontSize: '0.8rem', padding: '4px', color: grossScore != null ? (grossScore < hole.par ? '#d32f2f' : grossScore === hole.par ? '#1976d2' : '#000') : '#000' },
                              }}
                              sx={{
                                '& .MuiOutlinedInput-root': { 
                                  bgcolor: 'white',
                                  '& fieldset': { borderColor: isLowNet ? 'grey.500' : 'grey.300', borderWidth: isLowNet ? 2 : 1 },
                                },
                                '& .MuiOutlinedInput-input': { 
                                  p: '4px',
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                                width: '36px',
                              }}
                            />
                            {getsStroke && netScore != null && (
                              <Typography 
                                component="sub" 
                                sx={{ 
                                  fontSize: '0.55rem', 
                                  color: netScoreColor, 
                                  fontWeight: 'bold',
                                  position: 'absolute',
                                  bottom: 4,
                                  right: 5,
                                  bgcolor: 'white',
                                  px: 0.25,
                                  lineHeight: 1,
                                }}
                              >
                                {netScore}
                              </Typography>
                            )}
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>
                        {hasFrontScores ? (
                          <>{frontNineGross}<Typography component="span" sx={{ color: 'primary.main', fontSize: '0.65rem' }}>/{frontNineNet}</Typography></>
                        ) : '—'}
                      </TableCell>
                      {courseHoles.slice(9, 18).map((hole) => {
                        const getsStroke = getsStrokeOnHole(hole.stroke_index);
                        const isLowNet = isLowNetOnHole(hole.hole_number, hole.stroke_index);
                        const grossScore = player.holeScores[hole.hole_number];
                        const netScore = grossScore != null && getsStroke ? grossScore - 1 : null;
                        const netScoreColor = netScore != null 
                          ? netScore < hole.par ? 'error.main' : netScore === hole.par ? 'primary.main' : 'text.primary'
                          : 'text.primary';
                        return (
                          <TableCell 
                            key={hole.hole_number} 
                            align="center" 
                            sx={{ 
                              p: 0.25, 
                              position: 'relative',
                            }}
                          >
                            <TextField
                              variant="outlined"
                              type="number"
                              size="small"
                              disabled={!canEdit}
                              value={grossScore ?? ''}
                              onChange={(e) =>
                                updateHoleScore(
                                  player.tournamentPlayerId,
                                  hole.hole_number,
                                  e.target.value || null
                                )
                              }
                              inputProps={{
                                min: 1,
                                max: 15,
                                style: { textAlign: 'center', width: '28px', fontSize: '0.8rem', padding: '4px', color: grossScore != null ? (grossScore < hole.par ? '#d32f2f' : grossScore === hole.par ? '#1976d2' : '#000') : '#000' },
                              }}
                              sx={{
                                '& .MuiOutlinedInput-root': { 
                                  bgcolor: 'white',
                                  '& fieldset': { borderColor: isLowNet ? 'grey.500' : 'grey.300', borderWidth: isLowNet ? 2 : 1 },
                                },
                                '& .MuiOutlinedInput-input': { 
                                  p: '4px',
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                                width: '36px',
                              }}
                            />
                            {getsStroke && netScore != null && (
                              <Typography 
                                component="sub" 
                                sx={{ 
                                  fontSize: '0.55rem', 
                                  color: netScoreColor, 
                                  fontWeight: 'bold',
                                  position: 'absolute',
                                  bottom: 4,
                                  right: 5,
                                  bgcolor: 'white',
                                  px: 0.25,
                                  lineHeight: 1,
                                }}
                              >
                                {netScore}
                              </Typography>
                            )}
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>
                        {hasBackScores ? (
                          <>{backNineGross}<Typography component="span" sx={{ color: 'primary.main', fontSize: '0.65rem' }}>/{backNineNet}</Typography></>
                        ) : '—'}
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.8rem', fontWeight: 'bold' }}>
                        {player.grossTotal != null ? (
                          <>{player.grossTotal}<Typography component="span" sx={{ color: 'primary.main', fontSize: '0.7rem' }}>/{player.netTotal ?? '—'}</Typography></>
                        ) : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}

                {/* Shamble Drive Tracking Row for Home Team */}
                {handicapFormat === 'shamble' && homePlayers.length >= 2 && (
                  <TableRow>
                    <TableCell sx={{ fontSize: '0.7rem', p: 0.25 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Typography sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>Drive</Typography>
                        <Typography sx={{ fontSize: '0.6rem', color: 'text.secondary' }}>
                          ({homePlayers.map((p, i) => `${i + 1}=${p.playerName?.split(' ')[0] || 'P' + (i + 1)}`).join(', ')})
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell />
                    <TableCell />
                    {courseHoles.slice(0, 9).map((hole) => {
                      const currentValue = homeShambleDrives[hole.hole_number];
                      const currentIdx = currentValue ? homePlayers.findIndex(p => p.playerId === currentValue) : -1;
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ p: 0.25 }}>
                          <Box
                            onClick={() => {
                              if (!canEdit) return;
                              const nextIdx = (currentIdx + 1) % (homePlayers.length + 1);
                              const nextValue = nextIdx < homePlayers.length ? homePlayers[nextIdx].playerId : null;
                              setHomeShambleDrives(prev => ({ ...prev, [hole.hole_number]: nextValue }));
                            }}
                            sx={{ 
                              cursor: canEdit ? 'pointer' : 'default',
                              fontSize: '0.7rem',
                              fontWeight: 'bold',
                              color: currentIdx >= 0 ? 'primary.main' : 'grey.400',
                              userSelect: 'none',
                              '&:hover': canEdit ? { color: 'primary.dark' } : {},
                            }}
                          >
                            {currentIdx >= 0 ? currentIdx + 1 : '—'}
                          </Box>
                        </TableCell>
                      );
                    })}
                    <TableCell sx={{ bgcolor: 'grey.100' }} />
                    {courseHoles.slice(9, 18).map((hole) => {
                      const currentValue = homeShambleDrives[hole.hole_number];
                      const currentIdx = currentValue ? homePlayers.findIndex(p => p.playerId === currentValue) : -1;
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ p: 0.25 }}>
                          <Box
                            onClick={() => {
                              if (!canEdit) return;
                              const nextIdx = (currentIdx + 1) % (homePlayers.length + 1);
                              const nextValue = nextIdx < homePlayers.length ? homePlayers[nextIdx].playerId : null;
                              setHomeShambleDrives(prev => ({ ...prev, [hole.hole_number]: nextValue }));
                            }}
                            sx={{ 
                              cursor: canEdit ? 'pointer' : 'default',
                              fontSize: '0.7rem',
                              fontWeight: 'bold',
                              color: currentIdx >= 0 ? 'primary.main' : 'grey.400',
                              userSelect: 'none',
                              '&:hover': canEdit ? { color: 'primary.dark' } : {},
                            }}
                          >
                            {currentIdx >= 0 ? currentIdx + 1 : '—'}
                          </Box>
                        </TableCell>
                      );
                    })}
                    <TableCell sx={{ bgcolor: 'grey.100' }} />
                    <TableCell />
                  </TableRow>
                )}

                {/* Away Team Header */}
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell 
                    colSpan={courseHoles.length + 6} 
                    sx={{ 
                      color: 'secondary.main', 
                      fontWeight: 600, 
                      fontSize: '0.8rem',
                      py: 0.5,
                      borderLeft: '4px solid',
                      borderLeftColor: 'secondary.main',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{metadata.away_team_name || 'Away Team'}</span>
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        {(handicapFormat === 'best_ball' || handicapFormat === 'shamble') && awayTeamHandicap !== null && awayTeamHandicap !== undefined && (
                          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                            Team HCP: {awayTeamHandicap}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </TableCell>
                </TableRow>
                {/* Away Team Players */}
                {awayPlayers.map((player, playerIndex) => {
                  const frontNineGross = courseHoles.slice(0, 9).reduce((sum, h) => sum + (player.holeScores[h.hole_number] ?? 0), 0);
                  const backNineGross = courseHoles.slice(9, 18).reduce((sum, h) => sum + (player.holeScores[h.hole_number] ?? 0), 0);
                  const hasFrontScores = courseHoles.slice(0, 9).some(h => player.holeScores[h.hole_number] != null);
                  const hasBackScores = courseHoles.slice(9, 18).some(h => player.holeScores[h.hole_number] != null);
                  // Calculate strokes per nine (simplified: half of adjusted handicap per nine)
                  const adjHcp = player.adjustedHandicap ?? 0;
                  const frontStrokes = Math.ceil(adjHcp / 2);
                  const backStrokes = Math.floor(adjHcp / 2);
                  const frontNineNet = hasFrontScores ? frontNineGross - frontStrokes : null;
                  const backNineNet = hasBackScores ? backNineGross - backStrokes : null;
                  
                  // Determine which holes player gets strokes on (based on stroke index <= adjusted handicap)
                  const getsStrokeOnHole = (strokeIndex: number) => adjHcp >= strokeIndex;
                  
                  // Calculate net score per hole
                  const getNetScore = (holeNumber: number, strokeIndex: number) => {
                    const gross = player.holeScores[holeNumber];
                    if (gross == null) return null;
                    return gross - (getsStrokeOnHole(strokeIndex) ? 1 : 0);
                  };
                  
                  // For team formats, find if this player has low net on each hole
                  const isLowNetOnHole = (holeNumber: number, strokeIndex: number) => {
                    if (handicapFormat !== 'best_ball' && handicapFormat !== 'shamble') return false;
                    const myNet = getNetScore(holeNumber, strokeIndex);
                    if (myNet == null) return false;
                    
                    // Compare with other away players
                    for (const otherPlayer of awayPlayers) {
                      if (otherPlayer.tournamentPlayerId === player.tournamentPlayerId) continue;
                      const otherAdj = otherPlayer.adjustedHandicap ?? 0;
                      const otherGross = otherPlayer.holeScores[holeNumber];
                      if (otherGross == null) continue;
                      const otherNet = otherGross - (otherAdj >= strokeIndex ? 1 : 0);
                      if (otherNet < myNet) return false;
                      if (otherNet === myNet && awayPlayers.indexOf(otherPlayer) < playerIndex) return false; // Tie goes to first player
                    }
                    return true;
                  };
                  
                  return (
                    <TableRow key={player.tournamentPlayerId} hover sx={{ bgcolor: 'rgba(156, 39, 176, 0.04)' }}>
                      <TableCell sx={{ fontSize: '0.75rem', p: 0.25, maxWidth: 90 }}>
                        <Box sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {player.playerName}
                        </Box>
                        <Typography variant="caption" display="block" color="text.secondary" sx={{ fontSize: '0.6rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {player.teeName || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.65rem', p: 0.25 }}>
                        {player.handicap != null ? player.handicap.toFixed(1) : '—'}
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.65rem', fontWeight: 'bold', p: 0.25 }}>
                        {player.adjustedHandicap ?? '—'}
                      </TableCell>
                      {courseHoles.slice(0, 9).map((hole) => {
                        const getsStroke = getsStrokeOnHole(hole.stroke_index);
                        const isLowNet = isLowNetOnHole(hole.hole_number, hole.stroke_index);
                        const grossScore = player.holeScores[hole.hole_number];
                        const netScore = grossScore != null && getsStroke ? grossScore - 1 : null;
                        const netScoreColor = netScore != null 
                          ? netScore < hole.par ? 'error.main' : netScore === hole.par ? 'primary.main' : 'text.primary'
                          : 'text.primary';
                        return (
                          <TableCell 
                            key={hole.hole_number} 
                            align="center" 
                            sx={{ 
                              p: 0.25, 
                              position: 'relative',
                            }}
                          >
                            <TextField
                              variant="outlined"
                              type="number"
                              size="small"
                              disabled={!canEdit}
                              value={grossScore ?? ''}
                              onChange={(e) =>
                                updateHoleScore(
                                  player.tournamentPlayerId,
                                  hole.hole_number,
                                  e.target.value || null
                                )
                              }
                              inputProps={{
                                min: 1,
                                max: 15,
                                style: { textAlign: 'center', width: '28px', fontSize: '0.8rem', padding: '4px', color: grossScore != null ? (grossScore < hole.par ? '#d32f2f' : grossScore === hole.par ? '#1976d2' : '#000') : '#000' },
                              }}
                              sx={{
                                '& .MuiOutlinedInput-root': { 
                                  bgcolor: 'white',
                                  '& fieldset': { borderColor: isLowNet ? 'grey.500' : 'grey.300', borderWidth: isLowNet ? 2 : 1 },
                                },
                                '& .MuiOutlinedInput-input': { 
                                  p: '4px',
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                                width: '36px',
                              }}
                            />
                            {getsStroke && netScore != null && (
                              <Typography 
                                component="sub" 
                                sx={{ 
                                  fontSize: '0.55rem', 
                                  color: netScoreColor, 
                                  fontWeight: 'bold',
                                  position: 'absolute',
                                  bottom: 4,
                                  right: 5,
                                  bgcolor: 'white',
                                  px: 0.25,
                                  lineHeight: 1,
                                }}
                              >
                                {netScore}
                              </Typography>
                            )}
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>
                        {hasFrontScores ? (
                          <>{frontNineGross}<Typography component="span" sx={{ color: 'secondary.main', fontSize: '0.65rem' }}>/{frontNineNet}</Typography></>
                        ) : '—'}
                      </TableCell>
                      {courseHoles.slice(9, 18).map((hole) => {
                        const getsStroke = getsStrokeOnHole(hole.stroke_index);
                        const isLowNet = isLowNetOnHole(hole.hole_number, hole.stroke_index);
                        const grossScore = player.holeScores[hole.hole_number];
                        const netScore = grossScore != null && getsStroke ? grossScore - 1 : null;
                        const netScoreColor = netScore != null 
                          ? netScore < hole.par ? 'error.main' : netScore === hole.par ? 'primary.main' : 'text.primary'
                          : 'text.primary';
                        return (
                          <TableCell 
                            key={hole.hole_number} 
                            align="center" 
                            sx={{ 
                              p: 0.25, 
                              position: 'relative',
                            }}
                          >
                            <TextField
                              variant="outlined"
                              type="number"
                              size="small"
                              disabled={!canEdit}
                              value={grossScore ?? ''}
                              onChange={(e) =>
                                updateHoleScore(
                                  player.tournamentPlayerId,
                                  hole.hole_number,
                                  e.target.value || null
                                )
                              }
                              inputProps={{
                                min: 1,
                                max: 15,
                                style: { textAlign: 'center', width: '28px', fontSize: '0.8rem', padding: '4px', color: grossScore != null ? (grossScore < hole.par ? '#d32f2f' : grossScore === hole.par ? '#1976d2' : '#000') : '#000' },
                              }}
                              sx={{
                                '& .MuiOutlinedInput-root': { 
                                  bgcolor: 'white',
                                  '& fieldset': { borderColor: isLowNet ? 'grey.500' : 'grey.300', borderWidth: isLowNet ? 2 : 1 },
                                },
                                '& .MuiOutlinedInput-input': { 
                                  p: '4px',
                                  MozAppearance: 'textfield',
                                  '&::-webkit-outer-spin-button, &::-webkit-inner-spin-button': {
                                    WebkitAppearance: 'none',
                                    margin: 0,
                                  },
                                },
                                width: '36px',
                              }}
                            />
                            {getsStroke && netScore != null && (
                              <Typography 
                                component="sub" 
                                sx={{ 
                                  fontSize: '0.55rem', 
                                  color: netScoreColor, 
                                  fontWeight: 'bold',
                                  position: 'absolute',
                                  bottom: 4,
                                  right: 5,
                                  bgcolor: 'white',
                                  px: 0.25,
                                  lineHeight: 1,
                                }}
                              >
                                {netScore}
                              </Typography>
                            )}
                          </TableCell>
                        );
                      })}
                      <TableCell align="center" sx={{ fontSize: '0.7rem', fontWeight: 'bold', bgcolor: 'grey.100' }}>
                        {hasBackScores ? (
                          <>{backNineGross}<Typography component="span" sx={{ color: 'secondary.main', fontSize: '0.65rem' }}>/{backNineNet}</Typography></>
                        ) : '—'}
                      </TableCell>
                      <TableCell align="center" sx={{ fontSize: '0.8rem', fontWeight: 'bold' }}>
                        {player.grossTotal != null ? (
                          <>{player.grossTotal}<Typography component="span" sx={{ color: 'secondary.main', fontSize: '0.7rem' }}>/{player.netTotal ?? '—'}</Typography></>
                        ) : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}

                {/* Shamble Drive Tracking Row for Away Team */}
                {handicapFormat === 'shamble' && awayPlayers.length >= 2 && (
                  <TableRow>
                    <TableCell sx={{ fontSize: '0.7rem', p: 0.25 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Typography sx={{ fontSize: '0.7rem', fontWeight: 'bold' }}>Drive</Typography>
                        <Typography sx={{ fontSize: '0.6rem', color: 'text.secondary' }}>
                          ({awayPlayers.map((p, i) => `${i + 1}=${p.playerName?.split(' ')[0] || 'P' + (i + 1)}`).join(', ')})
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell />
                    <TableCell />
                    {courseHoles.slice(0, 9).map((hole) => {
                      const currentValue = awayShambleDrives[hole.hole_number];
                      const currentIdx = currentValue ? awayPlayers.findIndex(p => p.playerId === currentValue) : -1;
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ p: 0.25 }}>
                          <Box
                            onClick={() => {
                              if (!canEdit) return;
                              const nextIdx = (currentIdx + 1) % (awayPlayers.length + 1);
                              const nextValue = nextIdx < awayPlayers.length ? awayPlayers[nextIdx].playerId : null;
                              setAwayShambleDrives(prev => ({ ...prev, [hole.hole_number]: nextValue }));
                            }}
                            sx={{ 
                              cursor: canEdit ? 'pointer' : 'default',
                              fontSize: '0.7rem',
                              fontWeight: 'bold',
                              color: currentIdx >= 0 ? 'secondary.main' : 'grey.400',
                              userSelect: 'none',
                              '&:hover': canEdit ? { color: 'secondary.dark' } : {},
                            }}
                          >
                            {currentIdx >= 0 ? currentIdx + 1 : '—'}
                          </Box>
                        </TableCell>
                      );
                    })}
                    <TableCell sx={{ bgcolor: 'grey.100' }} />
                    {courseHoles.slice(9, 18).map((hole) => {
                      const currentValue = awayShambleDrives[hole.hole_number];
                      const currentIdx = currentValue ? awayPlayers.findIndex(p => p.playerId === currentValue) : -1;
                      return (
                        <TableCell key={hole.hole_number} align="center" sx={{ p: 0.25 }}>
                          <Box
                            onClick={() => {
                              if (!canEdit) return;
                              const nextIdx = (currentIdx + 1) % (awayPlayers.length + 1);
                              const nextValue = nextIdx < awayPlayers.length ? awayPlayers[nextIdx].playerId : null;
                              setAwayShambleDrives(prev => ({ ...prev, [hole.hole_number]: nextValue }));
                            }}
                            sx={{ 
                              cursor: canEdit ? 'pointer' : 'default',
                              fontSize: '0.7rem',
                              fontWeight: 'bold',
                              color: currentIdx >= 0 ? 'secondary.main' : 'grey.400',
                              userSelect: 'none',
                              '&:hover': canEdit ? { color: 'secondary.dark' } : {},
                            }}
                          >
                            {currentIdx >= 0 ? currentIdx + 1 : '—'}
                          </Box>
                        </TableCell>
                      );
                    })}
                    <TableCell sx={{ bgcolor: 'grey.100' }} />
                    <TableCell />
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Match Result Summary - Compact */}
      <Paper elevation={1} sx={{ p: 2, mt: 2 }}>
        <Grid container spacing={1} alignItems="center">
          <Grid item xs={5} textAlign="center">
            <Typography variant="h5" color="primary.main" fontWeight="bold">
              {teamNetScores.homeNet ?? '—'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {metadata.home_team_name || 'Home'} (Net)
            </Typography>
          </Grid>
          <Grid item xs={2} textAlign="center">
            <Typography variant="body1" color="text.secondary">vs</Typography>
          </Grid>
          <Grid item xs={5} textAlign="center">
            <Typography variant="h5" color="secondary.main" fontWeight="bold">
              {teamNetScores.awayNet ?? '—'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {metadata.away_team_name || 'Away'} (Net)
            </Typography>
          </Grid>
        </Grid>
      </Paper>

      {/* Scorecard Confirmation Section */}
      {matchResult && (
        <Paper elevation={2} sx={{ p: 3, mt: 2 }}>
          <Typography variant="h6" gutterBottom>
            Scorecard Confirmation
          </Typography>
          
          {matchResult.status === 'completed' ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'success.main' }}>
              <CheckCircleIcon />
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                <Typography>Match completed - Both teams have confirmed</Typography>
                {homeConfirmationDetails && (
                  <Typography variant="body2" color="text.secondary">
                    {getTeamLabel('home')}: Confirmed by {homeConfirmationDetails.confirmerName} on {homeConfirmationDetails.confirmedAt}
                  </Typography>
                )}
                {awayConfirmationDetails && (
                  <Typography variant="body2" color="text.secondary">
                    {getTeamLabel('away')}: Confirmed by {awayConfirmationDetails.confirmerName} on {awayConfirmationDetails.confirmedAt}
                  </Typography>
                )}
              </Box>
            </Box>
          ) : (
            <Grid container spacing={3}>
              {/* Home Team Confirmation */}
              <Grid item xs={12} md={6}>
                <Box sx={{ 
                  p: 2, 
                  border: '1px solid', 
                  borderColor: matchResult.home_confirmed_at ? 'success.main' : 'divider',
                  borderRadius: 1,
                  bgcolor: matchResult.home_confirmed_at ? 'success.light' : 'background.paper',
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    {matchResult.home_confirmed_at ? (
                      <CheckCircleIcon color="success" />
                    ) : (
                      <HourglassEmptyIcon color="action" />
                    )}
                    <Typography variant="subtitle1" fontWeight="bold">
                      {metadata.home_team_name || 'Home Team'}
                    </Typography>
                  </Box>
                  {matchResult.home_confirmed_at ? (
                    <Typography variant="body2" color="text.secondary">
                      {homeConfirmationDetails
                        ? `Confirmed by ${homeConfirmationDetails.confirmerName} on ${homeConfirmationDetails.confirmedAt}`
                        : `Confirmed ${new Date(matchResult.home_confirmed_at).toLocaleString()}`}
                    </Typography>
                  ) : (
                    <>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Awaiting confirmation
                      </Typography>
                      {(canConfirmForTeam === 'home' || canConfirmForTeam === 'both') && !isDirty && (
                        <Button
                          variant="contained"
                          color="primary"
                          size="small"
                          onClick={() => handleConfirmRequest('home')}
                          disabled={confirming}
                          startIcon={<CheckCircleIcon />}
                        >
                          {confirming ? 'Confirming...' : 'Confirm Home Scorecard'}
                        </Button>
                      )}
                      {isDirty && (canConfirmForTeam === 'home' || canConfirmForTeam === 'both') && (
                        <Typography variant="caption" color="warning.main">
                          Save changes before confirming
                        </Typography>
                      )}
                    </>
                  )}
                </Box>
              </Grid>

              {/* Away Team Confirmation */}
              <Grid item xs={12} md={6}>
                <Box sx={{ 
                  p: 2, 
                  border: '1px solid', 
                  borderColor: matchResult.away_confirmed_at ? 'success.main' : 'divider',
                  borderRadius: 1,
                  bgcolor: matchResult.away_confirmed_at ? 'success.light' : 'background.paper',
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    {matchResult.away_confirmed_at ? (
                      <CheckCircleIcon color="success" />
                    ) : (
                      <HourglassEmptyIcon color="action" />
                    )}
                    <Typography variant="subtitle1" fontWeight="bold">
                      {metadata.away_team_name || 'Away Team'}
                    </Typography>
                  </Box>
                  {matchResult.away_confirmed_at ? (
                    <Typography variant="body2" color="text.secondary">
                      {awayConfirmationDetails
                        ? `Confirmed by ${awayConfirmationDetails.confirmerName} on ${awayConfirmationDetails.confirmedAt}`
                        : `Confirmed ${new Date(matchResult.away_confirmed_at).toLocaleString()}`}
                    </Typography>
                  ) : (
                    <>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Awaiting confirmation
                      </Typography>
                      {(canConfirmForTeam === 'away' || canConfirmForTeam === 'both') && !isDirty && (
                        <Button
                          variant="contained"
                          color="secondary"
                          size="small"
                          onClick={() => handleConfirmRequest('away')}
                          disabled={confirming}
                          startIcon={<CheckCircleIcon />}
                        >
                          {confirming ? 'Confirming...' : 'Confirm Away Scorecard'}
                        </Button>
                      )}
                      {isDirty && (canConfirmForTeam === 'away' || canConfirmForTeam === 'both') && (
                        <Typography variant="caption" color="warning.main">
                          Save changes before confirming
                        </Typography>
                      )}
                    </>
                  )}
                </Box>
              </Grid>
            </Grid>
          )}
        </Paper>
      )}

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={closeSnackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={closeSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>

      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} disableEscapeKeyDown={confirming}>
        <DialogTitle>Confirm Scorecard</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to confirm the{' '}
            {confirmDialog.team === 'home' ? metadata.home_team_name || 'Home Team' : metadata.away_team_name || 'Away Team'}
            {' '}scorecard? This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeConfirmDialog} disabled={confirming}>Cancel</Button>
          <Button
            onClick={() => confirmDialog.team && confirmScorecard(confirmDialog.team)}
            variant="contained"
            color="primary"
            disabled={confirming || !confirmDialog.team}
          >
            {confirming ? 'Confirming...' : 'Confirm'}
          </Button>
        </DialogActions>
      </Dialog>

    </Box>
  );
};

export default SessionMatchScorecard;
