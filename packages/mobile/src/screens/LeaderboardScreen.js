import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { supabase, serviceFactory } from '../config/supabase';
import { useTheme } from '../contexts/ThemeContext';
import LeaderboardPlayersTab from './leaderboard/LeaderboardPlayersTab';
import LeaderboardTeamsTab from './leaderboard/LeaderboardTeamsTab';
import LeaderboardGamesTab from './leaderboard/LeaderboardGamesTab';
import NineAndNineStandingsTab from './leaderboard/NineAndNineStandingsTab';
import DivisionBoardTab from './leaderboard/DivisionBoardTab';

// Leaderboard Screen Component
export default function LeaderboardScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState('players'); // 'players' | 'teams' | 'games'
  const [leaderboardData, setLeaderboardData] = useState([]);
  const [teamLeaderboardData, setTeamLeaderboardData] = useState([]);
  const [teamWeeklyData, setTeamWeeklyData] = useState([]); // week-over-week match results
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(true);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState('All');
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [standingsRefreshKey, setStandingsRefreshKey] = useState(0);
  // 2027 "9 and 9" seasons show weekly-score standings instead of the classic tabs.
  const isNineAndNine = seasons.find(s => s.id === selectedSeasonId)?.scoring_version === 'nine_and_nine';
  useEffect(() => {
    if (!isNineAndNine && activeTab === 'week') setActiveTab('players');
  }, [isNineAndNine, activeTab]);
  const [currentSeason, setCurrentSeason] = useState(null);
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());
  const [expandedWeeks, setExpandedWeeks] = useState(new Set());
  const [halfSeasonView, setHalfSeasonView] = useState('combined'); // 'combined' | 'first' | 'second'
  const [seasonWeeks, setSeasonWeeks] = useState([]);
  const [isLoadingGames, setIsLoadingGames] = useState(false);
  const [gamesWeeks, setGamesWeeks] = useState([]);
  const [gamesSelectedWeek, setGamesSelectedWeek] = useState('');
  const [gamesPositionGroup, setGamesPositionGroup] = useState('all'); // 'all' | 'top3' | 'bottom3'

  // Sorting state (matches web Leaderboard page)
  const [playerSortField, setPlayerSortField] = useState('overall_rank');
  const [playerSortDirection, setPlayerSortDirection] = useState('asc');
  const [teamSortField, setTeamSortField] = useState('rank');
  const [teamSortDirection, setTeamSortDirection] = useState('asc');
  const [gamesPotPlayers, setGamesPotPlayers] = useState([]);
  const [gamesWeeklyScores, setGamesWeeklyScores] = useState([]);
  const [gamesKpWinners, setGamesKpWinners] = useState([]);

  const toggleWeek = (matchId) => {
    setExpandedWeeks(prev => {
      const next = new Set(prev);
      if (next.has(matchId)) { next.delete(matchId); } else { next.add(matchId); }
      return next;
    });
  };

  // Load leaderboard data function (moved outside useEffect to be accessible)
  const loadLeaderboard = async (seasonId = null) => {
    try {
      setIsLoadingLeaderboard(true);
      setError(null);
      
      const { data: allSeasons, error: seasonsError } = await supabase
        .from('seasons')
        .select('*, split_week_number')
        .order('created_at', { ascending: false });

      
      if (!seasonsError) {
        setSeasons(allSeasons || []);
      }

      // Find active season directly — no season_type filter
      const activeSeason = (allSeasons || []).find(s => s.is_active) || null;
      setCurrentSeason(activeSeason);
      
      // Determine which season to load
      const targetSeasonId = seasonId || selectedSeasonId || activeSeason?.id;
      
      let fullLeaderboard = [];
      
      if (targetSeasonId) {
        // Check if the target season is active (not just if it matches THE active season)
        const targetSeason = (allSeasons || []).find(s => s.id === targetSeasonId);
        const isHistoricalSeason = targetSeason ? !targetSeason.is_active : false;
        
        // For non-active seasons, always use player_season_recap
        if (isHistoricalSeason) {
          // Use direct RPC call to get historical player data
          const { data: historicalPlayers, error: historicalError } = await supabase
            .from('player_season_recap')
            .select('*')
            .eq('season_id', targetSeasonId)
            .order('total_points', { ascending: false });
          
          if (historicalError) {
            console.error('Error loading historical player data:', historicalError);
            fullLeaderboard = [];
          } else {
            // Transform historical data to match expected leaderboard format
            fullLeaderboard = historicalPlayers?.map((recap, index) => ({
              player_id: recap.player_id,
              player_name: recap.player_name,
              player_index: recap.position,
              team_id: recap.team_id,
              team_name: recap.team_name,
              team_position: recap.position,
              matches_played: recap.matches_played,
              matches_won: recap.wins,
              total_points: recap.total_points,
              average_points: recap.points_per_match,
              average_gross_score: recap.avg_gross,
              average_net_score: null, // Not available in historical data
              low_gross_score: null, // Not available in historical data
              low_net_score: null, // Not available in historical data
              player_position: recap.position,
              overall_rank: recap.final_rank_overall || (index + 1),
              rank: recap.final_rank_overall || (index + 1),
              // Additional historical fields
              wins: recap.wins,
              losses: recap.losses,
              ties: recap.ties,
              first_half_points: recap.first_half_points,
              second_half_points: recap.second_half_points,
              win_percentage: recap.matches_played > 0 
                ? Math.round((recap.wins / recap.matches_played) * 100 * 100) / 100 
                : 0,
              times_absent: recap.times_absent || 0,
            })) || [];
          }
        } else {
          // Active season: use get_player_leaderboard RPC (aggregates live from player_matches)
          let rpcRows = null;
          let rpcError = null;
          ({ data: rpcRows, error: rpcError } = await supabase
            .rpc('get_player_leaderboard', { season_id_param: targetSeasonId }));
          if (rpcError?.code === 'PGRST202') {
            console.warn('[LB] get_player_leaderboard not in schema cache — redeploy fix_get_player_leaderboard_position.sql');
          }
          if (rpcError) {
            console.error('Error loading get_player_leaderboard:', rpcError);
            fullLeaderboard = [];
          } else if (!rpcRows || rpcRows.length === 0) {
            fullLeaderboard = [];
          } else {
            fullLeaderboard = rpcRows.map((row, index) => ({
              player_id: row.player_id,
              player_name: row.player_name,
              team_id: row.team_id,
              team_name: row.team_name,
              team_position: row.team_position,
              matches_played: row.matches_played || 0,
              matches_won: row.matches_won || 0,
              total_points: row.total_points || 0,
              average_points: row.average_points || 0,
              average_gross_score: row.average_gross_score || 0,
              average_net_score: row.average_net_score || 0,
              low_gross_score: row.low_gross_score || null,
              low_net_score: row.low_net_score || null,
              player_position: row.team_position,
              overall_rank: row.overall_rank || (index + 1),
              rank: row.overall_rank || (index + 1),
              win_percentage: row.win_percentage || 0,
              times_absent: row.times_absent || 0,
              first_half_absences: row.first_half_absences || 0,
              second_half_absences: row.second_half_absences || 0,
            }));
          }
        }
      } else {
        // No season resolved — nothing to show
        fullLeaderboard = [];
      }
      
      setLeaderboardData(fullLeaderboard);
      
      // Update selected season if not already set
      if (targetSeasonId && !selectedSeasonId) {
        setSelectedSeasonId(targetSeasonId);
      }
      
    } catch (error) {
      console.error('Error loading full leaderboard:', error);
      setError('Unable to load leaderboard. Pull down to retry.');
      setLeaderboardData([]);
    } finally {
      setIsLoadingLeaderboard(false);
    }
  };

  // Load team leaderboard + week-over-week match results
  const loadTeamLeaderboard = async (seasonId = null) => {
    try {
      setIsLoadingTeams(true);
      const targetSeasonId = seasonId || selectedSeasonId || currentSeason?.id;
      if (!targetSeasonId) return;

      // Get team standings from the view (with split-season support)
      const { data: teamRows, error: teamError } = await supabase
        .from('team_leaderboard_view')
        .select(`
          team_id, team_name, 
          total_points, matches_won, matches_played, rank,
          has_split,
          first_half_points, first_half_wins, first_half_matches, first_half_rank,
          second_half_points, second_half_wins, second_half_matches, second_half_rank
        `)
        .eq('season_id', targetSeasonId)
        .order('rank', { ascending: true });

      // Also fetch season weeks for countdown calculation.
      // Include status so the banner can find the latest played (not just scheduled) week.
      // Match web's getSeasonWeeks logic: use the first match's status per week.
      const { data: weeksData } = await supabase
        .from('matches')
        .select('week_number, status')
        .eq('season_id', targetSeasonId)
        .order('week_number', { ascending: true });

      const weekStatusMap = new Map();
      (weeksData || []).forEach((row) => {
        if (row.week_number == null) return;
        // Only set status for the first match encountered per week (matches web logic)
        if (!weekStatusMap.has(row.week_number)) {
          weekStatusMap.set(row.week_number, row.status ?? null);
        }
      });
      const seasonWeeksWithStatus = Array.from(weekStatusMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([week_number, status]) => ({
          week_number,
          isPlayed: status === 'completed' || status === 'in_progress',
        }));
      setSeasonWeeks(seasonWeeksWithStatus);

      if (teamError) {
        console.error('Error loading team leaderboard:', teamError);
      } else {
        setTeamLeaderboardData(teamRows || []);
      }

      // Get week-over-week match results: completed matches with team names and scores
      const { data: matchRows, error: matchError } = await supabase
        .from('matches')
        .select(`
          id,
          week_number,
          date,
          home_team_id,
          away_team_id,
          home_team:teams!matches_home_team_id_fkey(id, name),
          away_team:teams!matches_away_team_id_fkey(id, name)
        `)
        .eq('season_id', targetSeasonId)
        .eq('status', 'completed')
        .order('week_number', { ascending: true });

      if (matchError) {
        console.error('Error loading match results:', matchError);
        setTeamWeeklyData([]);
        return;
      }

      if (!matchRows || matchRows.length === 0) {
        setTeamWeeklyData([]);
        return;
      }

      // For each match, calculate team scores from team_leaderboard_view logic
      // by querying player_matches directly
      const matchIds = matchRows.map(m => m.id);
      const { data: pmRows, error: pmError } = await supabase
        .from('player_matches')
        .select('match_id, player_id, points, opponent_points')
        .in('match_id', matchIds);

      if (pmError) {
        console.error('Error loading player match data:', pmError);
      }

      // Get team_players for all teams in these matches to map player -> team
      const allTeamIds = [...new Set(matchRows.flatMap(m => [m.home_team_id, m.away_team_id]))];
      const { data: tpRows, error: tpError } = await supabase
        .from('team_players')
        .select('player_id, team_id')
        .in('team_id', allTeamIds);

      if (tpError) {
        console.error('Error loading team player data:', tpError);
      }

      const tpMap = new Map(); // player_id -> team_id (for these specific teams)
      (tpRows || []).forEach(tp => tpMap.set(tp.player_id, tp.team_id));

      // Build week results
      const weeklyResults = matchRows.map(match => {
        const matchPms = (pmRows || []).filter(pm => pm.match_id === match.id);

        // Collect points per team
        const teamPoints = { [match.home_team_id]: [], [match.away_team_id]: [] };
        matchPms.forEach(pm => {
          const playerTeam = tpMap.get(pm.player_id);
          if (playerTeam === match.home_team_id || playerTeam === match.away_team_id) {
            if (pm.points != null) teamPoints[playerTeam].push(parseFloat(pm.points));
            // opponent goes to the other team
            const oppTeam = playerTeam === match.home_team_id ? match.away_team_id : match.home_team_id;
            if (pm.opponent_points != null) teamPoints[oppTeam].push(parseFloat(pm.opponent_points));
          }
        });

        // Best 4 of 6
        const best4 = (pts) => pts.sort((a, b) => b - a).slice(0, 4).reduce((s, p) => s + p, 0);
        const homeScore = best4([...teamPoints[match.home_team_id]]);
        const awayScore = best4([...teamPoints[match.away_team_id]]);

        return {
          match_id: match.id,
          week_number: match.week_number,
          date: match.date,
          home_team_id: match.home_team_id,
          home_team_name: match.home_team?.name || 'Home',
          away_team_id: match.away_team_id,
          away_team_name: match.away_team?.name || 'Away',
          home_score: homeScore,
          away_score: awayScore,
          winner: homeScore > awayScore ? 'home' : awayScore > homeScore ? 'away' : 'tie',
        };
      });

      setTeamWeeklyData(weeklyResults);
    } catch (err) {
      console.error('Error in loadTeamLeaderboard:', err);
    } finally {
      setIsLoadingTeams(false);
    }
  };

  // Load leaderboard data on component mount
  useEffect(() => {
    loadLeaderboard();
    const year = new Date().getFullYear();
    supabase
      .from('players')
      .select('id')
      .eq('year_joined', year)
      .then(({ data }) => setRookiePlayerIds(new Set((data ?? []).map(p => p.id))));
  }, []);

  // When the user switches between Combined / First / Second Half views,
  // reset the team sort field to that view's rank column so the list is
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

  // Load team data when tab switches to teams
  useEffect(() => {
    if (activeTab === 'teams' && teamLeaderboardData.length === 0) {
      loadTeamLeaderboard();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'games' && selectedSeasonId) {
      loadGamesData(selectedSeasonId);
    }
  }, [activeTab, selectedSeasonId]);

  useEffect(() => {
    if (activeTab !== 'games' || !selectedSeasonId || !gamesSelectedWeek || gamesPotPlayers.length === 0) {
      setGamesWeeklyScores([]);
      return;
    }
    loadGamesWeeklyScores();
  }, [activeTab, selectedSeasonId, gamesSelectedWeek, gamesPotPlayers]);

  useEffect(() => {
    if (activeTab !== 'games' || !selectedSeasonId || !gamesSelectedWeek) {
      setGamesKpWinners([]);
      return;
    }
    supabase.rpc('get_kp_winners', {
      p_season_id: selectedSeasonId,
      p_week_number: gamesSelectedWeek,
    }).then(({ data }) => {
      setGamesKpWinners((data ?? []).filter(w => w.player_name));
    });
  }, [activeTab, selectedSeasonId, gamesSelectedWeek]);

  const loadGamesData = async (seasonId = null) => {
    try {
      setIsLoadingGames(true);
      const targetSeasonId = seasonId || selectedSeasonId || currentSeason?.id;
      if (!targetSeasonId) return;

      const { data: sideGames, error: sideGamesError } = await supabase.rpc('get_player_side_games', {});

      if (sideGamesError) {
        console.error('Error fetching player side games:', sideGamesError);
        setGamesPotPlayers([]);
      } else {
        const potGameRecords = sideGames?.filter(sg => sg.in_pot_game) || [];

        const { data: teamPlayers } = await supabase
          .from('team_players')
          .select('player_id, position, teams!inner(id, name, season_id)')
          .eq('teams.season_id', targetSeasonId);

        const playerIds = potGameRecords.map(sg => sg.player_id);
        const { data: players } = await supabase
          .from('players')
          .select('id, name')
          .in('id', playerIds);

        const entries = potGameRecords.map(record => {
          const player = players?.find(p => p.id === record.player_id);
          const teamInfo = teamPlayers?.find(tp => tp.player_id === record.player_id);

          return {
            player_id: record.player_id,
            player_name: player?.name || 'Unknown',
            team_position: teamInfo?.position || null,
          };
        });

        setGamesPotPlayers(entries);
      }

      const { data: matches } = await supabase
        .from('matches')
        .select('week_number, date')
        .eq('season_id', targetSeasonId)
        .order('week_number', { ascending: true });

      const seenWeeks = new Map();
      (matches || []).forEach(match => {
        if (match.week_number != null && !seenWeeks.has(match.week_number)) {
          seenWeeks.set(match.week_number, match.date || null);
        }
      });

      const seasonWeeks = Array.from(seenWeeks.entries()).map(([weekNumber, date]) => ({
        week_number: weekNumber,
        label: `Week ${weekNumber}`,
        match_date: date,
      }));

      setGamesWeeks(seasonWeeks);
      if (seasonWeeks.length > 0) {
        const sortedWeeks = [...seasonWeeks].sort((a, b) => a.week_number - b.week_number);
        const latestWeek = sortedWeeks[sortedWeeks.length - 1];
        setGamesSelectedWeek(prev => prev || latestWeek.week_number);
      } else {
        setGamesSelectedWeek('');
      }
    } catch (err) {
      console.error('Error loading games tab data:', err);
    } finally {
      setIsLoadingGames(false);
    }
  };

  const loadGamesWeeklyScores = async () => {
    try {
      const matchesService = serviceFactory.getMatchesService();
      const matchesByWeek = await matchesService.getPlayerMatchesByWeek(selectedSeasonId, gamesSelectedWeek);
      const matchData = matchesByWeek.success ? matchesByWeek.data || [] : [];

      const playerMatchMap = new Map();
      const setPlayerScore = (playerId, grossScore, netScore, isAbsent = false) => {
        if (!playerId) return;
        const existing = playerMatchMap.get(playerId) || {};
        playerMatchMap.set(playerId, {
          ...existing,
          gross_score: grossScore ?? existing.gross_score ?? null,
          net_score: netScore ?? existing.net_score ?? null,
          is_absent: (existing.is_absent ?? false) || !!isAbsent,
        });
      };

      matchData.forEach((match) => {
        const playerGross = match.gross_score ?? match.player_gross_score ?? null;
        const playerNet = match.net_score ?? match.player_net_score ?? null;
        const oppGross = match.opponent_gross_score ?? null;
        const oppNet = match.opponent_net_score ?? null;
        const playerAbsent = match.player_absent ?? false;
        const opponentAbsent = match.opponent_absent ?? false;

        setPlayerScore(match.player_id, playerGross, playerNet, playerAbsent);
        setPlayerScore(match.opponent_id, oppGross, oppNet, opponentAbsent);
      });

      const hasAnyScores = Array.from(playerMatchMap.values()).some(
        (entry) => entry?.gross_score != null || entry?.net_score != null
      );

      if (!hasAnyScores) {
        const { data: fallbackRows, error: fallbackError } = await supabase
          .from('player_matches')
          .select(`
            player_id,
            opponent_id,
            gross_score,
            net_score,
            opponent_gross_score,
            opponent_net_score,
            player_absent,
            opponent_absent,
            matches!inner(season_id, week_number)
          `)
          .eq('matches.season_id', selectedSeasonId)
          .eq('matches.week_number', gamesSelectedWeek);

        if (fallbackError) {
          console.error('Error loading fallback weekly game scores:', fallbackError);
        } else {
          (fallbackRows || []).forEach((row) => {
            setPlayerScore(row.player_id, row.gross_score, row.net_score, row.player_absent);
            setPlayerScore(row.opponent_id, row.opponent_gross_score, row.opponent_net_score, row.opponent_absent);
          });
        }
      }

      const entries = gamesPotPlayers.map(player => {
        const match = playerMatchMap.get(player.player_id);
        return {
          player_id: player.player_id,
          player_name: player.player_name,
          team_position: player.team_position,
          gross_score: match?.gross_score ?? null,
          net_score: match?.net_score ?? null,
          is_absent: match?.is_absent ?? false,
        };
      });

      setGamesWeeklyScores(entries);
    } catch (err) {
      console.error('Error loading weekly game scores:', err);
      setGamesWeeklyScores([]);
    }
  };

  const positionFilteredGameEntries = useMemo(() => {
    if (gamesPositionGroup === 'all') return gamesWeeklyScores;
    const allowed = gamesPositionGroup === 'top3' ? [1, 2, 3] : [4, 5, 6];
    return gamesWeeklyScores.filter(e => allowed.includes(Number(e.team_position)));
  }, [gamesWeeklyScores, gamesPositionGroup]);

  const grossGamesLeaderboard = useMemo(() => {
    const eligible = positionFilteredGameEntries.filter(
      e => !e.is_absent && e.gross_score != null && Number(e.gross_score) > 0
    );
    const sorted = [...eligible].sort((a, b) => (a.gross_score ?? 999) - (b.gross_score ?? 999));
    return sorted.map((e, i) => ({ ...e, gross_position: i + 1 }));
  }, [positionFilteredGameEntries]);

  const netGamesLeaderboard = useMemo(() => {
    const eligible = positionFilteredGameEntries.filter(
      e => !e.is_absent && e.net_score != null && Number(e.net_score) > 0
    );
    const sorted = [...eligible].sort((a, b) => (a.net_score ?? 999) - (b.net_score ?? 999));
    return sorted.map((e, i) => ({ ...e, net_position: i + 1 }));
  }, [positionFilteredGameEntries]);

  // Handle season change
  const handleSeasonChange = (seasonId) => {
    setSelectedSeasonId(seasonId);
    setShowSeasonModal(false);
    loadLeaderboard(seasonId);
    loadTeamLeaderboard(seasonId);
  };

  // Get selected season name for display
  const selectedSeasonName = seasons.find(s => s.id === selectedSeasonId)?.name || 'Select Season';

  // Filter leaderboard by position if selected (only for team-based seasons)
  const filteredLeaderboard = currentSeason?.season_type !== 'individual' && selectedPosition && selectedPosition !== 'All'
    ? leaderboardData.filter(player => parseInt(player.team_position) === parseInt(selectedPosition))
    : leaderboardData;

  // Sort players according to the active sort field/direction (matches web)
  const sortedFilteredLeaderboard = useMemo(() => {
    return [...filteredLeaderboard].sort((a, b) => {
      let valA;
      let valB;
      switch (playerSortField) {
        case 'player_name':
          valA = a.player_name || '';
          valB = b.player_name || '';
          break;
        case 'total_points':
          valA = a.total_points || 0;
          valB = b.total_points || 0;
          break;
        case 'team_position':
          valA = a.team_position || 0;
          valB = b.team_position || 0;
          break;
        case 'overall_rank':
        default:
          valA = a.overall_rank ?? a.rank ?? 999;
          valB = b.overall_rank ?? b.rank ?? 999;
          break;
      }
      if (typeof valA === 'string') {
        return playerSortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return playerSortDirection === 'asc' ? valA - valB : valB - valA;
    });
  }, [filteredLeaderboard, playerSortField, playerSortDirection]);

  // Sort teams according to the active sort field/direction (matches web)
  const sortedTeamLeaderboard = useMemo(() => {
    return [...teamLeaderboardData].sort((a, b) => {
      const valA = a[teamSortField] ?? 0;
      const valB = b[teamSortField] ?? 0;
      if (typeof valA === 'string' && typeof valB === 'string') {
        return teamSortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return teamSortDirection === 'asc' ? valA - valB : valB - valA;
    });
  }, [teamLeaderboardData, teamSortField, teamSortDirection]);

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'players' && styles.activeTab]}
          onPress={() => setActiveTab('players')}
        >
          <Text style={[styles.tabText, activeTab === 'players' && styles.activeTabText]}>Players</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'teams' && styles.activeTab]}
          onPress={() => setActiveTab('teams')}
        >
          <Text style={[styles.tabText, activeTab === 'teams' && styles.activeTabText]}>Teams</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'games' && styles.activeTab]}
          onPress={() => setActiveTab('games')}
        >
          <Text style={[styles.tabText, activeTab === 'games' && styles.activeTabText]}>Games</Text>
        </TouchableOpacity>
        {isNineAndNine && (
          <TouchableOpacity
            style={[styles.tab, activeTab === 'week' && styles.activeTab]}
            onPress={() => setActiveTab('week')}
          >
            <Text style={[styles.tabText, activeTab === 'week' && styles.activeTabText]}>This Week</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Loading or Content */}
      {isLoadingLeaderboard && activeTab === 'players' ? (
        <LoadingSpinner text="Loading leaderboard..." color={colors.primary} />
      ) : (
        <ScrollView
          style={[CommonStyles.scrollContent, { backgroundColor: 'transparent' }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                setStandingsRefreshKey(k => k + 1);
                await Promise.all([
                  loadLeaderboard(selectedSeasonId || null),
                  loadTeamLeaderboard(selectedSeasonId || null),
                  loadGamesData(selectedSeasonId || null),
                ]);
                setRefreshing(false);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {/* Season Selector */}
          {seasons.length > 0 && (
            <View style={[CommonStyles.filterContainer, { marginBottom: Spacing.md }]}>
              <Text style={CommonStyles.filterLabel}>Season:</Text>
              <TouchableOpacity
                style={styles.seasonSelector}
                onPress={() => setShowSeasonModal(true)}
              >
                <Text style={styles.seasonSelectorText}>
                  {selectedSeasonName}
                  {seasons.find(s => s.id === selectedSeasonId)?.is_active ? ' (Active)' : ''}
                </Text>
                <Text style={styles.seasonSelectorArrow}>▼</Text>
              </TouchableOpacity>
            </View>
          )}

          {isNineAndNine && activeTab === 'week' ? (
            <DivisionBoardTab
              seasonId={selectedSeasonId}
              navigation={navigation}
              refreshKey={standingsRefreshKey}
            />
          ) : isNineAndNine && activeTab !== 'games' ? (
            <NineAndNineStandingsTab
              seasonId={selectedSeasonId}
              view={activeTab}
              navigation={navigation}
              refreshKey={standingsRefreshKey}
            />
          ) : activeTab === 'players' ? (
            <LeaderboardPlayersTab
              currentSeason={currentSeason}
              leaderboardData={leaderboardData}
              selectedPosition={selectedPosition}
              onSelectPosition={setSelectedPosition}
              error={error}
              filteredLeaderboard={filteredLeaderboard}
              sortedLeaderboard={sortedFilteredLeaderboard}
              playerSortField={playerSortField}
              playerSortDirection={playerSortDirection}
              onChangePlayerSort={setPlayerSortField}
              onChangePlayerSortDirection={setPlayerSortDirection}
              styles={styles}
              navigation={navigation}
              rookiePlayerIds={rookiePlayerIds}
              halfSeasonView={halfSeasonView}
            />
          ) : activeTab === 'teams' ? (
            <LeaderboardTeamsTab
              isLoadingTeams={isLoadingTeams}
              teamLeaderboardData={teamLeaderboardData}
              sortedTeamLeaderboard={sortedTeamLeaderboard}
              teamWeeklyData={teamWeeklyData}
              expandedWeeks={expandedWeeks}
              onToggleWeek={toggleWeek}
              colors={colors}
              styles={styles}
              currentSeason={currentSeason}
              seasonWeeks={seasonWeeks}
              halfSeasonView={halfSeasonView}
              onChangeHalfSeasonView={setHalfSeasonView}
              playerLeaderboardData={leaderboardData}
              teamSortField={teamSortField}
              teamSortDirection={teamSortDirection}
              onChangeTeamSort={setTeamSortField}
              onChangeTeamSortDirection={setTeamSortDirection}
            />
          ) : (
            <LeaderboardGamesTab
              isLoadingGames={isLoadingGames}
              gamesWeeks={gamesWeeks}
              gamesSelectedWeek={gamesSelectedWeek}
              onSelectWeek={setGamesSelectedWeek}
              gamesPositionGroup={gamesPositionGroup}
              onSelectPositionGroup={setGamesPositionGroup}
              gamesKpWinners={gamesKpWinners}
              grossGamesLeaderboard={grossGamesLeaderboard}
              netGamesLeaderboard={netGamesLeaderboard}
              styles={styles}
            />
          )}
        </ScrollView>
      )}

      {/* Season Selection Modal */}
      <Modal
        visible={showSeasonModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowSeasonModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Season</Text>
            <ScrollView style={styles.modalScrollView}>
              {seasons.map((season) => (
                <TouchableOpacity
                  key={season.id}
                  style={[
                    styles.seasonOption,
                    selectedSeasonId === season.id && styles.selectedSeasonOption
                  ]}
                  onPress={() => handleSeasonChange(season.id)}
                >
                  <Text style={[
                    styles.seasonOptionText,
                    selectedSeasonId === season.id && styles.selectedSeasonOptionText
                  ]}>
                    {season.name}
                    {season.is_active ? ' (Active)' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowSeasonModal(false)}
            >
              <Text style={styles.modalCloseButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  // Tabs
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    alignItems: 'center',
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: Typography.body,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  activeTabText: {
    color: colors.primary,
    fontWeight: '700',
  },
  // Games tab
  weekSelector: {
    marginBottom: Spacing.sm,
  },
  weekButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginRight: Spacing.sm,
    borderRadius: 8,
    backgroundColor: colors.backgroundSecondary,
  },
  weekButtonActive: {
    backgroundColor: colors.primary,
  },
  weekButtonText: {
    fontSize: Typography.body,
    color: colors.textSecondary,
  },
  weekButtonTextActive: {
    color: colors.textOnPrimary,
    fontWeight: '600',
  },
  kpCard: {
    marginBottom: Spacing.md,
  },
  kpTitle: {
    fontSize: Typography.h4,
    fontWeight: '700',
    marginBottom: Spacing.sm,
    color: colors.textPrimary,
  },
  kpChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border ?? colors.textSecondary + '44',
  },
  kpChipText: {
    fontSize: Typography.caption,
    color: colors.textPrimary,
  },
  leaderboardCard: {
    paddingHorizontal: 0,
    overflow: 'hidden',
  },
  dualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: Spacing.sm,
  },
  headerDivider: {
    height: 1,
    backgroundColor: colors.border ?? colors.textSecondary + '33',
    marginHorizontal: Spacing.sm,
    marginBottom: 2,
  },
  rankCol: {
    width: 32,
    alignItems: 'center',
  },
  nameCol: {
    flex: 1,
  },
  scoreCol: {
    width: 40,
    alignItems: 'flex-end',
  },
  centerDivider: {
    width: 1,
    height: 18,
    backgroundColor: colors.border ?? colors.textSecondary + '44',
    marginHorizontal: 6,
  },
  colHeader: {
    fontSize: Typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  rankText: {
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  entryName: {
    fontSize: 13,
    color: colors.primary,
  },
  scoreValue: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
    color: colors.textPrimary,
  },
  // Rank badge
  rankBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  rankBadgeText: {
    color: Colors.white,
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  // Section headers
  sectionHeader: {
    fontSize: Typography.h3,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
    marginTop: Spacing.xs,
  },
  // Match score rows
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  matchWeekHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  matchWeekLabel: {
    fontSize: Typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  matchScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  matchTeamBlock: {
    flex: 1,
    alignItems: 'flex-start',
    padding: Spacing.sm,
    borderRadius: 8,
  },
  matchTeamBlockRight: {
    alignItems: 'flex-end',
  },
  winnerBlock: {
    backgroundColor: 'rgba(34,197,94,0.1)',
  },
  matchTeamName: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  matchScore: {
    fontSize: Typography.lg,
    fontWeight: '800',
    color: colors.primary,
    marginTop: 2,
  },
  winBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#16a34a',
    marginTop: 2,
  },
  vsText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    fontWeight: '500',
    marginHorizontal: Spacing.xs,
  },
  tieText: {
    textAlign: 'center',
    fontSize: Typography.sm,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: Spacing.xs,
  },
  // Season selector
  seasonSelector: {
    backgroundColor: colors.cardBackground,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seasonSelectorText: {
    fontSize: Typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  seasonSelectorArrow: {
    fontSize: 12,
    color: colors.textSecondary,
    marginLeft: Spacing.xs,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalContent: {
    backgroundColor: colors.cardBackground,
    borderRadius: 12,
    padding: Spacing.lg,
    margin: Spacing.lg,
    maxHeight: '70%',
    minWidth: '80%',
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    zIndex: 10000,
  },
  modalTitle: {
    fontSize: Typography.h3,
    fontWeight: 'bold',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  modalScrollView: {
    maxHeight: 300,
  },
  seasonOption: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: 8,
    marginVertical: 2,
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: Spacing.xs,
  },
  selectedSeasonOption: {
    backgroundColor: colors.primary,
  },
  seasonOptionText: {
    fontSize: Typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    fontWeight: '500',
  },
  selectedSeasonOptionText: {
    color: Colors.white,
    fontWeight: 'bold',
  },
  modalCloseButton: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    backgroundColor: colors.border,
    borderRadius: 8,
    alignSelf: 'center',
  },
  modalCloseButtonText: {
    fontSize: Typography.body,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  positionGroupSelector: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  positionGroupButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundSecondary,
    minWidth: 64,
    alignItems: 'center',
  },
  positionGroupButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  positionGroupButtonText: {
    fontSize: Typography.caption,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  positionGroupButtonTextActive: {
    color: colors.textOnPrimary,
    fontWeight: '700',
  },
});
