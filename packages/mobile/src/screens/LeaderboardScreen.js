import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';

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

  const handleClose = () => {
    navigation.goBack();
  };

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

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      {/* Header */}
      <View style={CommonStyles.header}>
        <TouchableOpacity 
          style={CommonStyles.closeButton}
          onPress={handleClose}
        >
          <Text style={CommonStyles.closeButtonText}>✕</Text>
        </TouchableOpacity>
        <Text style={CommonStyles.headerTitle}>🏆 Leaderboard</Text>
        <View style={CommonStyles.headerSpacer} />
      </View>

      {/* Loading or Content */}
      {isLoadingLeaderboard ? (
        <View style={CommonStyles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={CommonStyles.loadingText}>Loading leaderboard...</Text>
        </View>
      ) : (
        <ScrollView style={CommonStyles.scrollContent}>
          {filteredLeaderboard && filteredLeaderboard.length > 0 ? (
            <>
              {/* Position Filter */}
              <View style={CommonStyles.filterContainer}>
                <Text style={CommonStyles.filterLabel}>Filter by Position:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={CommonStyles.filterScroll}>
                  {['All', '1', '2', '3', '4', '5', '6'].map((pos) => (
                    <TouchableOpacity
                      key={pos}
                      style={[
                        CommonStyles.filterButton,
                        selectedPosition === pos && CommonStyles.filterButtonActive
                      ]}
                      onPress={() => setSelectedPosition(pos)}
                    >
                      <Text style={[
                        CommonStyles.filterButtonText,
                        selectedPosition === pos && CommonStyles.filterButtonTextActive
                      ]}>
                        {pos === 'All' ? 'All Players' : `Position ${pos}`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Leaderboard List */}
              {filteredLeaderboard.map((player, index) => (
                <View key={player.player_id || index} style={CommonStyles.listItem}>
                  <View style={CommonStyles.listItemRank}>
                    <Text style={CommonStyles.listItemRankText}>#{player.rank || index + 1}</Text>
                  </View>
                  <View style={CommonStyles.listItemInfo}>
                    <Text style={CommonStyles.listItemName}>{player.player_name || 'Unknown Player'}</Text>
                    <Text style={CommonStyles.listItemDetails}>
                      Position: {player.team_position || 'N/A'} | Points: {player.total_points || 0}
                    </Text>
                  </View>
                  <View style={CommonStyles.listItemPoints}>
                    <Text style={CommonStyles.listItemPointsText}>{player.total_points || 0}</Text>
                  </View>
                </View>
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
    </View>
  );
}
