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

  // Load leaderboard data on component mount
  useEffect(() => {
    const loadLeaderboard = async () => {
      try {
        setIsLoadingLeaderboard(true);
        
        // Import the leaderboard service
        const { serviceFactory } = await import('../config/supabase');
        const leaderboardService = serviceFactory.getLeaderboardService();
        
        // Load the full leaderboard with ranks
        const fullLeaderboard = await leaderboardService.getLeaderboard();
        setLeaderboardData(fullLeaderboard);
        
        console.log('Full leaderboard loaded:', fullLeaderboard.length, 'players');
        console.log('Sample leaderboard data (first player):', fullLeaderboard[0]);
        
        // Log available team positions
        const positions = fullLeaderboard.map(p => p.team_position).filter(Boolean);
        console.log('Available team positions:', [...new Set(positions)]);
      } catch (error) {
        console.error('Error loading full leaderboard:', error);
        Alert.alert('Error', 'Failed to load leaderboard. Please try again.');
      } finally {
        setIsLoadingLeaderboard(false);
      }
    };
    
    loadLeaderboard();
  }, []);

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
