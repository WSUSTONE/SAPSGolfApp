import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';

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
  
  // Debug logging for navigation state
  console.log('🔍 TeamScreen Navigation Debug:');
  console.log('  Route params teamId:', route?.params?.teamId);
  console.log('  Route params teamName:', route?.params?.teamName);
  console.log('  PlayerData teamId:', playerData?.teamInfo?.team_id);
  console.log('  PlayerData teamName:', playerData?.teamInfo?.team_name);
  console.log('  Final teamId being used:', teamId);
  console.log('  Final teamName being used:', teamName);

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
        throw new Error('No team ID available');
      }

      console.log('Loading team players for team:', teamId);

      // Query team players with their positions and handicap indices
      const { data: players, error: playersError } = await supabase
        .from('team_players')
        .select(`
          position,
          players!inner (
            id,
            name,
            index
          )
        `)
        .eq('team_id', teamId)
        .order('position');

      if (playersError) {
        throw playersError;
      }

      console.log('Team players loaded:', players?.length || 0);
      
      // Transform the data for easier display
      const transformedPlayers = players?.map(tp => ({
        id: tp.players.id,
        name: tp.players.name,
        position: tp.position,
        handicap_index: tp.players.index,
        isCurrentPlayer: tp.players.id === player?.id
      })) || [];

      setTeamPlayers(transformedPlayers);

    } catch (err) {
      console.error('Error loading team players:', err);
      setError(err.message);
      Alert.alert('Error', `Failed to load team players: ${err.message}`);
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

      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select('id, name')
        .eq('season_id', seasonId)
        .order('name');

      if (teamsError) {
        console.error('Error loading teams:', teamsError);
        return;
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
  const renderPlayerRow = (player) => (
    <View 
      key={player.id} 
      style={[
        CommonStyles.card, 
        { 
          marginBottom: Spacing.sm, 
          paddingVertical: Spacing.md,
          backgroundColor: player.isCurrentPlayer ? Colors.primary + '10' : Colors.cardBackground
        }
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Position Badge */}
        <View style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: Colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: Spacing.md
        }}>
          <Text style={{
            color: Colors.white,
            fontSize: Typography.sm,
            fontWeight: 'bold'
          }}>
            {player.position}
          </Text>
        </View>

        {/* Player Info */}
        <View style={{ flex: 1 }}>
          <Text style={[
            CommonStyles.cardTitle,
            player.isCurrentPlayer && { color: Colors.primary, fontWeight: 'bold' }
          ]}>
            {player.name}
            {player.isCurrentPlayer && ' (You)'}
          </Text>
          <Text style={CommonStyles.cardSubtitle}>
            Position {player.position}
          </Text>
        </View>

        {/* Handicap Index */}
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={CommonStyles.cardValue}>
            {player.handicap_index?.toFixed(1) || 'N/A'}
          </Text>
          <Text style={CommonStyles.cardSubtitle}>
            Index
          </Text>
        </View>
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centered]}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={[CommonStyles.text, { marginTop: Spacing.md }]}>
          Loading team roster...
        </Text>
      </View>
    );
  }

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="dark" />
      
      <ScrollView
        style={CommonStyles.scrollContainer}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
        }
      >
        {/* Team Header */}
        <View style={CommonStyles.section}>
          <Text style={CommonStyles.title}>{teamName || 'Your Team'}</Text>
          <Text style={CommonStyles.subtitle}>
            {teamPlayers.length} Players
          </Text>
        </View>

        {/* Team Roster */}
        <View style={CommonStyles.section}>
          <Text style={CommonStyles.sectionTitle}>Team Roster</Text>
          {teamPlayers.map(renderPlayerRow)}
        </View>

        {/* Navigation Buttons */}
        <View style={CommonStyles.section}>
          <TouchableOpacity
            style={[CommonStyles.button, CommonStyles.buttonPrimary, { marginBottom: Spacing.md }]}
            onPress={handleViewMatchDetails}
          >
            <Text style={[CommonStyles.buttonText, CommonStyles.buttonTextPrimary]}>
              View Match Details
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[CommonStyles.button, CommonStyles.buttonSecondary]}
            onPress={handleBrowseOtherTeams}
          >
            <Text style={[CommonStyles.buttonText, CommonStyles.buttonTextSecondary]}>
              Browse Other Teams
            </Text>
          </TouchableOpacity>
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
