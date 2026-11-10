import React, { useState, useEffect } from 'react';
import { formatPlayerName } from '../utils/playerNameUtils';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import EnhancedListItem from '../components/ui/EnhancedListItem';
import RankedPlayerAvatar from '../components/ui/RankedPlayerAvatar';
import { SkeletonCard, SkeletonList } from '../components/ui/SkeletonLoader';
import { PlayerLink } from '../components/PlayerLink';
import { usePlayerPhotos } from '../hooks/usePlayerPhotos';

// Team Screen Component - Shows team roster and navigation options
export default function TeamScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { getPhotoUrl } = usePlayerPhotos();
  const { user, player, playerData } = useAuth();
  const [teamPlayers, setTeamPlayers] = useState([]);
  const [allTeams, setAllTeams] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Get team info from route params or player data
  const teamId = route?.params?.teamId || playerData?.teamInfo?.team_id;
  const teamName = route?.params?.teamName || playerData?.teamInfo?.team_name;
  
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
        setTeamPlayers([]);
        return;
      }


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
              email,
              year_joined
            )
          `)
          .eq('team_id', teamId)
          .order('position');

        if (!playersError && players?.length > 0) {
          
          // Transform current data for display
          transformedPlayers = players.map(tp => ({
            id: tp.players.id,
            name: tp.players.name,
            position: tp.position,
            index: tp.players.index,
            phone: tp.players.phone,
            email: tp.players.email,
            year_joined: tp.players.year_joined ?? null,
            isCurrentPlayer: tp.players.id === player?.id
          }));
        } else {
          
          // Try historical data from team_season_recap
          if (seasonId) {
            const { data: historicalTeam, error: historicalError } = await supabase
              .from('team_season_recap')
              .select('roster')
              .eq('team_id', teamId)
              .eq('season_id', seasonId)
              .single();

            if (!historicalError && historicalTeam?.roster) {
              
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
        Alert.alert('Error', 'Failed to load team players. Please pull down to refresh.');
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
      } else {
        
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
            color: colors.textPrimary
          }}>
            {formatPlayerName(player)}
          </Text>
        ) : (
          // For current players, use PlayerLink for navigation
          <PlayerLink
            showAvatar={false}
            playerId={player.id}
            playerName={formatPlayerName(player)}
            navigation={navigation}
            isRookie={player.year_joined === new Date().getFullYear()}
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
            color: colors.textPrimary,
            marginLeft: 4
          }}>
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
        <RankedPlayerAvatar
          name={formatPlayerName(player)}
          photoUrl={player.isHistorical ? null : getPhotoUrl(player.id)}
          rank={player.position}
          size={44}
        />
      }
      />
    );
  };

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="dark" />
        <LoadingSpinner
          text="Loading team roster..."
          color={Colors.primary}
        />
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="dark" />

      <ScrollView
        style={{ backgroundColor: colors.backgroundSecondary }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >


        {/* Team Players */}
        <View style={[CommonStyles.section, { backgroundColor: colors.cardBackground }]}>
          {teamPlayers.length === 0 ? (
            <Text style={[CommonStyles.text, { color: colors.textSecondary, textAlign: 'center', paddingVertical: Spacing.md }]}>
              No players on this team yet.
            </Text>
          ) : (
            teamPlayers.map(renderPlayerRow)
          )}
        </View>

        {/* Action Buttons */}
        <View style={[CommonStyles.section, { backgroundColor: colors.cardBackground }]}>
          <EnhancedButton
            title="Team Results"
            onPress={handleViewMatchDetails}
            variant="primary"
            fullWidth={true}
            style={{ marginBottom: Spacing.md }}
          />

          <EnhancedButton
            title="Browse Other Teams"
            onPress={handleBrowseOtherTeams}
            variant="secondary"
            fullWidth={true}
            style={{ marginBottom: Spacing.md }}
          />


        </View>

        {/* Error Display */}
        {error && (
          <View style={[CommonStyles.section, { backgroundColor: colors.cardBackground }]}>
            <Text style={[CommonStyles.text, { color: Colors.error }]}>
              Error: {error}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
