import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  ActivityIndicator,
  Platform,
  StyleSheet,
  Image,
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
import StatusBadge from '../components/ui/StatusBadge';
import { SkeletonCard, SkeletonList } from '../components/ui/SkeletonLoader';
import { PlayerLink } from '../components/PlayerLink';

// Leaderboard Screen Component
export default function LeaderboardScreen({ navigation }) {
  const [leaderboardData, setLeaderboardData] = useState([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(true);
  const [selectedPosition, setSelectedPosition] = useState('All'); // Position filter (1-6 or 'All')
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [currentSeason, setCurrentSeason] = useState(null);
  const [showSeasonModal, setShowSeasonModal] = useState(false);

  // Load leaderboard data function (moved outside useEffect to be accessible)
  const loadLeaderboard = async (seasonId = null) => {
    try {
      setIsLoadingLeaderboard(true);
      
      // Import the services
      const { serviceFactory } = await import('../config/supabase');
      const leaderboardService = serviceFactory.getLeaderboardService();
      const historicalDataService = serviceFactory.getHistoricalDataService();
      
      // Load all seasons for the selector
      const allSeasons = await historicalDataService.getSeasons();
      setSeasons(allSeasons);
      
      // Get current season
      const activeSeason = await leaderboardService.getCurrentSeason();
      setCurrentSeason(activeSeason);
      
      // Determine which season to load
      const targetSeasonId = seasonId || selectedSeasonId || activeSeason?.id;
      
      // Check if this is a historical season
      const isHistoricalSeason = targetSeasonId && targetSeasonId !== activeSeason?.id;
      
      let fullLeaderboard = [];
      
      if (isHistoricalSeason) {
        // Load historical data
        fullLeaderboard = await historicalDataService.getHistoricalPlayerLeaderboard(targetSeasonId);
      } else {
        // Load current season data
        fullLeaderboard = await leaderboardService.getLeaderboard();
      }
      
      setLeaderboardData(fullLeaderboard);
      
      // Update selected season if not already set
      if (targetSeasonId && !selectedSeasonId) {
        setSelectedSeasonId(targetSeasonId);
      }
      
      console.log('Leaderboard loaded:', fullLeaderboard.length, 'players');
      console.log('Season:', isHistoricalSeason ? 'Historical' : 'Current');
      
      // Log available team positions
      const positions = fullLeaderboard.map(p => p.team_position).filter(Boolean);
      console.log('Available team positions:', [...new Set(positions)].sort((a, b) => a - b));
    } catch (error) {
      console.error('Error loading full leaderboard:', error);
      setLeaderboardData([]);
    } finally {
      setIsLoadingLeaderboard(false);
    }
  };

  // Load leaderboard data on component mount
  useEffect(() => {
    loadLeaderboard();
  }, []);

  // Handle season change
  const handleSeasonChange = (seasonId) => {
    setSelectedSeasonId(seasonId);
    setShowSeasonModal(false);
    loadLeaderboard(seasonId);
  };

  // Get selected season name for display
  const selectedSeasonName = seasons.find(s => s.id === selectedSeasonId)?.name || 'Select Season';

  // Filter leaderboard by position if selected (matching web logic)
  const filteredLeaderboard = selectedPosition && selectedPosition !== 'All' 
    ? leaderboardData.filter(player => {
        const positionNumber = parseInt(selectedPosition);
        const playerPosition = player.team_position;
        
        console.log(`Player [test] ${player.player_name}: team_position=${playerPosition}, filter=${positionNumber}, match=${playerPosition === positionNumber}`);
        
        const match = playerPosition === positionNumber;
        return match;
      })
    : leaderboardData;
  
  console.log('Position filter applied:', selectedPosition);
  console.log('Original data count:', leaderboardData.length);
  console.log('Filtered data count:', filteredLeaderboard.length);

  // Tablet detection (approximate)
  const isTablet = Math.min(Dimensions.get('window').width, Dimensions.get('window').height) >= 600;
  const overlayWidth = isTablet ? '45%' : '37.5%';

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      {/* Header */}
      <View style={CommonStyles.header}>
        <View style={CommonStyles.headerSpacer} />
        <Text style={CommonStyles.headerTitle}>🏆 Leaderboard</Text>
        <View style={CommonStyles.headerSpacer} />
      </View>

      {/* Loading or Content */}
      {isLoadingLeaderboard ? (
        <LoadingSpinner 
          text="Loading leaderboard..."
          color={Colors.primary}
        />
      ) : (
        <ScrollView style={[CommonStyles.scrollContent, { backgroundColor: 'transparent' }]}>
          {filteredLeaderboard && filteredLeaderboard.length > 0 ? (
            <>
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

              {/* Position Filter */}
              <View style={CommonStyles.filterContainer}>
                <Text style={CommonStyles.filterLabel}>Filter by Position:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={CommonStyles.filterScroll}>
                  {['All', '1', '2', '3', '4', '5', '6'].map((pos) => (
                    <EnhancedButton
                      key={pos}
                      title={pos === 'All' ? 'All Players' : `Position ${pos}`}
                      variant={selectedPosition === pos ? 'primary' : 'outline'}
                      size="small"
                      onPress={() => setSelectedPosition(pos)}
                      style={{ marginRight: Spacing.sm, minWidth: 80 }}
                    />
                  ))}
                </ScrollView>
              </View>

              {/* Leaderboard List */}
              {filteredLeaderboard.map((player, index) => (
                <EnhancedCard
                  key={player.player_id || index}
                  style={[
                    { marginBottom: Spacing.sm },
                    Platform.OS === 'ios' ? { backgroundColor: 'rgba(255,255,255,0.62)' } : null,
                  ]}
                >
                  <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
                    <View style={[CommonStyles.row, { flex: 1 }]}>
                      <View style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: Colors.primary,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: Spacing.md
                      }}>
                        <Text style={{
                          color: Colors.white,
                          fontSize: Typography.md,
                          fontWeight: '600'
                        }}>#{player.rank || index + 1}</Text>
                      </View>
                      
                      <View style={{ flex: 1 }}>
                        <PlayerLink 
                          playerId={player.player_id}
                          playerName={player.player_name || 'Unknown Player'}
                          navigation={navigation}
                        />
                        <Text style={CommonStyles.listItemDetails}>
                          Position: {player.team_position || 'N/A'}
                        </Text>
                      </View>
                    </View>
                    
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[CommonStyles.listItemPointsText, { fontSize: Typography.lg, fontWeight: '700' }]}>
                        {player.total_points || 0}
                      </Text>
                      <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>points</Text>
                    </View>
                  </View>
                </EnhancedCard>
              ))}
            </>
          ) : (
            <View style={CommonStyles.emptyContainer}>
              <Text style={CommonStyles.emptyTitle}>🏌️ No Data Yet</Text>
              <Text style={CommonStyles.emptyText}>
                The leaderboard will populate as players complete matches and earn points.
              </Text>
            </View>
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

      {/* Local overlays to ensure visibility above native-stack modal on iOS */}
      {Platform.OS === 'ios' && (
        <>
          {/* Subtle centered watermark overlay */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center', zIndex: 1 }]}> 
            <Image
              source={require('../../assets/saps_512.png')}
              resizeMode="contain"
              style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.103 }}
            />
          </View>
          {/* Keep menu overlays above */}
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 2 }]}>
            <HamburgerButton />
            <GlobalMenu />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  seasonSelector: {
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: Spacing.xs,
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
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: Spacing.lg,
    margin: Spacing.lg,
    maxHeight: '70%',
    minWidth: '80%',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  modalTitle: {
    fontSize: Typography.h3,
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
    marginBottom: Spacing.xs,
  },
  selectedSeasonOption: {
    backgroundColor: Colors.primary,
  },
  seasonOptionText: {
    fontSize: Typography.body,
    color: Colors.text,
    textAlign: 'center',
  },
  selectedSeasonOptionText: {
    color: Colors.white,
    fontWeight: 'bold',
  },
  modalCloseButton: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.border,
    borderRadius: 8,
    alignSelf: 'center',
  },
  modalCloseButtonText: {
    fontSize: Typography.body,
    color: Colors.text,
    textAlign: 'center',
  },
});
