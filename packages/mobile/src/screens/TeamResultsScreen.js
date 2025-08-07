import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';

// Team Results Screen Component - Shows team vs team match details
export default function TeamResultsScreen({ navigation, route }) {
  const { user, player, playerData } = useAuth();
  const [teamMatches, setTeamMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [matchDetails, setMatchDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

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

      // Import the supabase client directly
      const { default: supabase } = await import('../config/supabase');

      console.log('Loading team matches for team ID:', teamId);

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
        console.error('Error loading team matches:', matchError);
        throw matchError;
      }

      console.log('Team matches loaded:', matches?.length || 0);
      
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

      console.log('📅 Matches sorted by week:', transformedMatches.map(m => `Week ${m.week_number}: ${m.opponent}`));
      setTeamMatches(transformedMatches);

      // Don't auto-load any match - let user choose which week to view
      console.log('🎯 Ready to view team results - select a week from the match selector');
      setSelectedMatch(null); // Clear any previous selection
      setMatchDetails(null);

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
      console.log('Loading match details for match ID:', matchId);

      // Import the supabase client directly
      const { default: supabase } = await import('../config/supabase');

      // Step 1: Get basic match information using RPC
      const { data: matchData, error: matchError } = await supabase
        .rpc('get_match_details', { p_match_id: matchId });

      if (matchError) {
        console.error('Error loading match details:', matchError);
        throw matchError;
      }

      if (!matchData || matchData.length === 0) {
        console.log('No match data returned from RPC');
        setMatchDetails(null);
        return;
      }

      const match = matchData[0];
      console.log('Basic match details loaded:', match);

      // Step 2: Get player matches data using player_matches_extended view
      // This is where the actual player assignments are stored
      
      // First, let's debug what's actually in the view for this match
      console.log('🔍 DEBUG: Checking all player_matches_extended records for match:', matchId);
      const { data: debugData, error: debugError } = await supabase
        .from('player_matches_extended')
        .select('*')
        .eq('match_id', matchId);
      
      console.log('🔍 DEBUG: Raw player_matches_extended data:', debugData);
      console.log('🔍 DEBUG: Error (if any):', debugError);
      
      // Also check if there are ANY records in player_matches_extended
      const { data: allRecords, error: allError } = await supabase
        .from('player_matches_extended')
        .select('match_id, player_name, position')
        .limit(5);
      
      console.log('🔍 DEBUG: Sample player_matches_extended records:', allRecords);
      
      // Try the original query
      const { data: playerMatches, error: playerMatchError } = await supabase
        .from('player_matches_extended')
        .select(`
          id,
          player_id,
          player_name,
          player_handicap,
          opponent_id,
          opponent_name,
          opponent_handicap,
          position,
          team_id,
          team_name,
          opponent_team_id,
          opponent_team_name,
          points,
          opponent_points,
          gross_score,
          net_score,
          opponent_gross_score,
          opponent_net_score,
          status,
          match_id
        `)
        .eq('match_id', matchId)
        .order('position');

      if (playerMatchError) {
        console.error('Error loading player matches:', playerMatchError);
        // Don't throw - we can still show basic match info without player details
      }

      console.log('Player matches loaded:', playerMatches?.length || 0);
      console.log('Player matches data:', playerMatches);

      // Process the player matches data to extract both players from each row
      // Each row in player_matches_extended contains both player and opponent data
      let processedPlayerMatches = [];
      
      if (playerMatches && playerMatches.length > 0) {
        console.log('🔄 Processing player matches data...');
        
        playerMatches.forEach(pm => {
          // Add the main player from this row
          processedPlayerMatches.push({
            id: pm.id,
            player_id: pm.player_id,
            player_name: pm.player_name,
            player_handicap: pm.player_handicap,
            position: pm.position,
            team_id: pm.team_id,
            team_name: pm.team_name,
            points: pm.points || 0,
            gross_score: pm.gross_score,
            net_score: pm.net_score,
            status: pm.status,
            match_id: pm.match_id
          });
          
          // Add the opponent as a separate player if they exist
          if (pm.opponent_id && pm.opponent_name) {
            processedPlayerMatches.push({
              id: pm.id + '_opponent', // Create unique ID for opponent
              player_id: pm.opponent_id,
              player_name: pm.opponent_name,
              player_handicap: pm.opponent_handicap,
              position: pm.position, // Same position, different team
              team_id: pm.opponent_team_id,
              team_name: pm.opponent_team_name,
              points: pm.opponent_points || 0,
              gross_score: pm.opponent_gross_score,
              net_score: pm.opponent_net_score,
              status: pm.status,
              match_id: pm.match_id
            });
          }
        });
        
        console.log('🔄 Processed player matches:', processedPlayerMatches.length);
        console.log('🔄 Processed data sample:', processedPlayerMatches.slice(0, 2));
      } else {
        console.log('⚠️ No player matches found for this match - may be scheduled but not assigned yet');
      }

      // Combine match info with processed player matches
      setMatchDetails({
        ...match,
        player_matches: processedPlayerMatches
      });

    } catch (err) {
      console.error('Error loading match details:', err);
      setError('Failed to load match details');
    }
  };

  // Initialize data loading
  useEffect(() => {
    loadTeamMatches();
  }, [teamId]);

  // Format score display as gross/net
  const formatScore = (grossScore, netScore) => {
    if (!grossScore && !netScore) return '-';
    if (grossScore === netScore) return grossScore?.toString() || '-';
    return `${grossScore || '-'}/${netScore || '-'}`;
  };

  // Render match selection buttons
  const renderMatchSelector = () => {
    if (!teamMatches || teamMatches.length === 0) return null;

    return (
      <View style={CommonStyles.section}>
        <Text style={CommonStyles.sectionTitle}>Select Match</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {teamMatches.map((match) => (
            <TouchableOpacity
              key={match.id}
              style={[
                CommonStyles.button,
                selectedMatch === match.id ? CommonStyles.buttonPrimary : CommonStyles.buttonSecondary,
                { marginRight: Spacing.md, minWidth: 120 }
              ]}
              onPress={() => loadMatchDetails(match.id)}
            >
              <Text style={[
                CommonStyles.buttonText,
                selectedMatch === match.id ? CommonStyles.buttonTextPrimary : CommonStyles.buttonTextSecondary
              ]}>
                Week {match.week_number}
              </Text>
              <Text style={[
                CommonStyles.buttonText,
                { fontSize: Typography.xs },
                selectedMatch === match.id ? CommonStyles.buttonTextPrimary : CommonStyles.buttonTextSecondary
              ]}>
                vs {match.opponent}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  };

  // Render team vs team header
  const renderMatchHeader = () => {
    if (!matchDetails) return null;

    const homeTeamScore = matchDetails.home_team_score || 0;
    const awayTeamScore = matchDetails.away_team_score || 0;
    const isCompleted = matchDetails.status === 'completed';

    return (
      <View style={CommonStyles.section}>
        <View style={[CommonStyles.card, { backgroundColor: Colors.primary + '10' }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[CommonStyles.cardTitle, { color: Colors.primary }]}>
                {matchDetails.home_team_name}
              </Text>
              <Text style={[CommonStyles.cardValue, { fontSize: Typography.xl, fontWeight: 'bold' }]}>
                {homeTeamScore}
              </Text>
            </View>
            
            <View style={{ paddingHorizontal: Spacing.lg }}>
              <Text style={[CommonStyles.cardTitle, { textAlign: 'center' }]}>
                {isCompleted ? 'FINAL' : 'IN PROGRESS'}
              </Text>
              <Text style={[CommonStyles.cardDetail, { textAlign: 'center' }]}>
                {matchDetails.date ? new Date(matchDetails.date).toLocaleDateString() : 'TBD'}
              </Text>
            </View>
            
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[CommonStyles.cardTitle, { color: Colors.secondary }]}>
                {matchDetails.away_team_name}
              </Text>
              <Text style={[CommonStyles.cardValue, { fontSize: Typography.xl, fontWeight: 'bold' }]}>
                {awayTeamScore}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  };

  // Render individual player matchups as mobile-friendly tiles
  const renderPlayerMatchups = () => {
    if (!matchDetails) return null;

    // Group player matches by position
    const playerPairs = [];
    const homeMatches = matchDetails.player_matches ? matchDetails.player_matches.filter(pm => pm.team_id === matchDetails.home_team_id) : [];
    const awayMatches = matchDetails.player_matches ? matchDetails.player_matches.filter(pm => pm.team_id === matchDetails.away_team_id) : [];

    // Create pairs by position (always show all 6 positions)
    for (let position = 1; position <= 6; position++) {
      const homePlayer = homeMatches.find(pm => pm.position === position);
      const awayPlayer = awayMatches.find(pm => pm.position === position);
      
      // Always add the position, even if no players are assigned yet
      playerPairs.push({ homePlayer, awayPlayer, position });
    }

    const isCompleted = matchDetails.status === 'completed';
    const hasPlayerData = matchDetails.player_matches && matchDetails.player_matches.length > 0;

    return (
      <View style={CommonStyles.section}>
        {/* Player Matchup Tiles */}
        {playerPairs.map((pair, index) => (
          <TouchableOpacity
            key={pair.position}
            style={[CommonStyles.card, { marginBottom: Spacing.sm, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md }]}
            onPress={() => {
              // Navigate to scorecard if match is in progress or completed
              if (pair.homePlayer?.id || pair.awayPlayer?.id) {
                const playerMatchId = pair.homePlayer?.id || pair.awayPlayer?.id;
                navigation.navigate('ScoringScreen', { 
                  playerMatchId,
                  readOnly: isCompleted 
                });
              }
            }}
          >
            {/* Compact Player Row */}
            <View style={styles.compactPlayerRow}>
              {/* Position Number */}
              <View style={styles.positionBadge}>
                <Text style={styles.positionNumber}>{pair.position}</Text>
              </View>
              
              {/* Home Player */}
              <View style={styles.compactPlayerSection}>
                <Text style={[
                  styles.compactPlayerName, 
                  pair.homePlayer?.player_id === player?.id && styles.currentPlayer
                ]}>
                  {pair.homePlayer?.player_name || 'TBD'}
                </Text>
                <Text style={styles.compactPlayerDetails}>
                  HCP: {pair.homePlayer?.player_handicap || '-'}
                  {isCompleted && pair.homePlayer?.gross_score && (
                    ` • ${formatScore(pair.homePlayer.gross_score, pair.homePlayer.net_score)}`
                  )}
                </Text>
              </View>
              
              {/* Points */}
              <View style={styles.compactPointsSection}>
                <Text style={[
                  styles.compactPointsValue,
                  (pair.homePlayer?.points || 0) > (pair.awayPlayer?.points || 0) && styles.winningPoints
                ]}>
                  {pair.homePlayer?.points || 0}
                </Text>
                <Text style={styles.compactPointsDivider}>-</Text>
                <Text style={[
                  styles.compactPointsValue,
                  (pair.awayPlayer?.points || 0) > (pair.homePlayer?.points || 0) && styles.winningPoints
                ]}>
                  {pair.awayPlayer?.points || 0}
                </Text>
              </View>
              
              {/* Away Player */}
              <View style={styles.compactPlayerSection}>
                <Text style={[
                  styles.compactPlayerName, 
                  pair.awayPlayer?.player_id === player?.id && styles.currentPlayer
                ]}>
                  {pair.awayPlayer?.player_name || 'TBD'}
                </Text>
                <Text style={styles.compactPlayerDetails}>
                  HCP: {pair.awayPlayer?.player_handicap || '-'}
                  {isCompleted && pair.awayPlayer?.gross_score && (
                    ` • ${formatScore(pair.awayPlayer.gross_score, pair.awayPlayer.net_score)}`
                  )}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}

        {/* Team Totals */}
        {isCompleted && (
          <View style={[CommonStyles.card, { backgroundColor: Colors.primary + '10' }]}>
            <View style={styles.totalsHeader}>
              <Text style={styles.totalsTitle}>Final Team Score</Text>
            </View>
            <View style={styles.totalsRow}>
              <View style={styles.totalSection}>
                <Text style={styles.totalTeamName}>{matchDetails.home_team_name}</Text>
                <Text style={styles.totalScore}>{matchDetails.home_team_score || 0}</Text>
              </View>
              <Text style={styles.totalDivider}>-</Text>
              <View style={styles.totalSection}>
                <Text style={styles.totalTeamName}>{matchDetails.away_team_name}</Text>
                <Text style={styles.totalScore}>{matchDetails.away_team_score || 0}</Text>
              </View>
            </View>
          </View>
        )}
      </View>
    );
  };

  // Loading state
  if (isLoading) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        <View style={CommonStyles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={CommonStyles.loadingText}>Loading team results...</Text>
        </View>
      </View>
    );
  }

  // Error state
  if (error) {
    return (
      <View style={CommonStyles.container}>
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
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      {/* Header */}
      <View style={CommonStyles.header}>
        <TouchableOpacity
          style={CommonStyles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={CommonStyles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={CommonStyles.headerTitle}>
          {teamName || 'Team'} Results
        </Text>
      </View>

      <ScrollView
        style={CommonStyles.scrollContainer}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadTeamMatches(true)}
            colors={[Colors.primary]}
          />
        }
      >
        {renderMatchSelector()}
        {renderMatchHeader()}
        {renderPlayerMatchups()}
      </ScrollView>
    </View>
  );
}

// Component-specific styles
const styles = StyleSheet.create({
  // Compact player row styles
  compactPlayerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  
  // Position badge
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
  
  // Compact player section
  compactPlayerSection: {
    flex: 1,
  },
  compactPlayerName: {
    fontSize: Typography.md,
    color: Colors.textPrimary,
    fontWeight: '600',
    marginBottom: 2,
  },
  currentPlayer: {
    fontWeight: 'bold',
    color: Colors.primary,
  },
  compactPlayerDetails: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  
  // Compact points section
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
    color: Colors.textPrimary,
    minWidth: 20,
    textAlign: 'center',
  },
  winningPoints: {
    color: Colors.success,
  },
  compactPointsDivider: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
    marginHorizontal: 4,
  },
  
  // Team totals styles
  totalsHeader: {
    alignItems: 'center',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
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
    color: Colors.textSecondary,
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
    color: Colors.textSecondary,
    marginHorizontal: Spacing.lg,
    fontWeight: 'bold',
  },
  
  // No data message style
  noDataMessage: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
});
