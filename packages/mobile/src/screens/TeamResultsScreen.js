import React, { useState, useEffect, useMemo } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge from '../components/ui/StatusBadge';
import { RookieBadge } from '../components/ui/RookieBadge';
import { supabase } from '../config/supabase';
import { formatDateLocal } from '../utils/dateUtils';

const makeStyles = (colors) => StyleSheet.create({
  sectionCompact: {
    paddingVertical: Spacing.xs,
    marginVertical: 0,
  },
  sectionTight: {
    marginTop: 0,
    marginBottom: Spacing.xs,
  },
  compactPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  positionBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  positionNumber: {
    fontSize: Typography.md,
    fontWeight: 'bold',
    color: Colors.white,
  },
  compactPlayerSection: {
    flex: 1,
  },
  compactPlayerName: {
    fontSize: Typography.md,
    color: colors.textPrimary,
    fontWeight: '600',
    marginBottom: 2,
  },
  currentPlayer: {
    fontWeight: 'bold',
    color: Colors.primary,
  },
  compactPlayerDetails: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  compactPointsSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Spacing.md,
    minWidth: 60,
    justifyContent: 'center',
  },
  compactPointsValue: {
    fontSize: Typography.lg,
    fontWeight: 'bold',
    color: colors.textPrimary,
    minWidth: 20,
    textAlign: 'center',
  },
  winningPoints: {
    color: Colors.success,
  },
  compactPointsDivider: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    marginHorizontal: 4,
  },
  totalsHeader: {
    alignItems: 'center',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: Spacing.md,
  },
  totalsTitle: {
    fontSize: Typography.md,
    fontWeight: 'bold',
    color: Colors.primary,
  },
  totalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalSection: {
    alignItems: 'center',
    flex: 1,
  },
  totalTeamName: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  totalScore: {
    fontSize: Typography.xl,
    fontWeight: 'bold',
    color: Colors.primary,
  },
  totalDivider: {
    fontSize: Typography.lg,
    color: colors.textSecondary,
    marginHorizontal: Spacing.lg,
    fontWeight: 'bold',
  },
  noDataMessage: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
});

