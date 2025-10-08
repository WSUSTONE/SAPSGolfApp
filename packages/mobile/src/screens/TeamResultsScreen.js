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
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import { SkeletonCard } from '../components/ui/SkeletonLoader';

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
  
  // ENHANCED Debug logging for navigation state and team context issues
  console.log('🔍 TeamResultsScreen Navigation Debug:');
  console.log('  Route params teamId:', route?.params?.teamId);
  console.log('  Route params teamName:', route?.params?.teamName);
  console.log('  PlayerData teamId:', playerData?.teamInfo?.team_id);
  console.log('  PlayerData teamName:', playerData?.teamInfo?.team_name);
  console.log('  Final teamId being used:', teamId);
  console.log('  Final teamName being used:', teamName);
  console.log('  🚨 TEAM CONTEXT CHECK: Using route params?', !!route?.params?.teamId);
  console.log('  🚨 TEAM CONTEXT CHECK: Falling back to playerData?', !route?.params?.teamId && !!playerData?.teamInfo?.team_id);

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
      console.log('🔍 Loading match details for match ID:', matchId);
      console.log('🔍 Current selectedMatch state:', selectedMatch);
      
      // CRITICAL FIX: Update selectedMatch state to reflect which match was clicked
      setSelectedMatch(matchId);
      
      setError(null);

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
      
      // Step 1.5: Get season information to determine season type
      const { data: seasonData, error: seasonError } = await supabase
        .from('seasons')
        .select('season_type')
        .eq('id', match.season_id)
        .single();
      
      if (seasonError) {
        console.warn('Could not load season type:', seasonError);
      } else {
        match.season_type = seasonData.season_type;
        console.log('Season type loaded:', match.season_type);
      }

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
      
      // Use player_matches_extended view to investigate duplicates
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
          match_id,
          tee_id
        `)
        .eq('match_id', matchId)
        .order('position');

      if (playerMatchError) {
        console.error('Error loading player matches:', playerMatchError);
        // Don't throw - we can still show basic match info without player details
      }

      console.log('Player matches loaded:', playerMatches?.length || 0);
      console.log('Player matches data:', playerMatches);
      
      // DEBUG: Analyze duplicates
      if (playerMatches && playerMatches.length > 0) {
        console.log('🔍 DUPLICATE ANALYSIS:');
        const uniqueIds = new Set(playerMatches.map(pm => pm.id));
        const uniquePlayerIds = new Set(playerMatches.map(pm => pm.player_id));
        const uniquePositions = new Set(playerMatches.map(pm => pm.position));
        
        console.log(`- Total records: ${playerMatches.length}`);
        console.log(`- Unique IDs: ${uniqueIds.size}`);
        console.log(`- Unique Player IDs: ${uniquePlayerIds.size}`);
        console.log(`- Unique Positions: ${uniquePositions.size}`);
        
        // Show first few records in detail
        console.log('🔍 First 3 records:');
        playerMatches.slice(0, 3).forEach((pm, index) => {
          console.log(`Record ${index + 1}:`, {
            id: pm.id,
            player_id: pm.player_id,
            player_name: pm.player_name,
            opponent_id: pm.opponent_id,
            opponent_name: pm.opponent_name,
            position: pm.position,
            team_id: pm.team_id,
            team_name: pm.team_name
          });
        });
      }

      // Process the player matches data to extract both players from each row
      // Each row in player_matches_extended contains both player and opponent data
      const processedPlayerMatches = [];
      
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
            match_id: pm.match_id,
            tee_id: pm.tee_id
          });
          
          // Add the opponent as a separate player if they exist
          if (pm.opponent_id && pm.opponent_name) {
            processedPlayerMatches.push({
              id: `${pm.id}_opponent`,
              player_id: pm.opponent_id,
              player_name: pm.opponent_name,
              player_handicap: pm.opponent_handicap,
              position: pm.position, // Same position matchup
              team_id: pm.opponent_team_id,
              team_name: pm.opponent_team_name,
              points: pm.opponent_points || 0,
              gross_score: pm.opponent_gross_score,
              net_score: pm.opponent_net_score,
              status: pm.status,
              match_id: pm.match_id,
              tee_id: pm.tee_id
            });
          }
        });
        
        console.log('🔄 Processed player matches:', processedPlayerMatches.length);
      } else {
        console.log('⚠️ No player matches data found');
        
        // Fallback for individual seasons: create player matches from team names
        if (match.season_type === 'individual') {
          console.log('🔄 Creating fallback player matches for individual season');
          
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
          
          console.log('🔄 Created fallback player matches:', processedPlayerMatches);
        }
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

  // Format score display as gross/net without labels (e.g., 44/38)
  const formatScore = (grossScore, netScore) => {
    const hasGross = typeof grossScore === 'number' && isFinite(grossScore) && grossScore > 0;
    const hasNet = typeof netScore === 'number' && isFinite(netScore) && netScore > 0;
    if (!hasGross && !hasNet) return '-';
    const g = hasGross ? grossScore : '-';
    const n = hasNet ? netScore : '-';
    return `${g}/${n}`;
  };

  // Render match selection buttons
  const renderMatchSelector = () => {
    if (!teamMatches || teamMatches.length === 0) return null;

    return (
      <View style={[CommonStyles.section, styles.sectionCompact, styles.sectionTight]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {teamMatches.map((match) => (
            <EnhancedButton
              key={match.id}
              title={`Week ${match.week_number}`}
              subtitle={`vs ${match.opponent}`}
              variant={selectedMatch === match.id ? 'primary' : 'secondary'}
              size="small"
              onPress={() => {
                console.log('🔍 Match clicked:', match.id, 'Week', match.week_number);
                loadMatchDetails(match.id);
              }}
              style={{ marginRight: Spacing.sm, minWidth: 100 }}
            />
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
      <View style={[CommonStyles.section, styles.sectionCompact, styles.sectionTight]}>
        <EnhancedCard priority={true} size="sm" dense={true} style={{ marginVertical: Spacing.xs }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[CommonStyles.cardTitle, { color: Colors.primary }]} numberOfLines={1} ellipsizeMode="tail">
                {matchDetails.home_team_name}
              </Text>
              <Text style={[CommonStyles.cardValue, { fontSize: Typography.lg, fontWeight: 'bold' }]}>
                {homeTeamScore}
              </Text>
            </View>
            <View style={{ paddingHorizontal: Spacing.sm, alignItems: 'center' }}>
              <StatusBadge
                label={isCompleted ? 'FINAL' : 'IN PROGRESS'}
                status={isCompleted ? 'success' : 'info'}
                size="sm"
              />
              <Text style={[CommonStyles.cardDetail, { textAlign: 'center', marginTop: Spacing.xs }]}>
                {matchDetails.date ? new Date(matchDetails.date).toLocaleDateString() : 'TBD'}
              </Text>
            </View>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[CommonStyles.cardTitle, { color: Colors.secondary }]} numberOfLines={1} ellipsizeMode="tail">
                {matchDetails.away_team_name}
              </Text>
              <Text style={[CommonStyles.cardValue, { fontSize: Typography.lg, fontWeight: 'bold' }]}>
                {awayTeamScore}
              </Text>
            </View>
          </View>
        </EnhancedCard>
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

    // Determine number of positions based on season type
    // Individual seasons: 1 player per team, Team-based seasons: 6 players per team
    const maxPositions = matchDetails.season_type === 'individual' ? 1 : 6;
    
    // Create pairs by position
    for (let position = 1; position <= maxPositions; position++) {
      const homePlayer = homeMatches.find(pm => pm.position === position);
      const awayPlayer = awayMatches.find(pm => pm.position === position);
      
      // Always add the position, even if no players are assigned yet
      playerPairs.push({ homePlayer, awayPlayer, position });
    }

    const isCompleted = matchDetails.status === 'completed';
    const hasPlayerData = matchDetails.player_matches && matchDetails.player_matches.length > 0;

    return (
      <View style={[CommonStyles.section, styles.sectionCompact, styles.sectionTight]}>
        {/* Player vs Opponent Matchup Tiles */}
        {playerPairs.map((pair, index) => (
          <EnhancedCard 
            key={pair.position} 
            size="sm"
            dense={true}
            style={{ marginVertical: Spacing.xs }}
            onPress={() => {
              // Use the first available player from this position matchup
              // Use the first available player from this position matchup
              const selectedPlayer = pair.homePlayer || pair.awayPlayer;
              const opponent = pair.homePlayer === selectedPlayer ? pair.awayPlayer : pair.homePlayer;
              
              if (selectedPlayer?.id) {
                console.log('🔍 Clicked on Position', pair.position, 'matchup - Player:', selectedPlayer.player_name);
                console.log('🔍 Using player_match_id:', selectedPlayer.id);
                console.log('🔍 Match ID:', selectedPlayer.match_id);
                console.log('🔍 Opponent:', opponent?.player_name);
                
                // CRITICAL FIX: Include complete player and opponent data for ScoringScreen
                const matchForScoring = {
                  // ScoringScreen expects match.id to be PLAYER_MATCH_ID
                  id: selectedPlayer.id,
                  // Preserve actual league match id separately if needed
                  match_id: selectedPlayer.match_id,
                  player_match_id: selectedPlayer.id,
                  status: selectedPlayer.status,
                  tee_id: selectedPlayer.tee_id || matchDetails?.tee_id,
                  readOnly: isCompleted,
                  // Essential match details
                  course_id: matchDetails?.course_id,
                  course_name: matchDetails?.course_name,
                  nine_played: matchDetails?.nine_played,
                  date: matchDetails?.date,
                  season_id: matchDetails?.season_id,
                  // PLAYER DATA - Required by ScoringScreen
                  player_id: selectedPlayer.player_id,
                  player_name: selectedPlayer.player_name,
                  player_handicap: selectedPlayer.player_handicap,
                  // OPPONENT DATA - Required by ScoringScreen
                  opponent_id: opponent?.player_id,
                  opponent_name: opponent?.player_name,
                  opponent_handicap: opponent?.player_handicap
                };

                console.log('🔍 Navigating to ScoringScreen with complete match data:', matchForScoring);
                navigation.navigate('ScoringScreen', { match: matchForScoring });
              }
            }}
          >
            {/* Compact single-row layout */}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {/* Position Badge small */}
              <View style={{
                backgroundColor: Colors.primary,
                borderRadius: 12,
                width: 24,
                height: 24,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: Spacing.sm
              }}>
                <Text style={{ color: Colors.white, fontSize: Typography.xs, fontWeight: 'bold' }}>
                  {pair.position}
                </Text>
              </View>
              {/* Home Player */}
              <View style={{ flex: 1, marginRight: Spacing.sm }}>
                <Text style={[CommonStyles.cardTitle, { fontSize: Typography.sm, color: Colors.primary }]} numberOfLines={1} ellipsizeMode="tail">
                  {pair.homePlayer?.player_name || 'TBD'}
                </Text>
                {pair.homePlayer && (
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]} numberOfLines={1}>
                    ⛳ HCP {pair.homePlayer.player_handicap} • ⭐ {pair.homePlayer.points || 0}
                  </Text>
                )}
              </View>
              {/* Center score pill */}
              <View style={{ paddingHorizontal: Spacing.sm }}>
                <Text style={[CommonStyles.cardDetail, { fontSize: Typography.sm }]}>
                  {formatScore(pair.homePlayer?.gross_score, pair.homePlayer?.net_score)}
                  {' '}
                  vs
                  {' '}
                  {formatScore(pair.awayPlayer?.gross_score, pair.awayPlayer?.net_score)}
                </Text>
              </View>
              {/* Away Player */}
              <View style={{ flex: 1, marginLeft: Spacing.sm, alignItems: 'flex-end' }}>
                <Text style={[CommonStyles.cardTitle, { fontSize: Typography.sm, color: Colors.secondary, textAlign: 'right' }]} numberOfLines={1} ellipsizeMode="tail">
                  {pair.awayPlayer?.player_name || 'TBD'}
                </Text>
                {pair.awayPlayer && (
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs, textAlign: 'right' }]} numberOfLines={1}>
                    ⭐ {pair.awayPlayer.points || 0} • ⛳ HCP {pair.awayPlayer.player_handicap}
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
        <View style={CommonStyles.headerSpacer} />
        <Text style={CommonStyles.headerTitle}>
          {teamName || 'Team'} Results
        </Text>
        <View style={CommonStyles.headerSpacer} />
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
  // Compact section spacing used across header, selector, and matchups
  sectionCompact: {
    paddingVertical: Spacing.xs,
    marginVertical: 0,
  },
  // Extra tight margins to collapse space between consecutive sections
  sectionTight: {
    marginTop: 0,
    marginBottom: Spacing.xs,
  },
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
