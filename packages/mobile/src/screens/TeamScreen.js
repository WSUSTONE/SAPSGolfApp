import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import EnhancedListItem from '../components/ui/EnhancedListItem';
import { SkeletonCard, SkeletonList } from '../components/ui/SkeletonLoader';
import { PlayerLink } from '../components/PlayerLink';

// Team Screen Component - Shows team roster and navigation options
export default function TeamScreen({ navigation, route }) {
  const { user, player, playerData } = useAuth();
  const [teamPlayers, setTeamPlayers] = useState([]);
  const [allTeams, setAllTeams] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Get team info from route params or player data
  const teamId = route?.params?.teamId || playerData?.teamInfo?.team_id;
  const teamName = route?.params?.teamName || playerData?.teamInfo?.team_name;
  
  // Team info for display
  console.log('TeamScreen - Viewing team:', teamId, teamName);

  // Load team players
  const loadTeamPlayers = async (refresh = false) => {
    try {
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      if (!teamId) {
        console.log('No team ID available - user can browse teams or view historical data');
        setTeamPlayers([]);
        return;
      }

      console.log('Loading team players for team:', teamId);

      // Get season information to determine if this is historical data
      const seasonId = playerData?.teamInfo?.season_id;
      let transformedPlayers = [];

      // First try current team_players table
      try {
        const { data: players, error: playersError } = await supabase
          .from('team_players')
          .select(`
            position,
            players!inner (
              id,
              name,
              index,
              phone,
              email
            )
          `)
          .eq('team_id', teamId)
          .order('position');

        if (!playersError && players?.length > 0) {
          console.log('Current team players loaded:', players.length);
          
          // Transform current data for display
          transformedPlayers = players.map(tp => ({
            id: tp.players.id,
            name: tp.players.name,
            position: tp.position,
            index: tp.players.index,
            phone: tp.players.phone,
            email: tp.players.email,
            isCurrentPlayer: tp.players.id === player?.id
          }));
        } else {
          console.log('No current team players found, trying historical data...');
          
          // Try historical data from team_season_recap
          if (seasonId) {
            const { data: historicalTeam, error: historicalError } = await supabase
              .from('team_season_recap')
              .select('roster')
              .eq('team_id', teamId)
              .eq('season_id', seasonId)
              .single();

            if (!historicalError && historicalTeam?.roster) {
              console.log('Historical team roster found:', historicalTeam.roster.length, 'players');
              
              // Transform historical roster data
              transformedPlayers = historicalTeam.roster.map((rosterPlayer, index) => ({
                id: rosterPlayer.player_id || `historical-${index}`,
                name: rosterPlayer.name || `Player ${index + 1}`,
                position: rosterPlayer.position || index + 1,
                index: rosterPlayer.handicap || null,
                phone: null, // Not available in historical data
                email: null, // Not available in historical data
                isCurrentPlayer: rosterPlayer.player_id === player?.id,
                isHistorical: true
              }));
            }
          }
        }
      } catch (teamError) {
        console.error('Error loading team data:', teamError);
        throw teamError;
      }

      setTeamPlayers(transformedPlayers);

    } catch (err) {
      console.error('Error loading team players:', err);
      setError(err.message);
      // Don't show alert for common scenarios like missing team data
      if (!err.message.includes('No team ID') && !err.message.includes('not found')) {
        Alert.alert('Error', `Failed to load team players: ${err.message}`);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  // Load all teams in the season for browsing
  const loadAllTeams = async () => {
    try {
      // Get current season ID from player data
      const seasonId = playerData?.teamInfo?.season_id;
      if (!seasonId) return;

      let teams = [];

      // First try current teams table
      const { data: currentTeams, error: teamsError } = await supabase
        .from('teams')
        .select('id, name')
        .eq('season_id', seasonId)
        .order('name');

      if (!teamsError && currentTeams?.length > 0) {
        teams = currentTeams;
        console.log('Current teams loaded for browsing:', teams.length);
      } else {
        console.log('No current teams found, trying historical teams...');
        
        // Try historical teams from team_season_recap
        const { data: historicalTeams, error: historicalError } = await supabase
          .from('team_season_recap')
          .select('team_id, team_name')
          .eq('season_id', seasonId)
          .order('team_name');

        if (!historicalError && historicalTeams?.length > 0) {
          teams = historicalTeams.map(ht => ({
            id: ht.team_id,
            name: ht.team_name
          }));
          console.log('Historical teams loaded for browsing:', teams.length);
        }
      }

      setAllTeams(teams || []);
    } catch (err) {
      console.error('Error loading all teams:', err);
    }
  };

  // Load data on component mount
  useEffect(() => {
    loadTeamPlayers();
    loadAllTeams();
  }, [teamId]);

  // Handle refresh
  const handleRefresh = () => {
    loadTeamPlayers(true);
    loadAllTeams();
  };

  // Navigate to match details (TeamResultsScreen)
  const handleViewMatchDetails = () => {
    navigation.navigate('TeamResults', {
      teamId: teamId,
      teamName: teamName
    });
  };

  // Navigate to browse other teams
  const handleBrowseOtherTeams = () => {
    console.log('🔍 TeamScreen: Navigating to TeamsBrowser with current team context:', {
      currentTeamId: teamId,
      currentTeamName: teamName
    });
    
    navigation.navigate('TeamsBrowser', {
      currentTeamId: teamId,
      currentTeamName: teamName
    });
  };

  // Render team player row
  const renderPlayerRow = (player) => {
    // Create contact info subtitle (not available for historical players)
    const contactInfo = [];
    if (player.phone) contactInfo.push(player.phone);
    if (player.email) contactInfo.push(player.email);
    if (player.isHistorical) contactInfo.push('Historical Data');
    const subtitle = contactInfo.length > 0 ? contactInfo.join(' • ') : null;
    
    // Create custom title component with clickable player name
    const titleComponent = (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {player.isHistorical ? (
          // For historical players, just show text (no navigation)
          <Text style={{ 
            fontSize: Typography.md,
            fontWeight: player.isCurrentPlayer ? '600' : '500',
            color: Colors.text
          }}>
            {player.name}
          </Text>
        ) : (
          // For current players, use PlayerLink for navigation
          <PlayerLink 
            playerId={player.id}
            playerName={player.name}
            navigation={navigation}
            textStyle={{ 
              fontSize: Typography.md,
              fontWeight: player.isCurrentPlayer ? '600' : '500'
            }}
          />
        )}
        {player.isCurrentPlayer && (
          <Text style={{ 
            fontSize: Typography.md, 
            fontWeight: '600',
            color: Colors.text,
            marginLeft: 4
          }}>
            {' (You)'}
          </Text>
        )}
      </View>
    );
    
    return (
      <EnhancedListItem
        key={player.id}
        title={titleComponent}
        subtitle={subtitle}
        description={player.index ? `Index: ${player.index}` : 'No handicap index'}
        highlighted={player.isCurrentPlayer}
      style={{
        padding: Spacing.sm, // Reduced from default cardPadding
        marginBottom: Spacing.xs, // Reduced from default sm
      }}
      titleStyle={{
        fontSize: Typography.md, // Increased back to md for better readability
        marginBottom: Spacing.xs / 2,
      }}
      subtitleStyle={{
        fontSize: Typography.sm, // Increased back to sm for better readability
        marginBottom: Spacing.xs / 2,
      }}
      descriptionStyle={{
        fontSize: Typography.sm, // Increased back to sm for better readability
        lineHeight: 18, // Increased line height for better readability
      }}
      leftIcon={
        <View style={{
          width: 28, // Reduced from 32
          height: 28, // Reduced from 32
          borderRadius: 14, // Reduced from 16
          backgroundColor: player.isCurrentPlayer ? Colors.primary : Colors.secondary,
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <Text style={{
            color: Colors.white,
            fontSize: Typography.xs, // Reduced from sm
            fontWeight: 'bold'
          }}>
            {player.position}
          </Text>
        </View>
      }
        rightContent={
          player.isCurrentPlayer ? (
            <StatusBadge status="active" text="You" size="small" />
          ) : null
        }
      />
    );
  };

  if (isLoading) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="dark" />
        <LoadingSpinner 
          text="Loading team roster..."
          color={Colors.primary}
        />
      </View>
    );
  }

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={CommonStyles.header}>
        <View style={CommonStyles.headerSpacer} />
        <Text style={CommonStyles.headerTitle}>{teamName || 'Your Team'}</Text>
        <View style={CommonStyles.headerSpacer} />
      </View>

      <ScrollView
        style={CommonStyles.scrollContainer}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >


        {/* Team Players */}
        <View style={CommonStyles.section}>
          {teamPlayers.map(renderPlayerRow)}
        </View>

        {/* Action Buttons */}
        <View style={CommonStyles.section}>
          <EnhancedButton
            title="📊 View Match Details"
            onPress={handleViewMatchDetails}
            variant="primary"
            fullWidth={true}
            style={{ marginBottom: Spacing.md }}
          />

          <EnhancedButton
            title="🏌️ Browse Other Teams"
            onPress={handleBrowseOtherTeams}
            variant="secondary"
            fullWidth={true}
            style={{ marginBottom: Spacing.md }}
          />


        </View>

        {/* Error Display */}
        {error && (
          <View style={CommonStyles.section}>
            <Text style={[CommonStyles.text, { color: Colors.error }]}>
              Error: {error}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