// Team Results Screen Component - Shows team vs team match details
export default function TeamResultsScreen({ navigation, route }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, player, playerData } = useAuth();
  const [teamMatches, setTeamMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [matchDetails, setMatchDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());

  // Get team ID from route params or player data
  const teamId = route?.params?.teamId || playerData?.teamInfo?.team_id;
  const teamName = route?.params?.teamName || playerData?.teamInfo?.team_name;
  
  // Load team matches and details
  const loadTeamMatches = async (refresh = false) => {
    try {
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      if (!teamId) {
        throw new Error('No team ID available');
      }

      // Get team matches by querying the matches table directly
      // This matches how the web app loads team match data
      const { data: matches, error: matchError } = await supabase
        .from('matches')
        .select(`
          id,
          date,
          week_number,
          status,
          home_team_id,
          away_team_id,
          home_team_score,
          away_team_score,
          home_teams:home_team_id(id, name),
          away_teams:away_team_id(id, name)
        `)
        .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
        .order('date', { ascending: false });

      if (matchError) {
        throw matchError;
      }
      
      // Transform and sort matches by week number (ascending, so Week 1 comes first)
      const transformedMatches = matches
        .map(match => ({
          id: match.id,
          date: match.date,
          week_number: match.week_number,
          opponent: match.home_team_id === teamId ? match.away_teams?.name : match.home_teams?.name,
          status: match.status
        }))
        .sort((a, b) => a.week_number - b.week_number); // Sort by week number ascending

      setTeamMatches(transformedMatches);

      // Auto-select initial match
      let initialMatchId = route?.params?.initialMatchId;
      
      if (!initialMatchId && transformedMatches.length > 0) {
        // Find most recent completed match, or earliest upcoming match
        const completedMatches = transformedMatches.filter(m => m.status === 'completed');
        const upcomingMatches = transformedMatches.filter(m => m.status !== 'completed');
        
        if (upcomingMatches.length > 0) {
          // Show next upcoming match
          initialMatchId = upcomingMatches[0].id;
        } else if (completedMatches.length > 0) {
          // Show most recent completed match (last in array since sorted ascending)
          initialMatchId = completedMatches[completedMatches.length - 1].id;
        } else {
          initialMatchId = transformedMatches[0].id;
        }
      }
      
      if (initialMatchId) {
        setSelectedMatch(initialMatchId);
        await loadMatchDetails(initialMatchId);
      } else {
        setSelectedMatch(null);
        setMatchDetails(null);
      }

    } catch (err) {
      console.error('Error loading team matches:', err);
      setError(err.message || 'Failed to load team matches');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  // Load detailed match information
  const loadMatchDetails = async (matchId) => {
    try {
      // Update selectedMatch state to reflect which match was clicked
      setSelectedMatch(matchId);
      
      setError(null);

      
      // Step 1: Get basic match information using RPC
      const { data: matchData, error: matchError } = await supabase
        .rpc('get_match_details', { p_match_id: matchId });

      if (matchError) {
        throw matchError;
      }

      if (!matchData || matchData.length === 0) {
        setMatchDetails(null);
        return;
      }

      const match = matchData[0];
      
      // Step 1.5: Get season information to determine season type
      const { data: seasonData, error: seasonError } = await supabase
        .from('seasons')
        .select('season_type')
        .eq('id', match.season_id)
        .single();
      
      if (!seasonError) {
        match.season_type = seasonData.season_type;
      }

      // Step 2: Get player matches data using RLS function instead of direct view access
      // This is where the actual player assignments are stored
      
      const { data: playerMatches, error: playerMatchError } = await supabase
        .rpc('get_player_matches_for_match', { p_match_id: matchId });

      if (playerMatchError) {
        // Don't throw - we can still show basic match info without player details
      }

      // Process the player matches data to extract both players from each row
      // Each row from the RLS function contains both player and opponent data
      // Use data as-is, like web app does (no transformation needed)
      const processedPlayerMatches = playerMatches || [];
      
      if (processedPlayerMatches.length === 0) {
        
        // Fallback for individual seasons: create player matches from team names
        if (match.season_type === 'individual') {
          
          // For individual seasons, team name = player name
          processedPlayerMatches.push({
            id: `${match.home_team_id}_player`,
            player_id: null, // We don't have player ID from match data
            player_name: match.home_team_name,
            player_handicap: null,
            position: 1,
            team_id: match.home_team_id,
            team_name: match.home_team_name,
            points: match.home_team_score || 0,
            gross_score: null,
            net_score: null,
            status: match.status,
            match_id: match.id,
            tee_id: match.tee_id
          });
          
          processedPlayerMatches.push({
            id: `${match.away_team_id}_player`,
            player_id: null,
            player_name: match.away_team_name,
            player_handicap: null,
            position: 1,
            team_id: match.away_team_id,
            team_name: match.away_team_name,
            points: match.away_team_score || 0,
            gross_score: null,
            net_score: null,
            status: match.status,
            match_id: match.id,
            tee_id: match.tee_id
          });
        }
      }

      // Combine match info with processed player matches
      setMatchDetails({
        ...match,
        player_matches: processedPlayerMatches
      });

    } catch (err) {
      console.error('Error loading match details:', err);
      console.error('Error details:', err.message, err.code, err.details);
      setError(`Failed to load match details: ${err.message || 'Unknown error'}`);
    }
  };

  // Initialize data loading
  useEffect(() => {
    loadTeamMatches();
    const year = new Date().getFullYear();
    supabase
      .from('players')
      .select('id')
      .eq('year_joined', year)
      .then(({ data }) => setRookiePlayerIds(new Set((data ?? []).map(p => p.id))));
  }, [teamId]);

  // Calculate season record from completed matches
  const calculateSeasonRecord = () => {
    if (!teamMatches || teamMatches.length === 0) return null;
    
    let wins = 0;
    let losses = 0;
    let ties = 0;
    
    teamMatches.forEach(match => {
      if (match.status !== 'completed') return;
      
      // We need match details with scores to determine win/loss
      // For now, we'll calculate this from available data
    });
    
    return { wins, losses, ties, total: wins + losses + ties };
  };

  // Format score display as gross/net without labels (e.g., 44/38)
  const formatScore = (grossScore, netScore) => {
    const hasGross = typeof grossScore === 'number' && isFinite(grossScore) && grossScore > 0;
    const hasNet = typeof netScore === 'number' && isFinite(netScore) && netScore > 0;
    if (!hasGross && !hasNet) return '-';
    const g = hasGross ? grossScore : '-';
    const n = hasNet ? netScore : '-';
    return `${g}/${n}`;
  };

  // Get match result for a team match
  const getMatchResult = (match) => {
    if (match.status !== 'completed') return { label: 'UP', color: colors.warning, icon: '⏳' };
    
    // For completed matches, we'd need scores to determine win/loss
    // This is a placeholder - in production, match results should be stored
    return { label: 'DONE', color: colors.success, icon: '✓' };
  };

  // Render match selection buttons
  const renderMatchSelector = () => {
    if (!teamMatches || teamMatches.length === 0) return null;

    return (
      <View style={[CommonStyles.section, { marginVertical: 0, paddingVertical: Spacing.xs }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {teamMatches.map((match) => {
            const result = getMatchResult(match);
            const isSelected = selectedMatch === match.id;
            
            return (
              <TouchableOpacity
                key={match.id}
                onPress={() => loadMatchDetails(match.id)}
                style={{
                  marginRight: Spacing.sm,
                  minWidth: 90,
                  paddingVertical: Spacing.sm,
                  paddingHorizontal: Spacing.md,
                  backgroundColor: isSelected ? colors.primary : colors.cardBackground,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: isSelected ? colors.primary : colors.border,
                  alignItems: 'center',
                }}
              >
                <Text style={{
                  fontSize: 14,
                  fontWeight: '700',
                  color: isSelected ? '#fff' : colors.textPrimary,
                }}>
                  Week {match.week_number}
                </Text>
                <Text 
                  numberOfLines={1}
                  style={{
                    fontSize: 11,
                    color: isSelected ? '#fff' : colors.textSecondary,
                    marginTop: 2,
                  }}
                >
                  vs {match.opponent}
                </Text>
                <View style={{
                  marginTop: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.3)' : result.color + '20',
                  borderRadius: 8,
                }}>
                  <Text style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: isSelected ? '#fff' : result.color,
                  }}>
                    {result.icon} {result.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  // Calculate best-N scores from a list of point values
  const calcBest4 = (pointsArr) => {
    const valid = pointsArr.filter(p => typeof p === 'number' && isFinite(p));
    if (valid.length === 0) return null;
    const sorted = [...valid].sort((a, b) => b - a);
    const best4 = sorted.slice(0, 4).reduce((s, v) => s + v, 0);
    const total = valid.reduce((s, v) => s + v, 0);
    return { best4, total, count: valid.length };
  };

  // Render team vs team header
  const renderMatchHeader = () => {
    if (!matchDetails) return null;

    const isCompleted = matchDetails.status === 'completed';

    // Deduplicate player matches (same logic as renderPlayerMatchups)
    const seenIds = new Set();
    const uniqueMatches = (matchDetails.player_matches || []).filter(pm => {
      if (seenIds.has(pm.id)) return false;
      seenIds.add(pm.id);
      return true;
    });

    const homePointsRaw = uniqueMatches.map(pm => pm.points).filter(p => p !== null && p !== undefined);
    const awayPointsRaw = uniqueMatches.map(pm => pm.opponent_points).filter(p => p !== null && p !== undefined);

    const homeScores = calcBest4(homePointsRaw);
    const awayScores = calcBest4(awayPointsRaw);

    const renderScore = (scores) => {
      if (!scores) return <Text style={[CommonStyles.cardValue, { fontSize: Typography.lg, fontWeight: 'bold' }]}>-</Text>;
      if (scores.count <= 4) {
        return (
          <Text style={[CommonStyles.cardValue, { fontSize: Typography.lg, fontWeight: 'bold' }]}>
            {scores.total % 1 === 0 ? scores.total : scores.total.toFixed(1)}
          </Text>
        );
      }
      return (
        <View style={{ alignItems: 'center' }}>
          <Text style={[CommonStyles.cardValue, { fontSize: Typography.lg, fontWeight: 'bold' }]}>
            {scores.best4 % 1 === 0 ? scores.best4 : scores.best4.toFixed(1)}
          </Text>
          <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>
            best 4 / {scores.total % 1 === 0 ? scores.total : scores.total.toFixed(1)}
          </Text>
        </View>
      );
    };

    return (
      <View style={[CommonStyles.section, { marginVertical: 0, paddingVertical: Spacing.xs }]}>
        <EnhancedCard priority={true} size="sm" dense={true} style={{ marginVertical: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[CommonStyles.cardTitle, { color: colors.textPrimary }]} numberOfLines={1} ellipsizeMode="tail">
                {matchDetails.home_team_name}
              </Text>
              {renderScore(homeScores)}
            </View>
            <View style={{ paddingHorizontal: Spacing.sm, alignItems: 'center' }}>
              <StatusBadge
                label={isCompleted ? 'FINAL' : 'IN PROGRESS'}
                status={isCompleted ? 'success' : 'info'}
                size="sm"
              />
              <Text style={[CommonStyles.cardDetail, { textAlign: 'center', marginTop: Spacing.xs }]}>
                {matchDetails.date ? formatDateLocal(matchDetails.date) : 'TBD'}
              </Text>
            </View>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[CommonStyles.cardTitle, { color: colors.textPrimary }]} numberOfLines={1} ellipsizeMode="tail">
                {matchDetails.away_team_name}
              </Text>
              {renderScore(awayScores)}
            </View>
          </View>
        </EnhancedCard>
      </View>
    );
  };

  // Render individual player matchups as mobile-friendly tiles
  const renderPlayerMatchups = () => {
    if (!matchDetails) return null;

    // Use RLS data as-is - each record contains both player and opponent info
    const playerMatches = matchDetails.player_matches || [];
    
    // Remove duplicates by using the first occurrence of each unique player match ID.
    // No team filter needed: get_player_matches_for_match is already scoped to this
    // match, and with the single-record-per-pair model each record covers both sides.
    const uniquePlayerMatches = [];
    const seenIds = new Set();

    playerMatches.forEach(pm => {
      if (!seenIds.has(pm.id)) {
        seenIds.add(pm.id);
        uniquePlayerMatches.push(pm);
      }
    });
    
    // Each RLS record is a complete matchup (player vs opponent)
    const playerPairs = uniquePlayerMatches.map(pm => ({
      playerMatch: pm,
      position: pm.position
    }));

    const isCompleted = matchDetails.status === 'completed';
    const hasPlayerData = matchDetails.player_matches && matchDetails.player_matches.length > 0;

    return (
      <View style={[CommonStyles.section, { marginVertical: 0, paddingVertical: Spacing.xs }]}>
        {/* Player vs Opponent Matchup Tiles */}
        {playerPairs.map((pair) => (
          <EnhancedCard
            key={pair.playerMatch?.id || `${pair.position}-${pair.playerMatch?.player_id || 'unknown'}`}
            size="sm"
            dense={true}
            style={{ marginVertical: 0, paddingVertical: 2 }}
            onPress={() => {
              // Use RLS data directly - each record has complete player and opponent info
              const pm = pair.playerMatch;
              
              if (pm?.id) {
                // Use complete RLS data for ScoringScreen
                const matchForScoring = {
                  // ScoringScreen expects match.id to be PLAYER_MATCH_ID
                  id: pm.id,
                  // Preserve actual league match id separately if needed
                  match_id: pm.match_id,
                  player_match_id: pm.id,
                  status: pm.status,
                  tee_id: pm.player_tee_id, // Use player's tee ID
                  readOnly: isCompleted,
                  // Essential match details
                  course_id: matchDetails?.course_id,
                  course_name: matchDetails?.course_name,
                  nine_played: pm.nine_played,
                  date: matchDetails?.date,
                  season_id: matchDetails?.season_id,
                  // PLAYER DATA - Required by ScoringScreen
                  player_id: pm.player_id,
                  player_name: pm.player_name,
                  player_handicap: pm.player_handicap,
                  // OPPONENT DATA - Required by ScoringScreen
                  opponent_id: pm.opponent_id,
                  opponent_name: pm.opponent_name,
                  opponent_handicap: pm.opponent_handicap
                };

                navigation.navigate('ScoringScreen', { match: matchForScoring });
              }
            }}
          >
            {/* Compact single-row layout */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {/* Player */}
              <View style={{ flex: 1, marginRight: Spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={[CommonStyles.cardTitle, { fontSize: Typography.sm, color: colors.textPrimary }]} numberOfLines={1} ellipsizeMode="tail">
                    {pair.playerMatch?.player_name || 'TBD'}
                  </Text>
                  {pair.playerMatch?.player_id && rookiePlayerIds.has(pair.playerMatch.player_id) && <RookieBadge size={14} />}
                </View>
                {pair.playerMatch && (
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]} numberOfLines={2}>
                    HCP {pair.playerMatch.player_handicap} {'\n'} 
                    Points: {pair.playerMatch.points || 0}
                  </Text>
                )}
              </View>
              {/* Center score pill */}
              <View style={{ paddingHorizontal: Spacing.sm }}>
                <Text style={[CommonStyles.cardDetail, { fontSize: Typography.sm }]}>
                  {formatScore(pair.playerMatch?.gross_score, pair.playerMatch?.net_score)}
                  {' '}
                  vs
                  {' '}
                  {formatScore(pair.playerMatch?.opponent_gross_score, pair.playerMatch?.opponent_net_score)}
                </Text>
              </View>
              {/* Opponent */}
              <View style={{ flex: 1, marginLeft: Spacing.sm, alignItems: 'flex-end' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                  {pair.playerMatch?.opponent_id && rookiePlayerIds.has(pair.playerMatch.opponent_id) && <RookieBadge size={14} />}
                  <Text style={[CommonStyles.cardTitle, { fontSize: Typography.sm, color: colors.textPrimary, textAlign: 'right' }]} numberOfLines={1} ellipsizeMode="tail">
                    {pair.playerMatch?.opponent_name || 'TBD'}
                  </Text>
                </View>
                {pair.playerMatch && (
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs, textAlign: 'right' }]} numberOfLines={2}>
                    HCP {pair.playerMatch.opponent_handicap} {'\n'}
                    Points: {pair.playerMatch.opponent_points || 0}
                  </Text>
                )}
              </View>
            </View>
          </EnhancedCard>
        ))}
      </View>
    );
  };

  // Loading state
  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <LoadingSpinner text="Loading team results..." color={Colors.primary} />
      </View>
    );
  }

  // Error state
  if (error) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <View style={CommonStyles.centerContainer}>
          <Text style={CommonStyles.errorText}>{error}</Text>
          <TouchableOpacity
            style={CommonStyles.buttonPrimary}
            onPress={() => loadTeamMatches()}
          >
            <Text style={CommonStyles.buttonTextPrimary}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />

      <ScrollView
        style={{ backgroundColor: colors.backgroundSecondary }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadTeamMatches(true)}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Inline Error Display */}
        {error && (
          <View style={[CommonStyles.section, { backgroundColor: colors.cardBackground, margin: Spacing.md }]}>
            <Text style={{ color: Colors.error, textAlign: 'center' }}>{error}</Text>
            <TouchableOpacity
              style={[CommonStyles.buttonPrimary, { marginTop: Spacing.md }]}
              onPress={() => loadMatchDetails(selectedMatch)}
            >
              <Text style={CommonStyles.buttonTextPrimary}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {renderMatchSelector()}
        {renderMatchHeader()}
        {renderPlayerMatchups()}
      </ScrollView>
    </View>
  );
}

