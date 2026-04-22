import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Alert,
  Platform,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import HamburgerButton from '../components/ui/HamburgerButton';
import GlobalMenu from '../components/ui/GlobalMenu';
import { PlayerLink } from '../components/PlayerLink';
import { supabase } from '../config/supabase';
import { useTheme } from '../contexts/ThemeContext';
import { formatDateLocal } from '../utils/dateUtils';

// Leaderboard Screen Component
export default function LeaderboardScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState('players'); // 'players' | 'teams'
  const [leaderboardData, setLeaderboardData] = useState([]);
  const [teamLeaderboardData, setTeamLeaderboardData] = useState([]);
  const [teamWeeklyData, setTeamWeeklyData] = useState([]); // week-over-week match results
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(true);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState('All');
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [currentSeason, setCurrentSeason] = useState(null);
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());
  const [expandedWeeks, setExpandedWeeks] = useState(new Set());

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
        .select('*')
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
                : 0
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

      // Get team standings from the view
      const { data: teamRows, error: teamError } = await supabase
        .from('team_leaderboard_view')
        .select('team_id, team_name, total_points, matches_won, matches_played, rank')
        .eq('season_id', targetSeasonId)
        .order('rank', { ascending: true });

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

  // Load team data when tab switches to teams
  useEffect(() => {
    if (activeTab === 'teams' && teamLeaderboardData.length === 0) {
      loadTeamLeaderboard();
    }
  }, [activeTab]);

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

  const renderPlayersTab = () => {
    return (
    <>
      {/* Position Filter - always visible for team-based seasons when data exists */}
      {currentSeason?.season_type !== 'individual' && leaderboardData.length > 0 && (
        <View style={[CommonStyles.filterContainer, { marginBottom: Spacing.md }]}>
          <Text style={CommonStyles.filterLabel}>Position:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50 }}>
            {['All', '1', '2', '3', '4', '5', '6'].map((pos) => (
              <EnhancedButton
                key={pos}
                title={pos === 'All' ? 'All' : `Pos ${pos}`}
                variant={selectedPosition === pos ? 'primary' : 'outline'}
                size="small"
                onPress={() => setSelectedPosition(pos)}
                style={{ marginRight: Spacing.sm, minWidth: 60 }}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {error ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>Something went wrong</Text>
          <Text style={CommonStyles.emptyText}>{error}</Text>
        </View>
      ) : filteredLeaderboard.length === 0 && leaderboardData.length === 0 ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>🏌️ No Data Yet</Text>
          <Text style={CommonStyles.emptyText}>
            The leaderboard will populate as players complete matches and earn points.
          </Text>
        </View>
      ) : filteredLeaderboard.length === 0 ? (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>No Players at Position {selectedPosition}</Text>
          <Text style={CommonStyles.emptyText}>No players found for this position. Try a different filter.</Text>
        </View>
      ) : (
        filteredLeaderboard.map((player, index) => (
          <EnhancedCard
            key={`${player.player_id}-${index}`}
            style={[
              { marginBottom: Spacing.sm },
              Platform.OS === 'ios' ? { backgroundColor: 'rgba(255,255,255,0.62)' } : null,
            ]}
          >
            <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
              <View style={[CommonStyles.row, { flex: 1 }]}>
                <View style={styles.rankBadge}>
                  <Text style={styles.rankBadgeText}>#{player.rank != null && player.rank > 0 ? player.rank : index + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <PlayerLink
                    playerId={player.player_id}
                    playerName={player.player_name || 'Unknown Player'}
                    navigation={navigation}
                    isRookie={rookiePlayerIds.has(player.player_id)}
                  />
                  <Text style={CommonStyles.listItemDetails}>
                    {player.team_name ? `${player.team_name}` : ''}
                    {player.team_position ? ` · Pos ${player.team_position}` : ''}
                  </Text>
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>
                    {player.matches_played || 0} played · {player.matches_won || 0} wins
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[CommonStyles.listItemPointsText, { fontSize: Typography.lg, fontWeight: '700' }]}>
                  {player.total_points || 0}
                </Text>
                <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>pts</Text>
              </View>
            </View>
          </EnhancedCard>
        ))
      )}
    </>
  );
  };

  const renderTeamsTab = () => {
    if (isLoadingTeams) {
      return <LoadingSpinner text="Loading team standings..." color={Colors.primary} />;
    }
    return (
      <>
        {/* Team Standings */}
        {teamLeaderboardData.length > 0 && (
          <>
            <Text style={styles.sectionHeader}>Season Standings</Text>
            {teamLeaderboardData.map((team, index) => (
              <EnhancedCard
                key={team.team_id}
                style={[
                  { marginBottom: Spacing.sm },
                  Platform.OS === 'ios' ? { backgroundColor: 'rgba(255,255,255,0.62)' } : null,
                ]}
              >
                <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
                  <View style={[CommonStyles.row, { flex: 1 }]}>
                    <View style={[styles.rankBadge, { backgroundColor: index === 0 ? '#f59e0b' : Colors.primary }]}>
                      <Text style={styles.rankBadgeText}>#{team.rank || index + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[CommonStyles.listItemTitle, { fontWeight: '700' }]}>{team.team_name}</Text>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[CommonStyles.listItemPointsText, { fontSize: Typography.lg, fontWeight: '700' }]}>
                      {parseFloat(team.total_points || 0).toFixed(1)}
                    </Text>
                    <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>pts</Text>
                  </View>
                </View>
              </EnhancedCard>
            ))}
          </>
        )}

        {/* Week-over-week results — collapsible rows */}
        {teamWeeklyData.length > 0 && (
          <>
            <Text style={styles.sectionHeader}>Match Results</Text>
            {teamWeeklyData.map((match) => {
              const isExpanded = expandedWeeks.has(match.match_id);
              return (
                <View key={match.match_id} style={{ marginBottom: Spacing.sm }}>
                  {/* Collapsible week header */}
                  <TouchableOpacity
                    onPress={() => toggleWeek(match.match_id)}
                    style={[styles.weekHeader, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.matchWeekLabel, { flex: 0 }]}>Week {match.week_number}</Text>
                    <Text style={[CommonStyles.cardDetail, { flex: 1, marginHorizontal: Spacing.sm }]} numberOfLines={1}>
                      {match.home_team_name} vs {match.away_team_name}
                    </Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{isExpanded ? '▲' : '▼'}</Text>
                  </TouchableOpacity>

                  {/* Expanded score details */}
                  {isExpanded && (
                    <EnhancedCard size="sm" dense={true} style={{ marginTop: 2, marginBottom: 0 }}>
                      <View style={styles.matchScoreRow}>
                        <View style={[styles.matchTeamBlock, match.winner === 'home' && styles.winnerBlock]}>
                          <Text style={styles.matchTeamName} numberOfLines={1}>{match.home_team_name}</Text>
                          <Text style={styles.matchScore}>{match.home_score.toFixed(1)}</Text>
                          {match.winner === 'home' && <Text style={styles.winBadge}>WIN</Text>}
                        </View>
                        <Text style={styles.vsText}>vs</Text>
                        <View style={[styles.matchTeamBlock, styles.matchTeamBlockRight, match.winner === 'away' && styles.winnerBlock]}>
                          <Text style={styles.matchTeamName} numberOfLines={1}>{match.away_team_name}</Text>
                          <Text style={styles.matchScore}>{match.away_score.toFixed(1)}</Text>
                          {match.winner === 'away' && <Text style={styles.winBadge}>WIN</Text>}
                        </View>
                      </View>
                      {match.winner === 'tie' && <Text style={styles.tieText}>TIE</Text>}
                      {match.date && (
                        <Text style={[CommonStyles.cardDetail, { textAlign: 'center', marginTop: Spacing.xs, fontSize: Typography.xs }]}>
                          {formatDateLocal(match.date)}
                        </Text>
                      )}
                    </EnhancedCard>
                  )}
                </View>
              );
            })}
          </>
        )}

        {teamLeaderboardData.length === 0 && teamWeeklyData.length === 0 && (
          <View style={CommonStyles.emptyContainer}>
            <Text style={CommonStyles.emptyTitle}>No Team Data Yet</Text>
            <Text style={CommonStyles.emptyText}>Team standings will appear after matches are completed.</Text>
          </View>
        )}
      </>
    );
  };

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
      </View>

      {/* Loading or Content */}
      {isLoadingLeaderboard && activeTab === 'players' ? (
        <LoadingSpinner text="Loading leaderboard..." color={Colors.primary} />
      ) : (
        <ScrollView
          style={[CommonStyles.scrollContent, { backgroundColor: 'transparent' }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await Promise.all([
                  loadLeaderboard(selectedSeasonId || null),
                  loadTeamLeaderboard(selectedSeasonId || null),
                ]);
                setRefreshing(false);
              }}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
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

          {activeTab === 'players' ? renderPlayersTab() : renderTeamsTab()}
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

      {/* Local overlays to ensure visibility above native-stack modal on iOS */}
      {Platform.OS === 'ios' && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 2 }]}> 
          <HamburgerButton />
          <GlobalMenu />
        </View>
      )}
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
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: Typography.body,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  activeTabText: {
    color: Colors.primary,
    fontWeight: '700',
  },
  // Rank badge
  rankBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary,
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
    color: Colors.primary,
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
    backgroundColor: Colors.primary,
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
});
