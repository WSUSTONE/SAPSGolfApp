import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  SportsGolf as GolfIcon,
  Lock as LockIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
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

  const serviceFactory = useMemo(() => ServiceFactory.create(supabase), [supabase]);

  // Check if current user can edit scores (admin mode enabled or player in the match)
  const canEdit = useMemo(() => {
    // Admin mode enabled (user is admin AND has toggled admin mode on)
    if (isAdmin && adminModeEnabled) return true;
    
    // If no current player linked, can't edit
    if (!currentPlayer?.id) return false;
    
    // Check if current player is in this match
    const matchPlayerIds = playerScores.map(ps => ps.playerId);
    return matchPlayerIds.includes(currentPlayer.id);
  }, [isAdmin, adminModeEnabled, currentPlayer, playerScores]);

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

        // Fetch day schedule for context (include course info)
        const { data: dayData } = await supabase
          .from('tournament_days')
          .select('*, sessions:tournament_sessions(*), course:courses(*)')
          .eq('id', matchData.tournament_day_id)
          .single();

        if (dayData) {
          setDaySchedule(dayData as TournamentDaySchedule);
        }

        // Fetch course holes if course_id exists
        // We need unique holes (one per hole number) for the header row
        const courseId = matchData.course_id || dayData?.course_id;
        if (courseId) {
          const { data: holesData } = await supabase
            .from('course_data')
            .select('*')
            .eq('course_id', courseId)
            .order('hole_number');
          if (holesData) {
            // Deduplicate by hole_number (take first occurrence which has par info)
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

        // Initialize player scores from metadata
        const metadata = (matchData.metadata || {}) as TournamentSessionMatchMetadata;
        const homePlayers: TournamentSessionMatchPlayerMetadata[] = metadata.home_players || [];
        const awayPlayers: TournamentSessionMatchPlayerMetadata[] = metadata.away_players || [];

        // Fetch player names if not in metadata
        const allPlayerIds = [...homePlayers, ...awayPlayers]
          .map(p => p.player_id)
          .filter(Boolean) as string[];
        
        let playerNamesMap: Record<string, string> = {};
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
        
        // Build a map of tee names from player metadata as fallback
        const teeNamesFromMetadata: Record<string, string> = {};
        for (const p of allPlayers) {
          if (p.tee_id && p.tee_name) {
            teeNamesFromMetadata[p.tee_id] = p.tee_name;
          }
        }

        // Fetch tee-specific hole data for each tee
        const teeDataMap: Record<string, TeeInfo> = {};
        if (uniqueTeeIds.length > 0 && courseId) {
          // Fetch hole data filtered by course AND tee
          const { data: teeHolesData } = await supabase
            .from('course_data')
            .select('*')
            .eq('course_id', courseId)
            .in('tee_id', uniqueTeeIds)
            .order('hole_number');

          // Also fetch tee names from tees table
          const { data: teesData } = await supabase
            .from('tees')
            .select('id, name')
            .in('id', uniqueTeeIds);

          const teeNames: Record<string, string> = {};
          if (teesData) {
            for (const tee of teesData) {
              teeNames[tee.id] = tee.name;
            }
          }

          if (teeHolesData && teeHolesData.length > 0) {
            for (const hole of teeHolesData as any[]) {
              const teeId = hole.tee_id;
              if (!teeId) continue;
              
              if (!teeDataMap[teeId]) {
                teeDataMap[teeId] = {
                  id: teeId,
                  name: teeNames[teeId] || teeNamesFromMetadata[teeId] || 'Unknown Tee',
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
            // Fallback: If no tee-specific data, create entries from metadata
            for (const teeId of uniqueTeeIds) {
              teeDataMap[teeId] = {
                id: teeId,
                name: teeNames[teeId] || teeNamesFromMetadata[teeId] || 'Unknown Tee',
                holes: [],
                totalYardage: 0,
              };
            }
          }
        }
        setTeeData(teeDataMap);

        // Calculate adjusted handicap based on match format
        const matchFormat = matchData.match_format || '';
        const getAdjustedHandicap = (handicap: number | null): number | null => {
          if (handicap === null) return null;
          let multiplier = 1.0;
          switch (matchFormat) {
            case 'shamble':
              multiplier = 0.80;
              break;
            case 'best_ball':
            case 'fourball':
              multiplier = 0.85;
              break;
            case 'singles':
            case 'individual':
              multiplier = 1.0;
              break;
            default:
              multiplier = 1.0;
          }
          return Math.round(handicap * multiplier);
        };

        const initialScores: MatchPlayerScore[] = [
          ...homePlayers.map((p) => {
            const handicap = p.handicap ?? p.index ?? null;
            return {
              tournamentPlayerId: p.tournament_player_id || '',
              playerId: p.player_id || '',
              playerName: p.name || playerNamesMap[p.player_id || ''] || 'Player',
              teamSide: 'home' as const,
              handicap,
              adjustedHandicap: p.adjusted_index ?? getAdjustedHandicap(handicap),
              teeId: p.tee_id || null,
              teeName: p.tee_name || (p.tee_id ? teeDataMap[p.tee_id]?.name : null) || null,
              holeScores: holeScoresByPlayer[p.player_id || ''] || {},
              grossTotal: playerTotalsByPlayer[p.player_id || '']?.gross ?? null,
              netTotal: playerTotalsByPlayer[p.player_id || '']?.net ?? null,
            };
          }),
          ...awayPlayers.map((p) => {
            const handicap = p.handicap ?? p.index ?? null;
            return {
              tournamentPlayerId: p.tournament_player_id || '',
              playerId: p.player_id || '',
              playerName: p.name || playerNamesMap[p.player_id || ''] || 'Player',
              teamSide: 'away' as const,
              handicap,
              adjustedHandicap: p.adjusted_index ?? getAdjustedHandicap(handicap),
              teeId: p.tee_id || null,
              teeName: p.tee_name || (p.tee_id ? teeDataMap[p.tee_id]?.name : null) || null,
              holeScores: holeScoresByPlayer[p.player_id || ''] || {},
              grossTotal: playerTotalsByPlayer[p.player_id || '']?.gross ?? null,
              netTotal: playerTotalsByPlayer[p.player_id || '']?.net ?? null,
            };
          }),
        ];

        setPlayerScores(initialScores);
      } catch (error) {
        console.error('Error fetching session match data:', error);
        showSnackbar('Error loading session match data', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [tournamentId, sessionMatchId, supabase, serviceFactory]);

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
          case 'scramble': return 0.35; // Low player gets 35%, high gets 15%
          default: return 1.0;
        }
      };

      // Save each player's scores
      for (const player of playerScores) {
        if (!player.playerId) continue;

        // Find the player's metadata for tee info
        const playerMeta = allMetadataPlayers.find(p => p.player_id === player.playerId);
        const teamId = player.teamSide === 'home' ? sessionMatch.home_team_id : sessionMatch.away_team_id;

        // Upsert player match score summary with full handicap/tee snapshot
        const { error: playerError } = await (supabase as any)
          .from('tournament_player_match_scores')
          .upsert(
            {
              session_match_id: sessionMatchId,
              tournament_id: tournamentId,
              player_id: player.playerId,
              tournament_player_id: player.tournamentPlayerId || null,
              team_id: teamId,
              team_side: player.teamSide,
              // Handicap snapshot
              handicap_index: player.handicap,
              adjusted_handicap: player.adjustedHandicap,
              adjustment_percentage: playerMeta?.adjustment_percentage ?? getAdjustmentPercentage(handicapFormat),
              course_handicap: player.adjustedHandicap, // For now, adjusted = course handicap
              // Tee snapshot
              tee_id: player.teeId,
              tee_name: player.teeName || playerMeta?.tee_name,
              tee_slope: playerMeta?.tee_slope,
              tee_rating: playerMeta?.tee_rating,
              // Scores
              gross_total: player.grossTotal,
              net_total: player.netTotal,
            },
            { onConflict: 'session_match_id,player_id' }
          );

        if (playerError) {
          console.error('Error saving player score:', playerError);
          throw playerError;
        }

        // Upsert hole-by-hole scores with net score calculation
        const adjHcp = player.adjustedHandicap ?? 0;
        for (const [holeNum, score] of Object.entries(player.holeScores)) {
          if (score === null) continue;

          const holeNumber = parseInt(holeNum, 10);
          // Find the hole's stroke index to determine if player gets a stroke
          const hole = courseHoles.find(h => h.hole_number === holeNumber);
          const strokeIndex = hole?.stroke_index ?? holeNumber;
          const getsStroke = adjHcp >= strokeIndex;
          const strokesReceived = getsStroke ? 1 : 0;
          const netScore = score - strokesReceived;

          const { error: holeError } = await (supabase as any)
            .from('tournament_hole_scores')
            .upsert(
              {
                tournament_id: tournamentId,
                session_match_id: sessionMatchId,
                player_id: player.playerId,
                tournament_player_id: player.tournamentPlayerId || null,
                team_id: teamId,
                team_side: player.teamSide,
                hole_number: holeNumber,
                gross_score: score,
                net_score: netScore,
                strokes_received: strokesReceived,
                is_team_score: false,
              },
              { onConflict: 'session_match_id,player_id,hole_number,is_team_score' }
            );

          if (holeError) {
            console.error('Error saving hole score:', holeError);
            throw holeError;
          }
        }
      }

      // Calculate team totals and save match result
      const homePlayers = playerScores.filter((p) => p.teamSide === 'home');
      const awayPlayers = playerScores.filter((p) => p.teamSide === 'away');

      // For best_ball/shamble formats, use best net score per hole
      // For other formats, sum all player scores
      let homeGross = 0;
      let homeNet = 0;
      let awayGross = 0;
      let awayNet = 0;

      if (handicapFormat === 'best_ball' || handicapFormat === 'shamble') {
        // Best ball: take lowest net score per hole for each team
        for (const hole of courseHoles) {
          const holeNum = hole.hole_number;
          
          // Home team best net
          let bestHomeGross: number | null = null;
          let bestHomeNet: number | null = null;
          for (const p of homePlayers) {
            const gross = p.holeScores[holeNum];
            if (gross == null) continue;
            const adjHcp = p.adjustedHandicap ?? 0;
            const getsStroke = adjHcp >= hole.stroke_index;
            const net = gross - (getsStroke ? 1 : 0);
            if (bestHomeNet === null || net < bestHomeNet) {
              bestHomeNet = net;
              bestHomeGross = gross;
            }
          }
          if (bestHomeGross !== null) homeGross += bestHomeGross;
          if (bestHomeNet !== null) homeNet += bestHomeNet;
          
          // Away team best net
          let bestAwayGross: number | null = null;
          let bestAwayNet: number | null = null;
          for (const p of awayPlayers) {
            const gross = p.holeScores[holeNum];
            if (gross == null) continue;
            const adjHcp = p.adjustedHandicap ?? 0;
            const getsStroke = adjHcp >= hole.stroke_index;
            const net = gross - (getsStroke ? 1 : 0);
            if (bestAwayNet === null || net < bestAwayNet) {
              bestAwayNet = net;
              bestAwayGross = gross;
            }
          }
          if (bestAwayGross !== null) awayGross += bestAwayGross;
          if (bestAwayNet !== null) awayNet += bestAwayNet;
        }
      } else {
        // Standard: sum all player totals
        homeGross = homePlayers.reduce((sum, p) => sum + (p.grossTotal ?? 0), 0);
        homeNet = homePlayers.reduce((sum, p) => sum + (p.netTotal ?? 0), 0);
        awayGross = awayPlayers.reduce((sum, p) => sum + (p.grossTotal ?? 0), 0);
        awayNet = awayPlayers.reduce((sum, p) => sum + (p.netTotal ?? 0), 0);
      }

      // Determine winner (lower net wins)
      let winningTeamId: string | null = null;
      let homePoints = 0;
      let awayPoints = 0;
      const pointsAvailable = sessionMatch.points_per_match || 1;

      if (homeNet < awayNet) {
        winningTeamId = sessionMatch.home_team_id;
        homePoints = pointsAvailable;
      } else if (awayNet < homeNet) {
        winningTeamId = sessionMatch.away_team_id;
        awayPoints = pointsAvailable;
      } else {
        // Tie - split points
        homePoints = pointsAvailable / 2;
        awayPoints = pointsAvailable / 2;
      }

      // Upsert match result
      const { error: resultError } = await (supabase as any)
        .from('tournament_match_results')
        .upsert(
          {
            session_match_id: sessionMatchId,
            tournament_id: tournamentId,
            match_format: sessionMatch.match_format,
            handicap_format: handicapFormat,
            home_team_id: sessionMatch.home_team_id,
            home_team_gross: homeGross || null,
            home_team_net: homeNet || null,
            home_team_handicap: metadata.scoring?.home_team_handicap ?? null,
            away_team_id: sessionMatch.away_team_id,
            away_team_gross: awayGross || null,
            away_team_net: awayNet || null,
            away_team_handicap: metadata.scoring?.away_team_handicap ?? null,
            winning_team_id: winningTeamId,
            home_team_points: homePoints,
            away_team_points: awayPoints,
            points_available: pointsAvailable,
            status: 'completed',
            completed_at: new Date().toISOString(),
          },
          { onConflict: 'session_match_id' }
        );

      if (resultError) {
        console.error('Error saving match result:', resultError);
        throw resultError;
      }

      // Save player points for this match
      // Each player on the winning/tying team gets the team's points recorded
      for (const player of playerScores) {
        if (!player.playerId) continue;
        
        const isHomeTeam = player.teamSide === 'home';
        const teamId = isHomeTeam ? sessionMatch.home_team_id : sessionMatch.away_team_id;
        const playerPoints = isHomeTeam ? homePoints : awayPoints;

        const { error: pointsError } = await (supabase as any)
          .from('tournament_player_points')
          .upsert(
            {
              tournament_id: tournamentId,
              team_id: teamId,
              player_id: player.playerId,
              session_match_id: sessionMatchId,
              points_source: 'team',
              points: playerPoints,
              metadata: {
                match_format: sessionMatch.match_format,
                gross_total: player.grossTotal,
                net_total: player.netTotal,
              },
            },
            { onConflict: 'tournament_id,player_id,session_match_id,points_source' }
          );

        if (pointsError) {
          console.error('Error saving player points:', pointsError);
          // Don't throw - points tracking is secondary to score saving
        }
      }

      showSnackbar('Scores saved successfully', 'success');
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

  const handicapFormat = useMemo(() => {
    if (!sessionMatch?.match_format) return 'individual';
    return getHandicapFormatFromMatchFormat(sessionMatch.match_format);
  }, [sessionMatch?.match_format]);

  const metadata = useMemo(() => {
    return (sessionMatch?.metadata || {}) as TournamentSessionMatchMetadata;
  }, [sessionMatch?.metadata]);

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
          <Button
            variant="contained"
            color="primary"
            startIcon={<SaveIcon />}
            onClick={handleSaveScores}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Scores'}
          </Button>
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
              label={sessionMatch.match_format}
              size="small"
              color="primary"
              variant="outlined"
            />
            <Typography variant="caption" display="block" color="text.secondary">
              Handicap: {handicapFormat}
            </Typography>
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
              {(daySchedule as any)?.day_name || 'Day'} - Match #{sessionMatch.sequence_number}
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
                <Typography variant="h6" color="primary">
                  {homeTeamHandicap ?? '—'}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary">
                  Away Team Handicap
                </Typography>
                <Typography variant="h6" color="secondary">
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
                <TableRow sx={{ bgcolor: 'primary.light' }}>
                  <TableCell 
                    rowSpan={2} 
                    sx={{ 
                      fontSize: '0.75rem', 
                      fontWeight: 'bold',
                      bgcolor: 'primary.main',
                      color: 'primary.contrastText',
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
                  <TableCell rowSpan={2} align="center" sx={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'primary.main', verticalAlign: 'middle', bgcolor: 'white' }}>
                    {homePlayers[0]?.grossTotal && homeTeamHandicap 
                      ? homePlayers[0].grossTotal - homeTeamHandicap 
                      : '—'}
                  </TableCell>
                </TableRow>
                <TableRow sx={{ bgcolor: 'primary.light' }}>
                  {/* Player names shown in first cell via rowSpan, scores via rowSpan */}
                </TableRow>
                {/* Player names sub-row */}
                <TableRow sx={{ bgcolor: 'rgba(25, 118, 210, 0.08)' }}>
                  <TableCell colSpan={courseHoles.length + 3} sx={{ fontSize: '0.7rem', color: 'text.secondary', py: 0.5 }}>
                    {homePlayers.map(p => p.playerName).join(' & ')}
                  </TableCell>
                </TableRow>

                {/* Away Team - 2 rows for players, 1 score row */}
                <TableRow sx={{ bgcolor: 'secondary.light' }}>
                  <TableCell 
                    rowSpan={2} 
                    sx={{ 
                      fontSize: '0.75rem', 
                      fontWeight: 'bold',
                      bgcolor: 'secondary.main',
                      color: 'secondary.contrastText',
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
                  <TableCell rowSpan={2} align="center" sx={{ fontSize: '0.85rem', fontWeight: 'bold', color: 'secondary.main', verticalAlign: 'middle', bgcolor: 'white' }}>
                    {awayPlayers[0]?.grossTotal && awayTeamHandicap 
                      ? awayPlayers[0].grossTotal - awayTeamHandicap 
                      : '—'}
                  </TableCell>
                </TableRow>
                <TableRow sx={{ bgcolor: 'secondary.light' }}>
                  {/* Player names shown in first cell via rowSpan, scores via rowSpan */}
                </TableRow>
                {/* Player names sub-row */}
                <TableRow sx={{ bgcolor: 'rgba(156, 39, 176, 0.08)' }}>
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
                        {player.handicap ?? '—'}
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
                        {player.handicap ?? '—'}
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
    </Box>
  );
};

export default SessionMatchScorecard;
