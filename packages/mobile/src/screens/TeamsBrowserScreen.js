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

// Teams Browser Screen Component - Shows all teams in the season for selection
export default function TeamsBrowserScreen({ navigation, route }) {
  const { user, player, playerData } = useAuth();
  const [allTeams, setAllTeams] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Get current team info to highlight it - use the team being viewed, not always the player's team
  const currentTeamId = route?.params?.currentTeamId || playerData?.teamInfo?.team_id;
  const currentTeamName = route?.params?.currentTeamName || playerData?.teamInfo?.team_name;
  
  // Debug logging for team context
  console.log('🔍 TeamsBrowserScreen Team Context Debug:');
  console.log('  Route params currentTeamId:', route?.params?.currentTeamId);
  console.log('  Route params currentTeamName:', route?.params?.currentTeamName);
  console.log('  PlayerData teamId:', playerData?.teamInfo?.team_id);
  console.log('  PlayerData teamName:', playerData?.teamInfo?.team_name);
  console.log('  Final currentTeamId being used:', currentTeamId);
  console.log('  Final currentTeamName being used:', currentTeamName);

  // Load all teams in the season
  const loadAllTeams = async (refresh = false) => {
    try {
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      if (!currentTeamId) {
        throw new Error('No current team information available');
      }

      console.log('🔍 Loading all teams for current team context:', currentTeamId, '(' + currentTeamName + ')');

      // First, get the current team's season_id
      const { data: currentTeam, error: currentTeamError } = await supabase
        .from('teams')
        .select('season_id')
        .eq('id', currentTeamId)
        .single();

      if (currentTeamError) {
        throw new Error(`Failed to get current team info: ${currentTeamError.message}`);
      }

      if (!currentTeam?.season_id) {
        throw new Error('No season information found for current team');
      }

      const seasonId = currentTeam.season_id;
      console.log('Found season ID:', seasonId);

      // Now query all teams in the same season with player count
      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select(`
          id,
          name,
          team_players!inner (
            position,
            players!inner (
              id,
              name
            )
          )
        `)
        .eq('season_id', seasonId)
        .order('name');

      if (teamsError) {
        throw teamsError;
      }

      console.log('Teams loaded:', teams?.length || 0);
      
      // Transform the data to include player count and YOUR TEAM indicator
      // CRITICAL FIX: Use player's actual team for "YOUR TEAM", not current viewing context
      const playerActualTeamId = playerData?.teamInfo?.team_id;
      
      const transformedTeams = teams?.map(team => ({
        id: team.id,
        name: team.name,
        playerCount: team.team_players?.length || 0,
        isCurrentTeam: team.id === playerActualTeamId,  // ✅ Use player's actual team for "YOUR TEAM"
        isBeingViewed: team.id === currentTeamId,       // Track which team is currently being viewed
        // Get a sample of player names for preview
        playerNames: team.team_players?.slice(0, 3).map(tp => tp.players.name) || []
      })) || [];
      
      console.log('🔍 Team display logic:');
      console.log('  Player actual team ID:', playerActualTeamId, '(Alpha Eagles)');
      console.log('  Current viewing team ID:', currentTeamId, '(Iron Giants)');
      transformedTeams.forEach(team => {
        if (team.isCurrentTeam) console.log('  ✅ "YOUR TEAM":', team.name);
        if (team.isBeingViewed) console.log('  👁️ Currently viewing:', team.name);
      });

      // Sort teams with YOUR TEAM first, then alphabetically
      transformedTeams.sort((a, b) => {
        if (a.isCurrentTeam) return -1;  // YOUR TEAM first
        if (b.isCurrentTeam) return 1;
        return a.name.localeCompare(b.name);
      });

      setAllTeams(transformedTeams);

    } catch (err) {
      console.error('Error loading teams:', err);
      setError(err.message);
      Alert.alert('Error', `Failed to load teams: ${err.message}`);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  // Load data on component mount
  useEffect(() => {
    loadAllTeams();
  }, [currentTeamId]);

  // Handle refresh
  const handleRefresh = () => {
    loadAllTeams(true);
  };

  // Navigate to selected team
  const handleTeamSelect = (team) => {
    console.log('🔍 TeamsBrowserScreen Navigation Debug:');
    console.log('  Selected team:', team);
    console.log('  Team ID:', team.id);
    console.log('  Team name:', team.name);
    console.log('  Is current team (YOUR TEAM):', team.isCurrentTeam);
    console.log('  Is being viewed:', team.isBeingViewed);
    
    // CRITICAL FIX: Always navigate to the selected team, never use goBack()
    // Whether it's your team or another team, user wants to see that specific team
    console.log('  Action: Navigating to selected team with params:', {
      teamId: team.id,
      teamName: team.name
    });
    
    navigation.navigate('Team', {
      teamId: team.id,
      teamName: team.name
    });
  };

  // Render team row
  const renderTeamRow = (team) => (
    <TouchableOpacity
      key={team.id}
      style={[
        CommonStyles.card,
        {
          marginBottom: Spacing.sm,
          paddingVertical: Spacing.md,
          backgroundColor: team.isCurrentTeam ? Colors.primary + '10' : Colors.cardBackground,
          borderWidth: team.isCurrentTeam ? 2 : 0,
          borderColor: team.isCurrentTeam ? Colors.primary : 'transparent'
        }
      ]}
      onPress={() => handleTeamSelect(team)}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Team Icon */}
        <View style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: team.isCurrentTeam ? Colors.primary : Colors.secondary,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: Spacing.md
        }}>
          <Text style={{
            color: Colors.white,
            fontSize: Typography.lg,
            fontWeight: 'bold'
          }}>
            {team.name.charAt(0)}
          </Text>
        </View>

        {/* Team Info */}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[
              CommonStyles.cardTitle,
              team.isCurrentTeam && { color: Colors.primary, fontWeight: 'bold' }
            ]}>
              {team.name}
            </Text>
            {team.isCurrentTeam && (
              <Text style={{
                marginLeft: Spacing.sm,
                fontSize: Typography.xs,
                color: Colors.primary,
                fontWeight: 'bold',
                backgroundColor: Colors.primary + '20',
                paddingHorizontal: Spacing.xs,
                paddingVertical: 2,
                borderRadius: 8
              }}>
                YOUR TEAM
              </Text>
            )}
          </View>
          
          <Text style={CommonStyles.cardSubtitle}>
            {team.playerCount} players
          </Text>
          
          {/* Preview of some player names */}
          {team.playerNames.length > 0 && (
            <Text style={[CommonStyles.cardSubtitle, { fontSize: Typography.xs, marginTop: 2 }]}>
              {team.playerNames.join(', ')}
              {team.playerCount > 3 && ` +${team.playerCount - 3} more`}
            </Text>
          )}
        </View>

        {/* Arrow indicator */}
        <View style={{
          width: 24,
          height: 24,
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <Text style={{
            color: team.isCurrentTeam ? Colors.primary : Colors.textSecondary,
            fontSize: Typography.md,
            fontWeight: 'bold'
          }}>
            {team.isCurrentTeam ? '✓' : '→'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centered]}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={[CommonStyles.text, { marginTop: Spacing.md }]}>
          Loading teams...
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
        {/* Header */}
        <View style={CommonStyles.section}>
          <Text style={CommonStyles.title}>Browse Teams</Text>
          <Text style={CommonStyles.subtitle}>
            {allTeams.length} teams in this season
          </Text>
        </View>

        {/* Teams List */}
        <View style={CommonStyles.section}>
          {allTeams.map(renderTeamRow)}
        </View>

        {/* Back Button */}
        <View style={CommonStyles.section}>
          <TouchableOpacity
            style={[CommonStyles.button, CommonStyles.buttonSecondary]}
            onPress={() => navigation.goBack()}
          >
            <Text style={[CommonStyles.buttonText, CommonStyles.buttonTextSecondary]}>
              ← Back to Team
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
