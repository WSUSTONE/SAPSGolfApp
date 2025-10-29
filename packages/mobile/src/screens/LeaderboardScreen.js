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
      
      // Load all seasons for the selector using direct query
      const { supabase } = await import('../config/supabase');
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
      
      // Determine which season to load
      const targetSeasonId = seasonId || selectedSeasonId || activeSeason?.id;
      
      console.log('🔍 Season selection:', {
        targetSeasonId,
        activeSeasonId: activeSeason?.id,
        selectedSeasonId,
        isActive: targetSeasonId === activeSeason?.id
      });
      
      let fullLeaderboard = [];
      
      if (targetSeasonId) {
        // Check if the target season is active (not just if it matches THE active season)
        const targetSeason = allSeasons.find(s => s.id === targetSeasonId);
        const isHistoricalSeason = targetSeason && !targetSeason.is_active;
        
        console.log('📊 Loading strategy:', isHistoricalSeason ? 'HISTORICAL (recap)' : 'ACTIVE (RPC)', {
          targetSeasonActive: targetSeason?.is_active,
          targetSeasonName: targetSeason?.name
        });
        
        // For non-active seasons, always use player_season_recap
        if (isHistoricalSeason) {
          console.log('Loading historical/recap data for season:', targetSeasonId);
          // Use direct RPC call to get historical player data
          const { supabase } = await import('../config/supabase');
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
          console.log('Historical player data returned:', fullLeaderboard?.length || 0, 'players');
        } else {
          console.log('Loading current season data using RPC function (same as web)');
          // Use get_player_leaderboard RPC (same as web app)
          const { supabase } = await import('../config/supabase');
          
          // Try with season_id_param first, then fall back to p_season_id
          let leaderboardData = null;
          let leaderboardError = null;
          
          try {
            const result = await supabase.rpc('get_player_leaderboard', { season_id_param: targetSeasonId });
            leaderboardData = result.data;
            leaderboardError = result.error;
          } catch (err) {
            console.log('Trying alternate parameter name p_season_id');
            const result = await supabase.rpc('get_player_leaderboard', { p_season_id: targetSeasonId });
            leaderboardData = result.data;
            leaderboardError = result.error;
          }
          
          if (leaderboardError) {
            console.error('Error loading leaderboard RPC:', leaderboardError);
            fullLeaderboard = [];
          } else if (!leaderboardData || leaderboardData.length === 0) {
            // If RPC returns empty, try player_season_recap as fallback
            console.log('RPC returned empty, trying player_season_recap for active season');
            const { data: recapData, error: recapError } = await supabase
              .from('player_season_recap')
              .select('*')
              .eq('season_id', targetSeasonId)
              .order('total_points', { ascending: false });
            
            if (!recapError && recapData && recapData.length > 0) {
              fullLeaderboard = recapData.map((recap, index) => ({
                player_id: recap.player_id,
                player_name: recap.player_name,
                team_id: recap.team_id,
                team_name: recap.team_name,
                matches_played: recap.matches_played,
                matches_won: recap.wins,
                total_points: recap.total_points,
                average_points: recap.points_per_match,
                average_gross_score: recap.avg_gross,
                average_net_score: null,
                low_gross_score: null,
                low_net_score: null,
                player_position: recap.position,
                overall_rank: recap.final_rank_overall || (index + 1),
                rank: recap.final_rank_overall || (index + 1),
                win_percentage: recap.matches_played > 0 
                  ? Math.round((recap.wins / recap.matches_played) * 100 * 100) / 100 
                  : 0
              }));
              console.log('Loaded from player_season_recap:', fullLeaderboard.length, 'players');
            } else {
              // Last fallback: calculate from player_matches directly
              console.log('No recap data, calculating from player_matches');
              const { data: playerMatchesData, error: pmError } = await supabase
                .rpc('get_season_leaderboard', { p_season_id: targetSeasonId });
              
              if (!pmError && playerMatchesData && playerMatchesData.length > 0) {
                fullLeaderboard = playerMatchesData.map((row, index) => ({
                  player_id: row.player_id,
                  player_name: row.player_name,
                  team_id: row.team_id,
                  team_name: row.team_name,
                  matches_played: row.matches_played || 0,
                  matches_won: row.matches_won || 0,
                  total_points: row.total_points || 0,
                  average_points: row.average_points || 0,
                  average_gross_score: row.average_gross_score || 0,
                  average_net_score: row.average_net_score || 0,
                  low_gross_score: row.low_gross_score,
                  low_net_score: row.low_net_score,
                  player_position: index + 1,
                  overall_rank: index + 1,
                  rank: index + 1,
                  win_percentage: row.win_percentage || 0
                }));
                console.log('Loaded from player_matches RPC:', fullLeaderboard.length, 'players');
              } else {
                console.warn('No data available for this season from any source');
                fullLeaderboard = [];
              }
            }
          } else {
            // Transform to match expected format
            fullLeaderboard = leaderboardData?.map((row, index) => ({
              player_id: row.player_id,
              player_name: row.player_name,
              team_id: row.team_id,
              team_name: row.team_name,
              matches_played: row.matches_played,
              matches_won: row.matches_won,
              total_points: row.total_points,
              average_points: row.average_points,
              average_gross_score: row.average_gross_score,
              average_net_score: row.average_net_score,
              low_gross_score: row.low_gross_score,
              low_net_score: row.low_net_score,
              player_position: row.position_rank,
              overall_rank: row.overall_rank || (index + 1),
              rank: row.overall_rank || (index + 1),
              win_percentage: row.win_percentage || 0
            })) || [];
          }
          console.log('Optimized leaderboard view returned:', fullLeaderboard?.length || 0, 'players');
        }
      } else {
        // Load current season data as fallback using RPC
        console.log('Loading fallback current season data using RPC');
        const { supabase } = await import('../config/supabase');
        const { data: leaderboardData, error: leaderboardError } = await supabase
          .rpc('get_player_leaderboard', { season_id_param: targetSeasonId });
        
        if (leaderboardError) {
          console.error('Error loading leaderboard view:', leaderboardError);
          fullLeaderboard = [];
        } else {
          fullLeaderboard = leaderboardData?.map((row, index) => ({
            player_id: row.player_id,
            player_name: row.player_name,
            team_id: row.team_id,
            team_name: row.team_name,
            matches_played: row.matches_played,
            matches_won: row.matches_won,
            total_points: row.total_points,
            average_points: row.average_points,
            average_gross_score: row.average_gross_score,
            average_net_score: row.average_net_score,
            low_gross_score: row.low_gross_score,
            low_net_score: row.low_net_score,
            player_position: row.position_rank,
            overall_rank: row.overall_rank || (index + 1),
            rank: row.overall_rank || (index + 1),
            win_percentage: row.win_percentage || 0
          })) || [];
        }
      }
      
      setLeaderboardData(fullLeaderboard);
      
      // Update selected season if not already set
      if (targetSeasonId && !selectedSeasonId) {
        setSelectedSeasonId(targetSeasonId);
      }
      
      console.log('Leaderboard loaded:', fullLeaderboard.length, 'players for season:', targetSeasonId);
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
          {/* Season Selector - Always show when seasons are available */}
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

          {filteredLeaderboard && filteredLeaderboard.length > 0 ? (
            <>
              {/* Position Filter */}
              <View style={[CommonStyles.filterContainer, { marginBottom: Spacing.md }]}>
                <Text style={CommonStyles.filterLabel}>Position:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50 }}>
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
                  key={`${player.player_id}-${index}`}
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
              style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.05 }}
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
