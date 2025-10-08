import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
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
  
  // Season selector state
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [currentSeason, setCurrentSeason] = useState(null);
  const [showSeasonModal, setShowSeasonModal] = useState(false);

  // Get current team info to highlight it - use the team being viewed, not always the player's team
  const currentTeamId = route?.params?.currentTeamId || playerData?.teamInfo?.team_id;
  const currentTeamName = route?.params?.currentTeamName || playerData?.teamInfo?.team_name;
  
  // Team context for highlighting current team
  console.log('TeamsBrowserScreen - Current team:', currentTeamId, currentTeamName);

  // Load seasons for the selector
  const loadSeasons = async () => {
    try {
      const { serviceFactory, supabase } = await import('../config/supabase');
      const leaderboardService = serviceFactory.getLeaderboardService();
      
      // Load all seasons using direct query
      const { data: allSeasons, error: seasonsError } = await supabase
        .from('seasons')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (!seasonsError) {
        setSeasons(allSeasons || []);
      }
      
      // Get current season
      const activeSeason = await leaderboardService.getCurrentSeason();
      setCurrentSeason(activeSeason);
      
      // Set default selected season to current season
      if (activeSeason && !selectedSeasonId) {
        setSelectedSeasonId(activeSeason.id);
      }
    } catch (error) {
      console.error('Error loading seasons:', error);
    }
  };

  // Load all teams in the selected season
  const loadAllTeams = async (refresh = false, seasonId = null) => {
    try {
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      // Use the selected season or current season
      const targetSeasonId = seasonId || selectedSeasonId || currentSeason?.id;
      
      if (!targetSeasonId) {
        throw new Error('No season selected');
      }

      console.log('🔍 Loading all teams for season:', targetSeasonId);

      let teams = [];
      
      // Get season info to determine if we should use historical data
      const { data: seasonInfo, error: seasonInfoError } = await supabase
        .from('seasons')
        .select('id, name, season_type, is_active')
        .eq('id', targetSeasonId)
        .single();
      
      if (seasonInfoError) {
        throw new Error(`Failed to get season info: ${seasonInfoError.message}`);
      }
      
      console.log('Season info:', seasonInfo);
      
      // Only use historical data for completed seasons that have recap data
      // For now, always use current team data structure
      const useHistoricalData = false; // Disable historical data lookup for now
      
      if (useHistoricalData) {
        console.log('Loading historical team data for season:', targetSeasonId);
        try {
          // Use direct RPC call to get historical team data
          const { data: historicalTeams, error: historicalError } = await supabase
            .from('team_season_recap')
            .select('team_id, team_name, roster')
            .eq('season_id', targetSeasonId)
            .order('team_name');
          
          if (historicalError) {
            throw historicalError;
          }
          
          console.log('Historical team data returned:', historicalTeams?.length || 0, 'teams');
          console.log('Sample historical team data:', historicalTeams?.[0]);
          
          // Transform historical data to match expected format
          teams = historicalTeams?.map(team => ({
            id: team.team_id,
            name: team.team_name,
            roster: Array.isArray(team.roster) ? team.roster : [], // Keep roster for historical data
            isHistorical: true // Flag to identify historical teams
          })) || [];
        } catch (historicalError) {
          console.error('Error loading historical teams:', historicalError);
          console.log('Historical team data not available, showing empty list');
          teams = [];
        }
      } else {
        console.log('Loading current season teams');
        // Query current teams by season with player information
        const { data: currentTeams, error: teamsError } = await supabase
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
          .eq('season_id', targetSeasonId)
          .order('name');

        if (teamsError) {
          throw teamsError;
        }
        
        teams = currentTeams || [];
        console.log('Current teams loaded:', teams?.length || 0, 'teams');
      }
      
      // Transform the data to include player count and YOUR TEAM indicator
      // CRITICAL FIX: Use player's actual team for "YOUR TEAM", not current viewing context
      const playerActualTeamId = playerData?.teamInfo?.team_id;
      
      const transformedTeams = teams?.map(team => {
        // Handle historical vs current team data structures
        if (team.isHistorical) {
          // Historical team data structure
          return {
            id: team.id,
            name: team.name,
            playerCount: team.roster?.length || 0,
            isCurrentTeam: team.id === playerActualTeamId,
            isBeingViewed: team.id === currentTeamId,
            playerNames: team.roster?.slice(0, 3).map(rp => rp.name) || [],
            isHistorical: true
          };
        } else {
          // Current team data structure
          return {
            id: team.id,
            name: team.name,
            playerCount: team.team_players?.length || 0,
            isCurrentTeam: team.id === playerActualTeamId,
            isBeingViewed: team.id === currentTeamId,
            playerNames: team.team_players?.slice(0, 3).map(tp => tp.players?.name) || [],
            isHistorical: false
          };
        }
      }) || [];
      
      // Log team display info
      const yourTeam = transformedTeams.find(t => t.isCurrentTeam);
      if (yourTeam) console.log('Your team found:', yourTeam.name);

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
    loadSeasons();
  }, []);

  // Load teams when season changes
  useEffect(() => {
    if (selectedSeasonId) {
      loadAllTeams(false, selectedSeasonId);
    }
  }, [selectedSeasonId]);

  // Handle refresh
  const handleRefresh = () => {
    loadAllTeams(true, selectedSeasonId);
  };

  // Handle season change
  const handleSeasonChange = (seasonId) => {
    setSelectedSeasonId(seasonId);
    setShowSeasonModal(false);
  };

  // Get selected season name for display
  const selectedSeasonName = seasons.find(s => s.id === selectedSeasonId)?.name || 'Select Season';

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
      
      {/* Header */}
      <View style={CommonStyles.header}>
        <View style={CommonStyles.headerSpacer} />
        <Text style={CommonStyles.headerTitle}>Browse Teams</Text>
        <View style={CommonStyles.headerSpacer} />
      </View>

      <ScrollView
        style={CommonStyles.scrollContainer}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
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
                {seasons.find(s => s.id === selectedSeasonId)?.is_active ? ' (Current)' : ''}
              </Text>
              <Text style={styles.seasonSelectorArrow}>▼</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Teams Count */}
        <View style={CommonStyles.section}>
          <Text style={CommonStyles.subtitle}>
            {allTeams.length} teams in {selectedSeasonName}
          </Text>
        </View>

        {/* Teams List */}
        <View style={CommonStyles.section}>
          {allTeams.map(renderTeamRow)}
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
                    {season.is_active ? ' (Current)' : ''}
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

const styles = {
  seasonSelector: {
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seasonSelectorText: {
    fontSize: Typography.body,
    color: Colors.text,
    flex: 1,
  },
  seasonSelectorArrow: {
    fontSize: 12,
    color: Colors.textSecondary,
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
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: Spacing.lg,
    width: '80%',
    maxHeight: '70%',
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    zIndex: 10000,
  },
  modalTitle: {
    fontSize: Typography.lg,
    fontWeight: 'bold',
    color: Colors.text,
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
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginBottom: Spacing.xs,
  },
  selectedSeasonOption: {
    backgroundColor: Colors.primary,
  },
  seasonOptionText: {
    fontSize: Typography.body,
    color: '#333333',
    textAlign: 'center',
    fontWeight: '500',
  },
  selectedSeasonOptionText: {
    color: Colors.white,
    fontWeight: 'bold',
  },
  modalCloseButton: {
    backgroundColor: Colors.secondary,
    borderRadius: 8,
    paddingVertical: Spacing.md,
    marginTop: Spacing.md,
  },
  modalCloseButtonText: {
    color: Colors.white,
    fontSize: Typography.body,
    fontWeight: 'bold',
    textAlign: 'center',
  },
};
